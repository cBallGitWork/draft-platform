import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { takeAllOrThrow } from "../shared/cappedRead";
import { seasonOfMatches } from "../football/matches/fixtures";
import { seasonStartYear } from "../shared/time";
import type { ScheduledMatch } from "./deadline";
import { GAMEWEEKS_MOST } from "./usedGameweeks";

// Each gameweek's first kickoff, once passed, kept where it fell even if that match then leaves the
// gameweek (#414), as a passed deadline is (#150). The site's scoring version for a gameweek hangs
// on it (siteVersions.ts), and on when the gameweek first went final, which stats/gameweekFinals.ts records.
// deadlineRecorder.ts records the first kickoff before every write that can move one.
// Each season's gameweeks are numbered from 1 again, so it is kept by season and read for the
// season of the matches held.

/** Each gameweek's earliest kickoff among `matches`, by gameweek: none for a gameweek with no
 *  kickoff time. */
export function firstKickoffs(matches: readonly ScheduledMatch[]): Map<number, number> {
  const first = new Map<number, number>();
  for (const { gameweek, kickoff } of matches) {
    if (gameweek === null || kickoff === null) continue;
    first.set(gameweek, Math.min(kickoff, first.get(gameweek) ?? kickoff));
  }
  return first;
}

/** Records the first kickoff of each gameweek that has kicked off by `now` and has none recorded
 *  yet. Recording again does no harm. */
export async function recordGameweekStarts(ctx: MutationCtx, matches: readonly ScheduledMatch[], now: number): Promise<void> {
  const season = seasonOfMatches(matches);
  if (season === null) return;
  const recorded = await gameweekStartsOf(ctx, matches);
  // While a new season's matches arrive, last season's are still held: they start nothing in this one.
  const thisSeason = matches.filter(({ kickoff }) => kickoff !== null && seasonStartYear(kickoff) === season);
  for (const [gameweek, firstKickoff] of firstKickoffs(thisSeason)) {
    if (firstKickoff > now || recorded.has(gameweek)) continue;
    await ctx.db.insert("gameweekStarts", { competition: PREMIER_LEAGUE, season, gameweek, firstKickoff, recordedAt: now });
  }
}

/** Each recorded gameweek's first kickoff in the season of the held `matches`, by gameweek. */
export async function gameweekStartsOf(ctx: QueryCtx, matches: readonly ScheduledMatch[]): Promise<Map<number, number>> {
  return new Map([...(await recordedGameweeksOf(ctx, matches))].map(([gameweek, { firstKickoff }]) => [gameweek, firstKickoff]));
}

/** Each recorded gameweek in the season of the held `matches`, by gameweek: its first kickoff, and
 *  when it first went final, absent while it is under way (S14.39, S14.41). */
export async function recordedGameweeksOf(
  ctx: QueryCtx,
  matches: readonly ScheduledMatch[],
): Promise<Map<number, Pick<Doc<"gameweekStarts">, "firstKickoff" | "finalAt">>> {
  const rows = await startRowsOf(ctx, seasonOfMatches(matches));
  return new Map(rows.map(({ gameweek, firstKickoff, finalAt }) => [gameweek, { firstKickoff, finalAt }]));
}

/** Records that `gameweek`, in the season of the held `matches`, went final at `now`, the first time
 *  only: a gameweek that reopens keeps the moment it first went final (S14.41). Its first kickoff
 *  is recorded first, if no sync has yet. Returns whether this was that first time. */
export async function recordGameweekFinal(ctx: MutationCtx, matches: readonly ScheduledMatch[], gameweek: number, now: number): Promise<boolean> {
  const season = seasonOfMatches(matches);
  if (season === null) return false;
  await recordGameweekStarts(ctx, matches, now);
  const row = await ctx.db
    .query("gameweekStarts")
    .withIndex("by_season_and_gameweek", (q) => q.eq("season", season).eq("gameweek", gameweek))
    .unique();
  if (row === null || row.finalAt !== undefined) return false;
  await ctx.db.patch("gameweekStarts", row._id, { finalAt: now });
  return true;
}

/** Every gameweek start recorded for `season`, none for no season. */
export async function startRowsOf(ctx: QueryCtx, season: number | null) {
  if (season === null) return [];
  // Never more: `recordGameweekStarts` writes one row a season and gameweek.
  return takeAllOrThrow(
    ctx.db.query("gameweekStarts").withIndex("by_season_and_gameweek", (q) => q.eq("season", season)),
    GAMEWEEKS_MOST,
    `More than ${GAMEWEEKS_MOST} gameweek starts are held for one season, so its latest gameweeks' first kickoffs would be lost`,
  );
}
