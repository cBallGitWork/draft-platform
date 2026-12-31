import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Position } from "../positions/positionTables";
import type { DraftStage } from "../rules/leagueSettingsPart";
import { anyoneHeld } from "../squads/squadPlace";
import { pickOnTheClock, picksLeftFor } from "./snakeOrder";

// A league's draft row (../schema/draft.ts's `drafts`; spec/04, Starting it; #1089), read: by the
// draft's start (draftStart.ts), its order (draftOrder.ts) and joining (../leagues/teams.ts), which
// each stop once it has started; how many picks it has made and the pick on its clock (draftPicks.ts,
// draftPlayers.ts); whether it is live, while the commissioner's assign, move and release are refused
// (../squads/squads.ts); and whether it is over, before which free agency and waivers are shut
// (../waivers/).

/** A draft's pick clock, as its row holds it. */
export type Clock = NonNullable<Doc<"drafts">["clock"]>;

/** The league's draft row, or null while it has none: its commissioner has set no start yet. */
export function draftOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"drafts"> | null> {
  return ctx.db
    .query("drafts")
    .withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId))
    .unique();
}

/** The league's draft's last pick, or null while none is made. */
export function lastPickIn(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"draftPicks"> | null> {
  return ctx.db
    .query("draftPicks")
    .withIndex("by_leagueId_and_pick", (q) => q.eq("leagueId", leagueId))
    .order("desc")
    .first();
}

/** Whether the draft's last pick, `last`, is one its manager made himself whose 10 seconds to undo
 *  still run at `now` (pickWindow.ts; #1458): they end as the next clock starts, or the draft ends,
 *  and a pause freezes them (Craig, 4 Nov 2026, on #1091). */
export function undoWindowOpen(draft: Doc<"drafts">, last: Doc<"draftPicks"> | null, now: number): boolean {
  const clock = draft.clock;
  return last?.own !== undefined && clock !== undefined && (clock.paused?.at ?? now) < clock.startsAt;
}

/** How many picks the league's draft has made (draftPicks.ts): its last pick's number, or 0. */
export async function picksMadeIn(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<number> {
  return (await lastPickIn(ctx, leagueId))?.pick ?? 0;
}

/** The positions each player the league's draft has taken had when he was drafted, by his code: the
 *  rest of the draft counts him at them, so a position he loses since can't leave his team with no
 *  legal pick (Craig, 11 Nov 2026, on #1484). */
export async function draftedPositionsIn(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Map<number, Position[]>> {
  const picks = await ctx.db
    .query("draftPicks")
    .withIndex("by_leagueId_and_pick", (q) => q.eq("leagueId", leagueId))
    .collect();
  return new Map(picks.map(({ playerCode, positions }) => [playerCode, positions]));
}

/** The clock of `draft`, live with a pick on it, which always has one (draftClock.ts). */
export function liveClockOf(draft: Doc<"drafts">): NonNullable<Doc<"drafts">["clock"]> {
  if (draft.clock === undefined) throw new Error(`League ${draft.leagueId}'s live draft has no clock`);
  return draft.clock;
}

/** Whether the league's draft has started. */
export async function draftHasStarted(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<boolean> {
  return (await draftOf(ctx, leagueId))?.started !== undefined;
}

/** A started draft, as its row holds it. */
export type StartedDraft = NonNullable<Doc<"drafts">["started"]>;

/** A pick on a draft's clock (snakeOrder.ts). */
export type Turn = NonNullable<ReturnType<typeof pickOnTheClock<Id<"teams">>>>;

/** The pick on the draft's clock once `picksMade` picks are made, after any trade (snakeOrder.ts),
 *  or null before it starts and once every pick is made: the one place that works out whose pick
 *  it is from the draft's row (#1735). Pure. */
export function turnAfter(draft: Doc<"drafts">, picksMade: number): Turn | null {
  const started = draft.started;
  if (started === undefined) return null;
  return pickOnTheClock(started.teamIds, started.rounds, picksMade, draft.tradedPicks ?? []);
}

/** The pick on the draft's clock now, after any trade, or null before it starts and once it is over. */
export async function turnNow(ctx: QueryCtx, draft: Doc<"drafts">): Promise<Turn | null> {
  if (draft.started === undefined) return null;
  return turnAfter(draft, await picksMadeIn(ctx, draft.leagueId));
}

/** How many picks `teamId` has left in the started draft, counting one on the clock (snakeOrder.ts's
 *  `picksLeftFor`): the pick and the draft room's greyed-out list both count them here. */
export async function picksLeftOf(ctx: QueryCtx, draft: Doc<"drafts">, started: StartedDraft, teamId: Id<"teams">): Promise<number> {
  return picksLeftFor(started.teamIds, started.rounds, await picksMadeIn(ctx, draft.leagueId), draft.tradedPicks ?? [], teamId);
}

/** From when a run may take the players nobody drafted, while they are still to go on waivers
 *  (`undraftedDue`; S08.38), or null once they have, or never will. */
export async function undraftedDueIn(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<number | null> {
  return (await draftOf(ctx, leagueId))?.undraftedDue ?? null;
}

/** The players nobody drafted are on waivers now, so the league's hold on them ends (S08.38). */
export async function undraftedDone(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  const draft = await draftOf(ctx, leagueId);
  if (draft?.undraftedDue !== undefined) await ctx.db.patch("drafts", draft._id, { undraftedDue: undefined });
}

/** Whether `draft` is live: started, with a pick still on the clock (snakeOrder.ts) or its last
 *  pick's 10 seconds still running (draftClock.ts; #1458). Before it starts and once it is over, it
 *  isn't. For a caller that already holds the league's draft row (`draftOf`). */
export async function isLive(ctx: QueryCtx, draft: Doc<"drafts"> | null): Promise<boolean> {
  return draft !== null && (draft.clock?.closing === true || (await turnNow(ctx, draft)) !== null);
}

/** Whether `draft` is over: started, with no pick left on the clock, or never to be, its
 *  commissioner having said "We're not drafting" (S04.54; notDrafting.ts). Free agency, waivers and
 *  player trades wait for it (spec/08, Craig, 8 Nov 2026: "refused until drafted"; #1326). For a
 *  caller that already holds the league's draft row (`draftOf`). */
export async function isOver(ctx: QueryCtx, draft: Doc<"drafts"> | null): Promise<boolean> {
  if (draft?.notDrafting !== undefined) return true;
  return draft?.started !== undefined && !(await isLive(ctx, draft));
}

/** Whether the league's draft is live (`isLive`). */
export async function draftIsLive(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<boolean> {
  return isLive(ctx, await draftOf(ctx, leagueId));
}

/** Where the league's draft stands: to come until it starts, then under way until it is over
 *  (`isOver`). */
export async function draftStageOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<DraftStage> {
  const draft = await draftOf(ctx, leagueId);
  if (draft?.notDrafting !== undefined) return "over";
  if (draft?.started === undefined) return "toCome";
  return (await isOver(ctx, draft)) ? "over" : "underWay";
}

/** Whether the league's draft is over (`isOver`). */
export async function draftIsOver(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<boolean> {
  return isOver(ctx, await draftOf(ctx, leagueId));
}

/** Whether the league is still to draft (S04.53): its draft has started and isn't over, or hasn't
 *  started with every squad empty. One whose squads were filled by hand, with no draft, isn't, as a
 *  draft can't start while a squad holds a player (draftStart.ts); nor is one whose commissioner has
 *  said "We're not drafting" (S04.54), whatever its squads hold. Until it drafts, a gameweek whose
 *  deadline passes counts for nothing and locks nothing; once it has, the draft's end has set the
 *  scoring start after them (../gameweeks/scoringStart.ts's `startAfterDraft`). Each passed gameweek
 *  is judged as it stood at its deadline (`toDraftAsPassed`). Home's `draftToCome`
 *  (../home/runLeague.ts) agrees on that one and differs on purpose in one case: squads filled by hand and a draft row not
 *  yet started (a date set, an auto-pick switch, a traded pick). Home shows that draft as to come;
 *  here the squads score, as that draft can't start until they are emptied. */
export async function stillToDraft(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<boolean> {
  const draft = await draftOf(ctx, leagueId);
  if (draft?.started !== undefined || draft?.notDrafting !== undefined) return !(await isOver(ctx, draft));
  return !(await anyoneHeld(ctx, leagueId));
}

/** A passed deadline's gameweek, and whether the league was still to draft as it passed. */
type PassedAs = Pick<Doc<"passedDeadlines">, "gameweek" | "stillToDraft">;

/** Whether the league was still to draft as each gameweek's deadline passed, by gameweek, from its
 *  passed deadlines' `rows`: one that passed before it drafted counts for nothing, even once squads
 *  are filled by hand after it (S04.53), and one that scored with squads filled by hand still counts
 *  once they are emptied for a draft (S04.62). A gameweek not recorded, or recorded before rows said,
 *  is judged on the league as it stands now (`stillToDraft`). */
export async function toDraftAsPassed(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  rows: readonly PassedAs[],
): Promise<(gameweek: number) => boolean> {
  const recorded = new Map(rows.flatMap(({ gameweek, stillToDraft }) => (stillToDraft === undefined ? [] : [[gameweek, stillToDraft] as const])));
  const now = await stillToDraft(ctx, leagueId);
  return (gameweek) => recorded.get(gameweek) ?? now;
}

/** Whether the league, still to draft or as its draft ends, scored a gameweek with squads filled by
 *  hand, as its deadline recorded it: its
 *  gameweeks then stand once the squads are emptied for a draft (S04.62), so its scoring start stays
 *  as it is (S04.12). `scored` is the gameweeks it has scored (../gameweekScorer/gameweekScores.ts's
 *  `begunGameweeks`). */
export const scoredByHand = (rows: readonly PassedAs[], scored: readonly number[]) =>
  rows.some(({ gameweek, stillToDraft }) => stillToDraft === false && scored.includes(gameweek));
