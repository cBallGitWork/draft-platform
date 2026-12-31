import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx } from "../_generated/server";
import { draftRulesOf } from "../rules/firstRules";
import { latestRules } from "../rules/rulesHistory";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { orTell } from "../shared/errors";
import { LEAGUE_JOB_FAILED } from "../football/feed/feedSchedule";
import { memberOf, refuse, runnerOf, teamsOf } from "../shared/leagueAccess";
import { emailLeagueJobFailed } from "../shared/leagueJobFailures";
import { closePickTrades, undoCutTrades } from "../trades/tradePicks";
import { startClock } from "./draftClock";
import { tellNotStarted, tellStartDate, tellUpNext } from "./draftLetters";
import { checkSoon } from "../leagues/leagueChecks";
import { DRAFT_FEWEST_TEAMS } from "./draftLimits";
import { draftOrderOf, teamInOrder, teamOrderOf } from "./draftOrder";
import { managerNamesOf } from "../shared/displayNames";
import { draftOf, lastPickIn, liveClockOf, turnAfter } from "./draftRow";
import { roundsOf } from "./draftRules";
import { anyoneHeld } from "../squads/squadPlace";

// Starting the draft (spec/04, Starting it; #1089). It starts on a date the commissioner sets or
// when he presses start; with no date set, it waits for him (Craig, 4 Nov 2026). It runs with the
// teams that exist, at least DRAFT_FEWEST_TEAMS, and only in a league with a squad size limit, as
// its rounds are the squad's most players; a date can't be set without them either, and must be in
// the future. A date that comes when the league can't start stays waiting, as an unset date does
// (Craig, 4 Nov 2026, on #1089). Starting fixes the order: the draft order then (draftOrder.ts),
// and no team can join after (../leagues/teams.ts). It waits until every squad is empty, though a
// date can be set before they are, as the commissioner may release players first (Craig, 11 Nov
// 2026, on #1459). Its rounds,
// and the squad rules its picks follow, are the league's latest, a change waiting for a later
// gameweek among them: "the squad size is what indicates the draft size" (Craig, 7 Nov 2026, on
// #1130, replacing #1090's "in force when it starts"). Starting closes every pick trade still open
// or in review, unmade (#1096; Craig, 8 Nov 2026), as picks are traded only before it, and undoes
// each pick trade with a pick in a round a squad-size cut removed (#1457; Craig, 11 Nov 2026).

/** Why the draft's start is refused, in the words the commissioner is shown. */
export const draftStartRefusals = {
  started: "The draft has already started.",
  notDrafting: "This league isn't drafting. Its squads were filled by hand.",
  tooFewTeams: `The draft needs at least ${DRAFT_FEWEST_TEAMS} teams in the league.`,
  noSquadSize: "The draft's rounds are the squad's most players, and this league's squads have no size limit.",
  notAhead: "The start has to be in the future.",
  squadsNotEmpty: "The draft can't start until every squad is empty.",
  /** Told in the letter once the deletion is undone (`clearPassedStart`). */
  beingDeleted: "The league was being deleted.",
  /** Told in the letter when the start fails on an error (`startOnDateFailed`). */
  failed: "There was a fault on the site.",
};

/** Why the league's draft can't be given a date, or start now but for its squads (`begin` checks
 *  those); otherwise what it starts with: its
 *  teams; its rounds and the squad rules its picks follow, the league's latest, a waiting change's
 *  among them (Craig, 7 Nov 2026, on #1130); and its pick time, the latest's too, so a mid-season
 *  draft starts on the last one typed (Craig, 10 Nov 2026, on #1439: "Last typed"). */
async function startable(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
): Promise<{ refusal: string } | { refusal: null; teams: Doc<"teams">[]; rounds: number; squad: LeagueRules["squad"]; pickSeconds: number }> {
  const teams = await teamsOf(ctx, leagueId);
  if (teams.length < DRAFT_FEWEST_TEAMS) return { refusal: draftStartRefusals.tooFewTeams };
  const latest = await latestRules(ctx, leagueId);
  const rounds = roundsOf(latest);
  if (rounds === null) return { refusal: draftStartRefusals.noSquadSize };
  return { refusal: null, teams, rounds, squad: latest.squad, pickSeconds: draftRulesOf(latest).pickSeconds };
}

/** Writes the draft's date and its scheduled start, or neither for null, cancelling any start
 *  scheduled before. */
