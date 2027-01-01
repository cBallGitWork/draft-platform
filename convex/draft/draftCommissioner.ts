import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { draftRulesOf } from "../rules/firstRules";
import { changeLatest } from "../rules/leagueRules";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { historyOf, newestRow } from "../rules/rulesHistory";
import { refuse, runnerOf, teamIn, teamsOf } from "../shared/leagueAccess";
import { tellPicker, tellPutOnAutoPick, tellUndone, tellUpNext } from "./draftLetters";
import { liveClock } from "./draftPause";
import { pickSecondsOf, pickTimeRefusals } from "./draftPickTime";
import { pickRefusals } from "./draftPicks";
import { draftHasStarted, draftOf, isLive, isOver, lastPickIn, turnAfter } from "./draftRow";
import { afterPuttingOn, afterUndoneTimeout, isOnAutoPick } from "./draftTimeouts";
import { putBackOnClock, takeBackPick } from "./pickWindow";
import { needsOf, NO_NEEDS, teamNeeds, type TeamNeeds } from "./stillNeed";

// The commissioner running the draft (spec/04, The commissioner and Auto-pick; #1095), besides
// pausing it (draftPause.ts) and picking for a team (draftPicks.ts `pickFor`):
// - He undoes the last pick, with no confirm, and again to go further back. The pick put back gets
//   a full clock at the draft's pick time now, starting at once, and the draft makes it for its
//   team only when that clock runs out, even for one it would pick for at once. A pick the draft
//   made when a clock ran out comes off the team's timeouts, and off auto-pick if that timeout put
//   it there. While paused the draft stays paused, the clock starting when he resumes. Once the
//   draft is over there is no undo, and the whole league is told of each (Craig, 4-5 Nov 2026).
// - While the draft is paused he changes its pick time, which reaches the draft at once and
//   League settings too (draftPickTime.ts). Before the start the draft room's box changes League
//   settings' pick time, as changing it there does (Craig, 5 Nov 2026, on #1101).
// - Before the draft starts he says "I'll pick for this one" for a team with no manager, and takes
//   it back as often as he likes: its clock then runs, and when it runs out the draft picks for it,
//   with no timeout counted. A manager joining the team takes it off (../leagues/teams.ts).
// - While the draft runs, paused or not, he puts one absent manager's team on auto-pick (S04.45):
//   its full clock first, then at once, its manager taking control back as from any auto-pick.

/** Why the commissioner's undo or "I'll pick for this one" is refused, in the words he is shown. */
export const commissionerRefusals = {
  notStarted: pickRefusals.notStarted,
  over: pickRefusals.over,
  noPick: "No pick has been made yet, so there is none to undo.",
  notLastPick: "The draft has moved on, so nothing was undone. Check the last pick and try again.",
  draftStarted: "The draft has started, so who picks for a team can no longer be changed.",
  hasManager: (teamName: string) => `${teamName} has a manager, who picks for it.`,
  noManager: (teamName: string) => `${teamName} has no manager, so auto-pick already picks for it.`,
  onAutoPick: (teamName: string) => `${teamName} is already on auto-pick.`,
};

/** The commissioner undoes `pick`, the last one as he saw it: its player leaves the squad, free to
 *  pick again, and its team is back on the clock. Refused to anyone who doesn't run the league,
 *  before the draft starts, before any pick is made, once the draft is over, and when `pick` is no
 *  longer the last, so he never undoes one he hasn't seen. */
export const undoPick = mutation({
  args: { leagueId: v.id("leagues"), pick: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, pick }) => {
    const { email, league } = await runnerOf(ctx, leagueId);
    const { draft, clock } = await liveClock(ctx, leagueId);
    const last = (await lastPickIn(ctx, leagueId)) ?? refuse(commissionerRefusals.noPick);
    if (last.pick !== pick) refuse(commissionerRefusals.notLastPick);
    const { team, player } = await takeBackPick(ctx, leagueId, last, email);
    if (last.timeout !== undefined) {
      await ctx.db.patch("drafts", draft._id, { timeouts: afterUndoneTimeout(draft.timeouts, team._id, last.timeout) });
    }
    const clocked = await putBackOnClock(ctx, leagueId, clock, last, Date.now(), { fullClock: true });
    await tellUpNext(ctx, league, clocked);
    await tellUndone(ctx, league, email, { pick: last.pick, playerName: player.name, teamName: team.name });
    return null;
  },
});

/** The commissioner, while the draft is paused, changes its pick time to `pickSeconds`: the draft
 *  runs on it from when he resumes, and League settings' pick time changes too. Before the start
 *  it is League settings' pick time alone, as if changed there (Craig, 5 Nov 2026, on #1101).
 *  Refused to anyone who doesn't run the league, while the draft runs unpaused, once it is over,
 *  and for a time outside the league's limits (15 seconds to 24 hours). */
export const setPickTime = mutation({
  args: { leagueId: v.id("leagues"), pickSeconds: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, pickSeconds }) => {
    await runnerOf(ctx, leagueId);
    const draft = await draftOf(ctx, leagueId);
    const live = await isLive(ctx, draft);
    if (live && draft?.clock?.paused === undefined) refuse(pickTimeRefusals.notPaused);
    if (await isOver(ctx, draft)) refuse(commissionerRefusals.over);
    const revision = (await historyOf(ctx, leagueId)).at(-1)?._id ?? null;
    await changeLatest(ctx, leagueId, revision, (rules) => ({ ...rules, draft: { ...draftRulesOf(rules), pickSeconds } }));
    // League settings may already hold this time, waiting for a gameweek: the draft takes it anyway.
    if (live && draft !== null) await ctx.db.patch("drafts", draft._id, { pickSeconds });
    return null;
  },
});

