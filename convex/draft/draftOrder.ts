import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, query, type MutationCtx } from "../_generated/server";
import { memberOf, refuse, runnerOf, teamsOf } from "../shared/leagueAccess";
import { shuffle } from "../shared/shuffle";
import { tellDraftOrder } from "./draftLetters";
import { draftHasStarted, draftStageOf } from "./draftRow";

// The draft order (spec/04, Starting it; #1087, #1089). It starts as the order the teams joined
// in; the commissioner reorders it himself, which covers an order drawn offline, or draws it at
// random from the teams there then, as often as he likes until the draft starts. A team that joins
// after goes straight to the bottom, and nothing redraws it on its own (Craig, 4 Nov 2026, on #1087
// and #1089). The league row holds the order (`draftOrder`); a team it doesn't name, as one that
// joined since, follows the named in the order they joined, so a team joining needs no write here.
// If he never sets it, the draft runs in the order the teams joined. Each order he saves, and each
// draw, tells the whole league (S04.31; #2149).

/** Why a new order is refused, in the words the commissioner is shown. */
export const draftOrderRefusals = {
  teamsChanged: "The league's teams changed after you opened the draft order, so it wasn't saved. Check the order and move the team again.",
  started: "The draft has started, so its order can't change.",
};

/** A team in the draft order, with its manager's display name for the board (spec/25 S25.12): null
 *  while it has none. */
export const teamInOrder = v.object({ teamId: v.id("teams"), name: v.string(), managerName: v.union(v.string(), v.null()) });

/** The league's teams in the draft order: those `saved` names, in its order, then the rest in the
 *  order they joined (`teams` comes in that order). An id of a team no longer in the league is
 *  passed over. Pure. */
export function draftOrderOf<Team extends { _id: Id<"teams"> }>(teams: readonly Team[], saved: readonly Id<"teams">[] | undefined): Team[] {
  const byId = new Map(teams.map((team) => [team._id, team]));
  const named = (saved ?? []).flatMap((teamId) => byId.get(teamId) ?? []);
  const placed = new Set(named.map((team) => team._id));
  return [...named, ...teams.filter((team) => !placed.has(team._id))];
}

/** The league's draft order, first pick first, each team with its name and its manager's. */
export const teamOrderOf = (teams: Doc<"teams">[], league: Doc<"leagues">, managers: ReadonlyMap<Id<"teams">, string | null>) =>
  draftOrderOf(teams, league.draftOrder).map(({ _id, name }) => ({ teamId: _id, name, managerName: managers.get(_id) ?? null }));

/** A team in the draft order as League settings shows it: whether the commissioner picks for it
 *  ("I'll pick for this one", spec/04), or null for a team with a manager, which he can't mark. */
const settingsTeam = v.object({ teamId: v.id("teams"), name: v.string(), commissionerPicks: v.union(v.boolean(), v.null()) });

/** The draft order as League settings shows it, first pick first, whether the draft has started,
 *  which fixes it, and whether it is over (`isOver`: not in its last 10 seconds). For anyone in the league, who reads League settings (S03.12). */
export const teamOrder = query({
  args: { leagueId: v.id("leagues") },
  returns: v.object({ teams: v.array(settingsTeam), started: v.boolean(), over: v.boolean() }),
  handler: async (ctx, { leagueId }) => {
    const { league } = await memberOf(ctx, leagueId);
    const teams = draftOrderOf(await teamsOf(ctx, leagueId), league.draftOrder).map(({ _id, name, managerEmail, commissionerPicks }) => ({
      teamId: _id,
      name,
      commissionerPicks: managerEmail === undefined ? commissionerPicks === true : null,
    }));
    // After "We're not drafting" no draft started, so the order stays open, as rotating waivers and
    // level teams go by it, and isn't said to be over (S04.67; Craig, 31 Dec 2026: "Keep it open").
    const started = await draftHasStarted(ctx, leagueId);
    return { teams, started, over: started && (await draftStageOf(ctx, leagueId)) === "over" };
  },
});

/** The league, its teams and whoever runs it, if the draft order may still change; otherwise a
 *  refusal. */
async function orderChanger(ctx: MutationCtx, leagueId: Id<"leagues">) {
  const { email, league } = await runnerOf(ctx, leagueId);
  if (await draftHasStarted(ctx, leagueId)) refuse(draftOrderRefusals.started);
  return { email, league, teams: await teamsOf(ctx, leagueId) };
}

/** Saves `teamIds`, the league's `teams` in a new order, as its draft order and tells the whole
 *  league, `by` the one who set it, drawn at random when `drawn` (S04.31). */
async function saveOrder(ctx: MutationCtx, league: Doc<"leagues">, teams: Doc<"teams">[], teamIds: Id<"teams">[], by: string, drawn: boolean) {
  await ctx.db.patch("leagues", league._id, { draftOrder: teamIds });
  const names = new Map(teams.map((team) => [team._id, team.name]));
  await tellDraftOrder(ctx, league, by, teamIds.map((teamId) => names.get(teamId)!), drawn);
}

/** Saves `teamIds` as the draft order, first pick first. Refused once the draft has started, and
 *  unless they are the league's teams, each once: a team joined since the screen read them, or the
 *  order is wrong. */
export const setTeamOrder = mutation({
  args: { leagueId: v.id("leagues"), teamIds: v.array(v.id("teams")) },
  returns: v.null(),
  handler: async (ctx, { leagueId, teamIds }) => {
    const { email, league, teams } = await orderChanger(ctx, leagueId);
    const given = new Set(teamIds);
    if (given.size !== teamIds.length || teamIds.length !== teams.length || teams.some((team) => !given.has(team._id))) {
      refuse(draftOrderRefusals.teamsChanged);
    }
    await saveOrder(ctx, league, teams, teamIds, email, false);
    return null;
  },
});

/** "Draw at random" (Craig, 4 Nov 2026, on #1089): saves the league's teams now in a random order
 *  as the draft order. Refused once the draft has started. */
export const drawTeamOrder = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const { email, league, teams } = await orderChanger(ctx, leagueId);
    await saveOrder(ctx, league, teams, shuffle(teams.map((team) => team._id), Math.random), email, true);
    return null;
  },
});