async function scheduleStart(ctx: MutationCtx, leagueId: Id<"leagues">, draft: Doc<"drafts"> | null, startsAt: number | null) {
  if (draft?.startJob !== undefined) await ctx.scheduler.cancel(draft.startJob);
  const startJob = startsAt === null ? undefined : await ctx.scheduler.runAt(startsAt, internal.draft.draftStart.startOnDate, { leagueId });
  const fields = { startsAt: startsAt ?? undefined, startJob };
  if (draft === null) await ctx.db.insert("drafts", { leagueId, ...fields });
  else await ctx.db.patch("drafts", draft._id, fields);
}

/** Starts the league's draft now, in the draft order, with the first pick on the clock
 *  (draftClock.ts), unless it has started or can't: then the refusal, with nothing written. */
export async function begin(ctx: MutationCtx, league: Doc<"leagues">, draft: Doc<"drafts"> | null): Promise<string | null> {
  if (draft?.started !== undefined) return draftStartRefusals.started;
  if (draft?.notDrafting !== undefined) return draftStartRefusals.notDrafting;
  const can = await startable(ctx, league._id);
  if (can.refusal !== null) return can.refusal;
  if (await anyoneHeld(ctx, league._id)) return draftStartRefusals.squadsNotEmpty;
  const started = { at: Date.now(), teamIds: draftOrderOf(can.teams, league.draftOrder).map((team) => team._id), rounds: can.rounds, squad: can.squad };
  const pickSeconds = can.pickSeconds;
  if (draft === null) await ctx.db.insert("drafts", { leagueId: league._id, started, pickSeconds });
  else await ctx.db.patch("drafts", draft._id, { started, pickSeconds, startsAt: undefined, startJob: undefined });
  // A league with no commissioner: its set-up manager's role ends, and its settings lock (spec/01 S01.1).
  if (league.setUpBy !== undefined) await ctx.db.patch("leagues", league._id, { setUpBy: undefined });
  // With nobody left to pick for them, its "I'll pick for this one" teams are auto-picked at once (spec/04; #4346).
  if (league.commissionerEmail === undefined) {
    for (const team of can.teams) if (team.commissionerPicks) await ctx.db.patch("teams", team._id, { commissionerPicks: undefined });
  }
  // Free agents waiting on the draft go back on waivers once it is over: the waiver cron looks (#1998).
  await checkSoon(ctx, league._id, ["waivers"]);
  await closePickTrades(ctx, league._id, "draftStarted");
  await undoCutTrades(ctx, league, can.rounds);
  const first = await startClock(ctx, league._id, 0, started.at, pickSeconds);
  if (first !== null) await tellUpNext(ctx, league, first);
  return null;
}

/** The commissioner sets the date the draft starts, or clears it with null, so the draft waits for
 *  him to press start. Refused once it has started, for a date not in the future, and for a league
 *  the draft couldn't start in, but for its squads: one still holding players can be emptied before
 *  the date comes (Craig, 11 Nov 2026, on #1459). `from` is the date it was typed over: once that
 *  has changed nothing is saved, and it answers with the date now (`setNow`), which a second save
 *  can be typed over; it is asked last, so that save is one that can be made. The date now being
 *  the one asked for already, there's nothing to save. A page opened before pages sent `from`
 *  leaves it out, and replaces any date. The whole league is told (S04.31). */
export const setStart = mutation({
  args: { leagueId: v.id("leagues"), startsAt: v.union(v.number(), v.null()), from: v.optional(v.union(v.number(), v.null())) },
  returns: v.union(v.null(), v.object({ setNow: v.union(v.number(), v.null()) })),
  handler: async (ctx, { leagueId, startsAt, from }) => {
    const { email, league } = await runnerOf(ctx, leagueId);
    const draft = await draftOf(ctx, leagueId);
    if (draft?.started !== undefined) refuse(draftStartRefusals.started);
    if (draft?.notDrafting !== undefined) refuse(draftStartRefusals.notDrafting);
    if (startsAt !== null) {
      if (startsAt <= Date.now()) refuse(draftStartRefusals.notAhead);
      const can = await startable(ctx, leagueId);
      if (can.refusal !== null) refuse(can.refusal);
    }
    const setNow = draft?.startsAt ?? null;
    if (from !== undefined && from !== setNow) return startsAt === setNow ? null : { setNow };
    await scheduleStart(ctx, leagueId, draft, startsAt);
    await tellStartDate(ctx, league, email, startsAt);
    return null;
  },
});

/** The commissioner presses start: the draft starts now, and any date set is cancelled. Refused a
 *  second time, and for a league the draft can't start in. */