/** The commissioner says "I'll pick for this one" for a team with no manager, or takes it back with
 *  `marked` false. Refused to anyone who doesn't run the league, once the draft has started, and for
 *  a team with a manager. The whole league is told (S04.31). */
export const markForCommissioner = mutation({
  args: { leagueId: v.id("leagues"), teamId: v.id("teams"), marked: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { leagueId, teamId, marked }) => {
    const { email, league } = await runnerOf(ctx, leagueId);
    if (await draftHasStarted(ctx, leagueId)) refuse(commissionerRefusals.draftStarted);
    const team = await teamIn(ctx, leagueId, teamId);
    if (team.managerEmail !== undefined) refuse(commissionerRefusals.hasManager(team.name));
    await ctx.db.patch("teams", teamId, { commissionerPicks: marked ? true : undefined });
    await tellPicker(ctx, league, email, team.name, marked);
    return null;
  },
});

/** The commissioner puts `teamId`, a team with a manager, on auto-pick while the draft runs, paused
 *  or not (S04.45): its first pick there runs its full clock, the one running now included, and
 *  each after is made at once; its missed picks stay as they were. It names the team, so a press
 *  as the turn passes still lands on the one he meant. Refused to anyone who doesn't run the
 *  league, before the start, once the draft is over, for a team with no manager and for one on
 *  auto-pick already. The whole league is told. */
export const putOnAutoPick = mutation({
  args: { leagueId: v.id("leagues"), teamId: v.id("teams") },
  returns: v.null(),
  handler: async (ctx, { leagueId, teamId }) => {
    const { email, league } = await runnerOf(ctx, leagueId);
    const { draft } = await liveClock(ctx, leagueId);
    const team = await teamIn(ctx, leagueId, teamId);
    if (team.managerEmail === undefined) refuse(commissionerRefusals.noManager(team.name));
    if (isOnAutoPick(draft.timeouts, teamId)) refuse(commissionerRefusals.onAutoPick(team.name));
    // A full clock first, so the clock already running keeps its job.
    await ctx.db.patch("drafts", draft._id, { timeouts: afterPuttingOn(draft.timeouts, teamId) });
    await tellPutOnAutoPick(ctx, league, email, team.name);
    return null;
  },
});

const commissionerView = v.object({
  /** The pick time the room's box shows, in seconds: once the draft has started, the draft's own;
   *  before the start, League settings' latest, a change waiting for a gameweek among it. */
  pickSeconds: v.number(),
  /** The teams with no manager, by name, each with whether the commissioner picks for it. */
  unmanaged: v.array(v.object({ teamId: v.id("teams"), name: v.string(), marked: v.boolean() })),
  /** The teams on auto-pick, so "Put <team> on auto-pick" shows only for one that isn't (S04.45). */
  onAutoPick: v.array(v.id("teams")),
  /** What the team on the clock must still draft, for why Pick for is refused (S04.86): empty with
   *  no team on it. */
  onTheClockNeeds: teamNeeds,
});
export type CommissionerView = Infer<typeof commissionerView>;

/** What the draft room's commissioner panel reads (#1101), for whoever runs the league: the pick
 *  time its box shows, the teams with no manager, those on auto-pick and what the team on the clock must still draft. It takes no minute, as the box shows the
 *  draft's own pick time (#1572), so the panel doesn't reload as the minute turns (#1531). */
export const panel = query({
  args: { leagueId: v.id("leagues") },
  returns: commissionerView,
  handler: async (ctx, { leagueId }) => {
    await runnerOf(ctx, leagueId);
    const [draft, teams, history] = await Promise.all([draftOf(ctx, leagueId), teamsOf(ctx, leagueId), historyOf(ctx, leagueId)]);
    const { rules } = newestRow(history, leagueId);
    // The draft's pick time once it has started, as its clock runs on (draftPickTime.ts; #1572).
    const started = draft?.started !== undefined ? draft : null;
    const pickSeconds = pickSecondsOf(started, draftRulesOf(rules));
    const unmanaged = teams
      .filter((team) => team.managerEmail === undefined)
      .map((team) => ({ teamId: team._id, name: team.name, marked: team.commissionerPicks === true }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const onAutoPick = teams.filter((team) => isOnAutoPick(draft?.timeouts, team._id)).map((team) => team._id);
    return { pickSeconds, unmanaged, onAutoPick, onTheClockNeeds: await onTheClockNeedsOf(ctx, draft, rules) };
  },
});

/** What the team on `draft`'s clock must still draft; nothing with no team on it. */
async function onTheClockNeedsOf(ctx: QueryCtx, draft: Doc<"drafts"> | null, rules: LeagueRules): Promise<TeamNeeds> {
  if (draft?.started === undefined) return NO_NEEDS;
  const picks = await ctx.db
    .query("draftPicks")
    .withIndex("by_leagueId_and_pick", (q) => q.eq("leagueId", draft.leagueId))
    .collect();
  const turn = turnAfter(draft, picks.length);
  return turn === null ? NO_NEEDS : needsOf(picks.filter(({ teamId }) => teamId === turn.team), rules, draft.started);
}
