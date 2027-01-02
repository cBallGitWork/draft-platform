import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { heldFixturesSeason, playsIn } from "../football/matches/fixtures";
import { isCurrent, playerById } from "../football/clubs/players";
import { MINUTES_STAT, statValue } from "../stats/matchRecords";
import { premierLeagueOnly } from "../shared/competitions";
import { seasonStartOf } from "../shared/time";
import { statusOf } from "../stats/matchRecordReads";
import { finishedGameweeks, recordsOf, type FinishedGameweek } from "./period";
import { NO_MINUTES } from "./scoutWords";
import { NOT_PLAYING_GAMEWEEKS } from "./periods";

// Who isn't playing (spec/05 `S05.83`; Craig, 24 Dec 2026, on #3794): the one answer My team's tag
// and Best XI (`S05.82`) both read, over finished gameweeks as Scouting's periods count them
// (period.ts).

/** How many of his club's finished matches this season in a row, newest first, he had no minutes
 *  in: those since the newest finished match of the season the feed sends among `playedIn`, the
 *  matches he had minutes in, for any club. Each match counts once it is read at full time, whether
 *  or not the rest of its gameweek is (#4584), and the walk stops at his last. NO_MINUTES with none
 *  in `playedIn`. Null while his club has finished none by `now`, as at a season's start, or the
 *  football sync holds no season: nothing to count (a scout's brief, `S19.9`, #4447). */
export async function clubMatchesMissed(ctx: QueryCtx, clubId: number, playedIn: ReadonlySet<number>, now: number): Promise<number | typeof NO_MINUTES | null> {
  const season = await heldFixturesSeason(ctx);
  if (season === null) return null;
  // Uncapped: newest first, stopping at his last match, within one season's few hundred.
  const kickedOff = ctx.db
    .query("fixtures")
    .withIndex("by_droppedAt_and_kickoff", (q) => q.eq("droppedAt", undefined).gte("kickoff", seasonStartOf(season)).lte("kickoff", now))
    .order("desc")
    .filter(premierLeagueOnly);
  let missed = 0;
  for await (const fixture of kickedOff) {
    const his = playedIn.has(fixture.fixtureId);
    if ((!his && !playsIn(fixture, clubId)) || (await statusOf(ctx, fixture.fixtureId)) === null) continue;
    if (his) return missed;
    if (playedIn.size === 0) return NO_MINUTES;
    missed += 1;
  }
  return missed === 0 ? null : missed;
}

/** Which of these players aren't playing: no minutes in any of his club's last
 *  NOT_PLAYING_GAMEWEEKS finished gameweeks of the season the feed sends, a gameweek his club didn't
 *  play in not counting. One whose club hasn't played that many yet, as at a season's start, is
 *  playing, and so is one the football sync doesn't hold: nothing says either way. One who has left
 *  the Premier League is marked so already (`hasLeft`), and isn't judged, so his old club's season
 *  isn't walked. */
export async function notPlayingOf(ctx: QueryCtx, playerIds: readonly number[]): Promise<Set<number>> {
  const season = await heldFixturesSeason(ctx);
  const players = (await Promise.all(playerIds.map((code) => playerById(ctx, code)))).filter((player): player is Doc<"players"> => player !== null && isCurrent(player));
  if (season === null || players.length === 0) return new Set();
  const clubsGameweeks = (finished: readonly FinishedGameweek[], clubId: number) =>
    finished.filter(([, fixtures]) => fixtures.some((fixture) => playsIn(fixture, clubId))).slice(0, NOT_PLAYING_GAMEWEEKS).map(([gameweek]) => gameweek);
  const clubIds = [...new Set(players.map(({ clubId }) => clubId))];
  const finished = await finishedGameweeks(ctx, season, (sofar) => clubIds.every((clubId) => clubsGameweeks(sofar, clubId).length === NOT_PLAYING_GAMEWEEKS));
  const gameweekOf = new Map(finished.flatMap(([gameweek, fixtures]) => fixtures.map(({ fixtureId }) => [fixtureId, gameweek] as const)));
  const records = await recordsOf(ctx, season, finished.flatMap(([, fixtures]) => fixtures), players.map(({ playerId }) => playerId));
  const playedIn = new Map<number, Set<number>>();
  for (const record of [...records.values()].flat()) {
    const gameweek = gameweekOf.get(record.fixtureId);
    if (gameweek === undefined || (statValue(record, MINUTES_STAT) ?? 0) === 0) continue;
    playedIn.set(record.playerId, (playedIn.get(record.playerId) ?? new Set()).add(gameweek));
  }
  return new Set(
    players
      .filter(({ playerId, clubId }) => {
        const counted = clubsGameweeks(finished, clubId);
        return counted.length === NOT_PLAYING_GAMEWEEKS && !counted.some((gameweek) => playedIn.get(playerId)?.has(gameweek));
      })
      .map(({ playerId }) => playerId),
  );
}