export const start = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const { league } = await runnerOf(ctx, leagueId);
    const draft = await draftOf(ctx, leagueId);
    const refusal = await begin(ctx, league, draft);
    if (refusal !== null) refuse(refusal);
    if (draft?.startJob !== undefined) await ctx.scheduler.cancel(draft.startJob);
    return null;
  },
});

/** The start scheduled at the commissioner's date. A league that can't start then stays waiting with
 *  its date cleared, as if none had been set (Craig, 4 Nov 2026, on #1089), and its commissioner
 *  gets a letter saying why (Craig, 4 Nov 2026, on #1102). In a league being deleted, frozen and
 *  hidden, that waits for an undo (`clearPassedStart`); one deleted for good has no draft row left.
 *  One that fails on an error is told in another job (`startOnDateFailed`; errors.ts `orTell`). */
export const startOnDate = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    await orTell(
      `League ${leagueId}: ${LEAGUE_JOB_FAILED.draftStart} at its date`,
      () => ctx.runMutation(internal.draft.draftStart.makeStartOnDate, { leagueId }),
      (error) => ctx.scheduler.runAfter(0, internal.draft.draftStart.startOnDateFailed, { leagueId, error }),
    );
    return null;
  },
});

/** The start `startOnDate` makes, whole or not at all. */
export const makeStartOnDate = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const draft = await draftOf(ctx, leagueId);
    if (draft === null || draft.started !== undefined) return null;
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null || league.deletion !== undefined) return null;
    const refusal = await begin(ctx, league, draft);
    if (refusal !== null) await waitWithNoDate(ctx, league, draft, refusal);
    return null;
  },
});

/** The start at the league's date failed on `error`: the date is cleared and the commissioner told,
 *  as for any date the draft couldn't start on, so he can press start; and the admin is emailed why
 *  (S15.15). Does nothing once the date has been changed or cleared, or the draft started. In a
 *  league being deleted, it waits for an undo. */
export const startOnDateFailed = internalMutation({
  args: { leagueId: v.id("leagues"), error: v.string() },
  returns: v.null(),
  handler: async (ctx, { leagueId, error }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null || league.deletion !== undefined) return null;
    if (!(await clearPassedStart(ctx, league, draftStartRefusals.failed))) return null;
    await emailLeagueJobFailed(ctx, "draftStart", league, { at: Date.now(), failure: error, note: "The draft waits for its commissioner to press start or set a new date." });
    return null;
  },
});

/** Clears a start date that has come with the draft still waiting, telling its commissioner why, as
 *  for any date the draft couldn't start on (spec/04, Mail): it came while the league was frozen,
 *  its deletion now undone, or the start failed. Whether there was one. */
export async function clearPassedStart(ctx: MutationCtx, league: Doc<"leagues">, refusal = draftStartRefusals.beingDeleted): Promise<boolean> {
  const draft = await draftOf(ctx, league._id);
  if (draft?.startsAt === undefined || draft.startsAt > Date.now()) return false;
  // Undone the moment the date comes, its start may not have run yet.
  if (draft.startJob !== undefined) await ctx.scheduler.cancel(draft.startJob);
  await waitWithNoDate(ctx, league, draft, refusal);
  return true;
}

/** The draft, which didn't start at its date for `refusal`, clears it and waits for its
 *  commissioner, who is told. */
async function waitWithNoDate(ctx: MutationCtx, league: Doc<"leagues">, draft: Doc<"drafts">, refusal: string): Promise<void> {
  console.warn(`League ${league._id}'s draft didn't start at its date, and waits for its commissioner: ${refusal}`);
  await ctx.db.patch("drafts", draft._id, { startsAt: undefined, startJob: undefined });
  await tellNotStarted(ctx, league, draft.startsAt ?? Date.now(), refusal);
}

const onTheClock = v.object({ pick: v.number(), round: v.number(), teamId: v.id("teams"), name: v.string() });
/** A pick's clock: when it starts and runs out, and, while the draft is paused (draftPause.ts),
 *  when it was paused, its time left counted from then; `afterBreak` while the pick is back on its
 *  full clock after the site was down (draftClock.ts `restartAfterBreak`; S04.22). */
const pickClock = v.object({ startsAt: v.number(), endsAt: v.number(), pausedAt: v.optional(v.number()), afterBreak: v.optional(v.literal(true)) });
/** The team whose manager made the draft's last pick himself (pickWindow.ts), or null. */
const ownPickBy = v.union(v.id("teams"), v.null());

