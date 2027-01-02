import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { takeAllOrThrow } from "../shared/cappedRead";
import { byKickoff } from "../football/matches/fixtures";
import { groupedBy } from "../shared/groupedBy";
import { DAY_MS, seasonStartYear } from "../shared/time";
import { ukDayOf, ukMoment } from "../shared/ukDays";
import type { ScheduledMatch } from "./deadline";
import { GAMEWEEKS_MOST } from "./usedGameweeks";
import { firstKickoffs } from "./gameweekStarts";

// A gameweek is a date window (spec/05 S05.22, spec/07 S07.9; Craig, #1196): gameweek N opens on the
// Friday of the feed's round N as first scheduled, or its Tuesday when it is midweek (S05.72, #3612),
// and runs until round N+1's opens. Each match counts in the window it kicks off in, so one TV moves
// from Saturday to Friday stays and a rearranged one makes a double or a blank week. The feed's
// rounds aren't followed after that. The first time a sync sees a round with a kickoff time, its
// first kickoff is recorded here, and no later move changes it. Feed-agnostic: a round is the
// number the feed gives a match, Sportmonks' round. Rounds are
// numbered afresh each season, so they are kept by season, the one their kickoffs fall in.
//
// The deadline still follows the gameweek's first kickoff as it stands (spec/03, deadline.ts): only
// the windows' dates stay as first scheduled.

/** Matches by the season their kickoff falls in; one with no kickoff time is in none. */
function bySeason<Match extends ScheduledMatch>(matches: readonly Match[]): Map<number, Match[]> {
  return groupedBy(
    matches.filter((match): match is Match & { kickoff: number } => match.kickoff !== null),
    ({ kickoff }) => seasonStartYear(kickoff),
  );
}

/** Each recorded round's first kickoff in `season`, by round. */
export async function roundStartsOf(ctx: QueryCtx, season: number): Promise<Map<number, number>> {
  const rows = await takeAllOrThrow(
    ctx.db.query("roundStarts").withIndex("by_season_and_round", (q) => q.eq("season", season)),
    GAMEWEEKS_MOST,
    `More than ${GAMEWEEKS_MOST} round starts are held for one season, so its latest rounds' first kickoffs would be lost`,
  );
  return new Map(rows.map((row) => [row.round, row.firstKickoff]));
}

/** Records the first kickoff of each round in `matches` (`gameweek` is the feed's round) that has
 *  a kickoff time and none recorded yet. A round already recorded is left where it was first
 *  seen, so recording again does no harm. A sync hands its matches over in kickoff order
 *  (`inKickoffOrder`), so the first batch to name a round holds its first kickoff. */
export async function recordRoundStarts(ctx: MutationCtx, matches: readonly ScheduledMatch[], now: number): Promise<void> {
  for (const [season, inSeason] of bySeason(matches)) {
    const recorded = await roundStartsOf(ctx, season);
    for (const [round, firstKickoff] of firstKickoffs(inSeason)) {
      if (recorded.has(round)) continue;
      await ctx.db.insert("roundStarts", { competition: PREMIER_LEAGUE, season, round, firstKickoff, recordedAt: now });
    }
  }
}

/** The weekdays a gameweek opens on, in Date's own numbers, Sunday 0. */
const TUESDAY = 2;
const THURSDAY = 4;
const FRIDAY = 5;

/** When the week a round first kicks off in opens: midnight in the UK on its Tuesday for a kickoff
 *  from Tuesday to Thursday, on its Friday for one from Friday to Monday (S05.72). */
function weekOpens(firstKickoff: number): number {
  const day = ukDayOf(firstKickoff);
  const weekday = new Date(day).getUTCDay();
  const opensOn = weekday >= TUESDAY && weekday <= THURSDAY ? TUESDAY : FRIDAY;
  return ukMoment(day - ((weekday - opensOn + 7) % 7) * DAY_MS, 0, 0);
}

/** When each round's window opens, by round, from the rounds' first kickoffs (`starts`): when its
 *  week does, or at its own first kickoff where that is less than a day after the round before it
 *  first kicks off, or before it, as at Christmas, so it never takes that round's matches. Pure. */
export function windowOpenings(starts: ReadonlyMap<number, number>): Map<number, number> {
  const inOrder = [...starts].toSorted(([, one], [, other]) => one - other);
  return new Map(
    inOrder.map(([round, firstKickoff], index) => {
      const opens = weekOpens(firstKickoff);
      const before = inOrder[index - 1]?.[1];
      return [round, before !== undefined && opens < before + DAY_MS ? firstKickoff : opens];
    }),
  );
}

/** The gameweek a kickoff falls in: the round whose window opened the latest at or before it.
 *  Null with no kickoff time, or before the season's first round opens. Pure. */
export function windowGameweek(kickoff: number | null, openings: ReadonlyMap<number, number>): number | null {
  if (kickoff === null) return null;
  let found: { round: number; opens: number } | null = null;
  for (const [round, opens] of openings) {
    if (opens <= kickoff && (found === null || opens > found.opens)) found = { round, opens };
  }
  return found?.round ?? null;
}

/** The admin's move of the match to another gameweek (matchMoves.ts, #1417), or null while he
 *  hasn't moved it. */
export function moveOf(ctx: QueryCtx, fixtureId: number): Promise<Doc<"matchMoves"> | null> {
  return ctx.db
    .query("matchMoves")
    .withIndex("by_fixtureId", (q) => q.eq("fixtureId", fixtureId))
    .unique();
}

/** The most moves one sync reads at once: a season's 380 matches. */
export const MATCH_MOVES_READ_MOST = 380;

/** `matches` with each one's `gameweek` the window its kickoff falls in, in place of the feed's
 *  round, once each round new to the record has its start recorded. A match with no kickoff time
 *  is in no gameweek until it gets one, nor is one the feed puts in no round: its way of saying a
 *  postponed match waits for a new date, whatever kickoff it still names. A match the admin has
 *  moved stays in the gameweek he moved it to: the window rule yields to him (#1417), and where the
 *  rule would put it is kept on his move, for when he clears it. His moves are read once a sync. */
export async function placeInWindows<Match extends ScheduledMatch & { fixtureId: number }>(
  ctx: MutationCtx,
  matches: readonly Match[],
  now: number,
): Promise<Match[]> {
  await recordRoundStarts(ctx, matches, now);
  const openings = new Map<number, Map<number, number>>();
  for (const season of bySeason(matches).keys()) openings.set(season, windowOpenings(await roundStartsOf(ctx, season)));
  const held = await takeAllOrThrow(
    ctx.db.query("matchMoves"),
    MATCH_MOVES_READ_MOST,
    `More than ${MATCH_MOVES_READ_MOST} matches are moved, so a sync would leave some of the admin's moves unread`,
  );
  const moves = new Map(held.map((move) => [move.fixtureId, move]));
  const placed: Match[] = [];
  for (const match of matches) {
    const unmoved = match.kickoff === null || match.gameweek === null ? null : windowGameweek(match.kickoff, openings.get(seasonStartYear(match.kickoff))!);
    const move = moves.get(match.fixtureId);
    if (move !== undefined && move.unmoved !== unmoved) await ctx.db.patch("matchMoves", move._id, { unmoved });
    placed.push({ ...match, gameweek: move?.gameweek ?? unmoved });
  }
  return placed;
}

/** `matches` earliest kickoff first, those with no kickoff time last, so each round's first
 *  kickoff reaches `recordRoundStarts` in the first batch that names the round. Pure. */
export function inKickoffOrder<Match extends ScheduledMatch>(matches: readonly Match[]): Match[] {
  return byKickoff(matches);
}
