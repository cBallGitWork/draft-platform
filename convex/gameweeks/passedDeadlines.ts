import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { stillToDraft } from "../draft/draftRow";
import { takeAllOrThrow } from "../shared/cappedRead";
import { logFailure } from "../shared/errors";
import { heldFixturesSeason } from "../football/matches/fixtures";
import { seasonStartYear } from "../shared/time";
import { GAMEWEEKS_MOST } from "./usedGameweeks";

// A league's passed deadlines as recorded (#150; deadline.ts says why, deadlineRecorder.ts writes
// them): one a gameweek at most.

/** The league's passed deadlines, as recorded. */
export function passedDeadlineRowsOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"passedDeadlines">[]> {
  return takeAllOrThrow(
    ctx.db.query("passedDeadlines").withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId)),
    GAMEWEEKS_MOST,
    `More than ${GAMEWEEKS_MOST} passed deadlines are held for one league, so its latest gameweeks would read as not begun`,
  );
}

/** The league's passed deadlines, by gameweek. */
export async function passedDeadlinesOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Map<number, number>> {
  return new Map((await passedDeadlineRowsOf(ctx, leagueId)).map((row) => [row.gameweek, row.deadline]));
}

/** Records the league's `deadline` for the gameweek as passed at `now`, with whether the league was
 *  still to draft then, which the gameweek keeps whatever its squads hold later (S04.53, S04.62).
 *  Where that can't be read (a draft row written by hand twice), it is logged and the deadline is
 *  recorded without it, so the fault stays the league's own: the callers record every league in
 *  one go, and the gameweek is then judged as the league stands (`toDraftAsPassed`). */
export async function recordPassedDeadline(ctx: MutationCtx, leagueId: Id<"leagues">, gameweek: number, deadline: number, now: number): Promise<void> {
  let toDraft: boolean | undefined;
  try {
    toDraft = await stillToDraft(ctx, leagueId);
  } catch (error: unknown) {
    logFailure(`League ${leagueId}'s gameweek ${gameweek} was recorded without whether it was still to draft`, error);
  }
  await ctx.db.insert("passedDeadlines", { leagueId, gameweek, deadline, recordedAt: now, stillToDraft: toDraft });
}

/** The season a league plays, by the year it starts: the one its first passed deadline fell in. Null
 *  while none has passed. A league is one season's (Craig, 12 Nov 2026, on #1437: "a hard cut off
 *  when the season ends"), so a later season's gameweek of the same number is never one of its own (#4348). */
export const seasonOfDeadlines = (passed: ReadonlyMap<number, number>): number | null =>
  passed.size === 0 ? null : seasonStartYear(Math.min(...passed.values()));

/** The seasons, by the year each starts, whose last of `deadlines` fell before `made`: while a league
 *  has begun no gameweek, seasons it never played, as last season's for a league made between
 *  seasons (#4732). */
export function seasonsOverBefore(deadlines: Iterable<number | null>, made: number): Set<number> {
  const last = new Map<number, number>();
  for (const deadline of deadlines) {
    if (deadline === null) continue;
    const year = seasonStartYear(deadline);
    last.set(year, Math.max(last.get(year) ?? deadline, deadline));
  }
  return new Set([...last].filter(([, at]) => at < made).map(([year]) => year));
}

/** Each of the league's gameweeks `deadlines` holds, less those in a season it never plays: while it
 *  has begun no gameweek, one over before it was made, as the recorder judges (deadlineRecorder.ts,
 *  #4732). A gameweek with no deadline is kept unless every dated one is dropped: it is then last
 *  season's too, its matches all postponed into others. What a rules change is judged on
 *  (leagueRules.ts's `changesFromTimesOf`), so one made between seasons counts from next season's
 *  gameweek 1 (#4836). */
export async function ofSeasonsItPlays<G extends { deadline: number | null }>(ctx: QueryCtx, leagueId: Id<"leagues">, deadlines: readonly G[]): Promise<G[]> {
  if (seasonOfDeadlines(await passedDeadlinesOf(ctx, leagueId)) !== null) return [...deadlines];
  // Read with no refusal: a site change reads it for a league being deleted too.
  const league = await ctx.db.get("leagues", leagueId);
  if (league === null) throw new Error(`League ${leagueId} is not held, so the seasons it plays can't be judged`);
  const over = seasonsOverBefore(deadlines.map(({ deadline }) => deadline), league._creationTime);
  const kept = deadlines.filter(({ deadline }) => deadline === null || !over.has(seasonStartYear(deadline)));
  return over.size > 0 && kept.every(({ deadline }) => deadline === null) ? [] : kept;
}

/** The league's season once it is over: the matches the feed sends are a later season's, so its own
 *  are all marked dropped and its gameweeks' numbers hold another season's matches (#4348). Null
 *  while it plays the season held, or has begun no gameweek. */
export async function finishedSeasonOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<number | null> {
  const season = seasonOfDeadlines(await passedDeadlinesOf(ctx, leagueId));
  const held = await heldFixturesSeason(ctx);
  return season !== null && held !== null && held > season ? season : null;
}

/** The league's passed deadline for the gameweek, or null while none is recorded. */
export async function passedDeadlineOf(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number): Promise<number | null> {
  const row = await ctx.db
    .query("passedDeadlines")
    .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek))
    .unique();
  return row?.deadline ?? null;
}

/** The league's deadlines that stay where they are whatever the matches now say, by gameweek: each
 *  passed one (#150), else the one kept when FPL stopped sending its gameweek (#202). Not which
 *  gameweeks have begun: that is `passedDeadlinesOf`. */
export async function fixedDeadlinesOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Map<number, number>> {
  const kept = await takeAllOrThrow(
    ctx.db.query("keptDeadlines").withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId)),
    GAMEWEEKS_MOST,
    `More than ${GAMEWEEKS_MOST} kept deadlines are held for one league, so its latest dropped gameweeks' deadlines would be lost`,
  );
  return new Map([...kept.map((row): [number, number] => [row.gameweek, row.deadline]), ...(await passedDeadlinesOf(ctx, leagueId))]);
}