/** The league's draft as everyone in the league reads it: waiting, with its date (null: until the
 *  commissioner presses start), its rounds (null: the league has no squad size limit), the
 *  draft order now, and `notDrafting` once it said "We're not drafting" (S04.68); live, with when it started, its rounds, its order, fixed at the start, how many
 *  picks are made, the pick on the clock and its clock; ending, for the 10 seconds after its last
 *  pick, with when it ends and, while the commissioner has it paused, when he paused it (pickWindow.ts; #1458); or over, once those are up.
 *  Live or ending, `ownPickBy` is the team whose manager made the last pick himself, which he can
 *  undo until the next clock starts or the draft ends (null: an auto-pick, the commissioner's, or
 *  no pick yet). Live, `emailsBackAt` is when "you're up next" emails last were to start again after
 *  the day's ran out (S11.3), the room's notice showing until then. A waiting draft's rounds are those it would start with now. It takes no minute: one would change its args as the
 *  minute turns and blank the draft room while the new answer loads (#1531). */
export const ofLeague = query({
  args: { leagueId: v.id("leagues") },
  returns: v.union(
    v.object({ status: v.literal("waiting"), startsAt: v.union(v.number(), v.null()), rounds: v.union(v.number(), v.null()), order: v.array(teamInOrder), notDrafting: v.optional(v.literal(true)) }),
    v.object({
      status: v.literal("live"),
      startedAt: v.number(),
      rounds: v.number(),
      order: v.array(teamInOrder),
      picksMade: v.number(),
      onTheClock,
      clock: pickClock,
      ownPickBy,
      emailsBackAt: v.optional(v.number()),
    }),
    v.object({
      status: v.literal("ending"),
      startedAt: v.number(),
      rounds: v.number(),
      order: v.array(teamInOrder),
      picksMade: v.number(),
      endsAt: v.number(),
      pausedAt: v.optional(v.number()),
      ownPickBy,
    }),
    v.object({ status: v.literal("over"), startedAt: v.number(), rounds: v.number(), order: v.array(teamInOrder), picksMade: v.number() }),
  ),
  handler: async (ctx, { leagueId }) => {
    const { league } = await memberOf(ctx, leagueId);
    const [draft, teams] = await Promise.all([draftOf(ctx, leagueId), teamsOf(ctx, leagueId)]);
    const managers = await managerNamesOf(ctx, teams);
    if (draft?.started === undefined) {
      const rounds = roundsOf(await latestRules(ctx, leagueId));
      const notDrafting = draft?.notDrafting !== undefined && { notDrafting: true as const };
      return { status: "waiting" as const, startsAt: draft?.startsAt ?? null, rounds, order: teamOrderOf(teams, league, managers), ...notDrafting };
    }
    const { at, teamIds, rounds } = draft.started;
    const names = new Map(teams.map((team) => [team._id, team.name]));
    const order = teamIds.map((teamId) => {
      const name = names.get(teamId);
      if (name === undefined) throw new Error(`League ${leagueId}'s draft names team ${teamId}, which isn't in the league`);
      return { teamId, name, managerName: managers.get(teamId) ?? null };
    });
    const last = await lastPickIn(ctx, leagueId);
    const picksMade = last?.pick ?? 0;
    const turn = turnAfter(draft, picksMade);
    const started = { startedAt: at, rounds, order, picksMade };
    const ownPickBy = last?.own === undefined ? null : last.teamId;
    if (turn === null && draft.clock?.closing) return { status: "ending" as const, ...started, endsAt: draft.clock.startsAt, pausedAt: draft.clock.paused?.at, ownPickBy };
    if (turn === null) return { status: "over" as const, ...started };
    const { startsAt, endsAt, paused, afterBreak } = liveClockOf(draft);
    const clock = { startsAt, endsAt, pausedAt: paused?.at, ...(afterBreak && { afterBreak }) };
    // A traded pick's owner is one of the draft's teams, each named in `order` above.
    const { name } = order.find(({ teamId }) => teamId === turn.team)!;
    // When "you're up next" emails start again, once the day's ran out (S11.3): the room shows its notice until then.
    const emailsBackAt = draft.upNextEmailsBackAt;
    return { status: "live" as const, ...started, onTheClock: { pick: turn.pick, round: turn.round, teamId: turn.team, name }, clock, ownPickBy, ...(emailsBackAt !== undefined && { emailsBackAt }) };
  },
});
