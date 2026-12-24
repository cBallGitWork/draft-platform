import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { overridesIn } from "../gameweekScorer/heldMatches";
import { matchRecordOf, matchRecordsOf, statusOf } from "../stats/matchRecordReads";
import { MINUTES_STAT, statValue } from "../stats/matchRecords";
import type { StoredScoringSet } from "../scoring/scoringSetShape";
import { siteScoringByGameweek, siteScoringInForce } from "../scoring/siteVersions";
import { inTenths } from "../scoring/values";
import { startedGameweeks } from "../gameweeks/seasonGameweeks";
import { gameweekFixtures, heldFixturesSeason, seasonFixtures } from "../shared/fixtures";
import { groupedBy } from "../shared/groupedBy";
import { isCurrent, playerByCode } from "../shared/players";
import { seasonStartYear } from "../shared/time";
import { matchPointsAt, pricedAtOf, type SeasonPointsOf } from "../stats/seasonPoints";
import { playerRecords } from "../stats/seasonRecords";
import { countedStats, newestSeasonWithTotals, seasonTotals } from "../stats/seasonStats";
import { addStats, type Stats } from "../stats/statTotals";
import { NOT_PLAYING_GAMEWEEKS, PERIOD_GAMEWEEKS, type Period } from "./periods";

// Every player's totals and points over the period Scouting's figures are over (periods.ts): the
// season, or the last 4 or 6 finished Premier League gameweeks, whatever the league's draft date, a
// match a player missed counting 0 minutes; before the season's first match, last season's final 4
// or 6 (Craig, 9 Nov 2026, on #1028, answer 5). The season is the list's: the newest with
// totals (seasonStats.ts), so last season's until the new one's first match. A gameweek is finished
// once every one of its matches with a kickoff has been read at full time. The season's totals are
// kept as records are written; a few gameweeks' are added up from their matches' records on read,
// at most 6 gameweeks of a few dozen records a match; each gameweek still to be played costs one
// status read on the way down to them.

/** One of the period's matches: its gameweek and every record held for it. */
type PeriodMatch = { fixture: Doc<"fixtures">; gameweek: number; records: Doc<"playerMatchStats">[] };

/** Every player's totals over the period, by his code, and the gameweeks it counts (none for the
 *  season, in order otherwise); `matches` are the period's matches, for its points, empty for the
 *  season. `season` is the season the totals are from, null with none held. */
interface PeriodTotals {
  season: number | null;
  gameweeks: number[];
  totals: Map<number, Stats>;
  matches: PeriodMatch[];
}

/** Every player's totals over `period`. */
export async function periodTotals(ctx: QueryCtx, chosen: Period): Promise<PeriodTotals> {
  if (chosen !== "season") return lastGameweeksTotals(ctx, PERIOD_GAMEWEEKS[chosen]);
  const season = await newestSeasonWithTotals(ctx);
  return { season, gameweeks: [], totals: season === null ? new Map() : await seasonTotals(ctx, season), matches: [] };
}

/** Every player's totals over the last `count` finished gameweeks of the newest season with
 *  totals, counted as a period's are: Scouting's last 4 or 6, and a club's Squad tab's last five
 *  (clubSquad.ts). `only` reads just those players' records rather than every man's in the
 *  matches: a team's few waiting bids (waiverClaims.ts). */
export async function lastGameweeksTotals(ctx: QueryCtx, count: number, only?: readonly number[]): Promise<PeriodTotals> {
  const season = await newestSeasonWithTotals(ctx);
  if (season === null) return { season, gameweeks: [], totals: new Map(), matches: [] };
  const byGameweek = await lastFinishedGameweeks(ctx, season, count);
  const theirs = only && (await recordsOf(ctx, season, byGameweek.flatMap(([, fixtures]) => fixtures), only));
  const recordsIn = async (fixtureCode: number) => (theirs ? (theirs.get(fixtureCode) ?? []) : matchRecordsOf(ctx, fixtureCode, "the period's totals"));
  const matches = await Promise.all(
    byGameweek.flatMap(([gameweek, fixtures]) => fixtures.map(async (fixture) => ({ fixture, gameweek, records: await recordsIn(fixture.code) }))),
  );
  const totals = new Map<number, Stats>();
  for (const { records } of matches) {
    for (const record of records) totals.set(record.playerCode, addStats(totals.get(record.playerCode) ?? {}, countedStats(record)));
  }
  return { season, gameweeks: byGameweek.map(([gameweek]) => gameweek).toSorted((one, other) => one - other), totals, matches };
}

/** These players' records in the matches, by match. A man's own club's are looked up one by one;
 *  one missing from any of them may have played it for another club, so his season's are read. */
async function recordsOf(ctx: QueryCtx, season: number, fixtures: readonly Doc<"fixtures">[], playerCodes: readonly number[]): Promise<Map<number, Doc<"playerMatchStats">[]>> {
  const theirs = await Promise.all(
    playerCodes.map(async (playerCode) => {
      const clubCode = (await playerByCode(ctx, playerCode))?.clubCode ?? null;
      const clubs = fixtures.filter((fixture) => fixture.homeClubCode === clubCode || fixture.awayClubCode === clubCode);
      const held = (await Promise.all(clubs.map(({ code }) => matchRecordOf(ctx, code, playerCode)))).filter((record) => record !== null);
      return held.length === clubs.length && held.length > 0 ? held : playerRecords(ctx, playerCode, season, "points over the period");
    }),
  );
  return groupedBy(theirs.flat(), (record) => record.fixtureCode);
}

/** Which of these players aren't playing (spec/05 `S05.79`): no minutes in any of his club's last
 *  NOT_PLAYING_GAMEWEEKS finished gameweeks of the season the feed sends, a gameweek his club didn't
 *  play in not counting. One whose club hasn't played that many yet, as at a season's start, is
 *  playing, and so is one the football sync doesn't hold: nothing says either way. One who has left
 *  the Premier League is marked so already (`hasLeft`), and isn't judged, so his old club's season
 *  isn't walked. */
export async function notPlayingOf(ctx: QueryCtx, playerCodes: readonly number[]): Promise<Set<number>> {
  const season = await heldFixturesSeason(ctx);
  const players = (await Promise.all(playerCodes.map((code) => playerByCode(ctx, code)))).filter((player): player is Doc<"players"> => player !== null && isCurrent(player));
  if (season === null || players.length === 0) return new Set();
  const plays = (fixtures: readonly Doc<"fixtures">[], clubCode: number) => fixtures.some((fixture) => fixture.homeClubCode === clubCode || fixture.awayClubCode === clubCode);
  const clubsGameweeks = (finished: readonly FinishedGameweek[], clubCode: number) =>
    finished.filter(([, fixtures]) => plays(fixtures, clubCode)).slice(0, NOT_PLAYING_GAMEWEEKS).map(([gameweek]) => gameweek);
  const clubCodes = [...new Set(players.map(({ clubCode }) => clubCode))];
  const finished = await finishedGameweeks(ctx, season, (sofar) => clubCodes.every((clubCode) => clubsGameweeks(sofar, clubCode).length === NOT_PLAYING_GAMEWEEKS));
  const gameweekOf = new Map(finished.flatMap(([gameweek, fixtures]) => fixtures.map(({ code }) => [code, gameweek] as const)));
  const records = await recordsOf(ctx, season, finished.flatMap(([, fixtures]) => fixtures), players.map(({ code }) => code));
  const playedIn = new Map<number, Set<number>>();
  for (const record of [...records.values()].flat()) {
    const gameweek = gameweekOf.get(record.fixtureCode);
    if (gameweek === undefined || (statValue(record, MINUTES_STAT) ?? 0) === 0) continue;
    playedIn.set(record.playerCode, (playedIn.get(record.playerCode) ?? new Set()).add(gameweek));
  }
  return new Set(
    players
      .filter(({ code, clubCode }) => {
        const counted = clubsGameweeks(finished, clubCode);
        return counted.length === NOT_PLAYING_GAMEWEEKS && !counted.some((gameweek) => playedIn.get(code)?.has(gameweek));
      })
      .map(({ code }) => code),
  );
}

/** The last `count` finished gameweeks of `season`, newest first, each with its matches. */
const lastFinishedGameweeks = (ctx: QueryCtx, season: number, count: number) => finishedGameweeks(ctx, season, (sofar) => sofar.length === count);

/** A finished gameweek and its matches. */
type FinishedGameweek = [number, Doc<"fixtures">[]];

/** `season`'s finished gameweeks, newest first, each with its matches, until those found are
 *  `enough`, or none is left. */
async function finishedGameweeks(ctx: QueryCtx, season: number, enough: (sofar: readonly FinishedGameweek[]) => boolean): Promise<FinishedGameweek[]> {
  const { gameweeks, matchesIn } = await countedGameweeks(ctx, season);
  const finished: FinishedGameweek[] = [];
  for (const gameweek of gameweeks.toSorted((one, other) => other - one)) {
    if (enough(finished)) break;
    const fixtures = await matchesIn(gameweek);
    if (fixtures.length > 0 && (await everyMatchRead(ctx, fixtures))) finished.push([gameweek, fixtures]);
  }
  return finished;
}

/** Whether every one of these matches has been read at full time. The latest kickoff is asked
 *  first and the walk stops at the first unread match, so a gameweek still to be played costs one
 *  read, not one a match (#1552). */
async function everyMatchRead(ctx: QueryCtx, fixtures: readonly Doc<"fixtures">[]): Promise<boolean> {
  for (const fixture of fixtures.toSorted((one, other) => other.kickoff! - one.kickoff!)) {
    if ((await statusOf(ctx, fixture.code)) === null) return false;
  }
  return true;
}

/** The season's gameweeks that may be finished, and each one's matches with a kickoff. In the season
 *  the feed still sends, those begun (seasonGameweeks.ts), each read as it is asked for, only the
 *  matches still sent; in an earlier one, which the feed sends none of, the whole season's at once. */
async function countedGameweeks(ctx: QueryCtx, season: number): Promise<{ gameweeks: number[]; matchesIn(gameweek: number): Promise<Doc<"fixtures">[]> }> {
  if (season === (await heldFixturesSeason(ctx))) {
    const ofSeason = ({ kickoff }: Doc<"fixtures">) => kickoff !== null && seasonStartYear(kickoff) === season;
    return { gameweeks: await startedGameweeks(ctx, season), matchesIn: async (gameweek) => (await gameweekFixtures(ctx, gameweek, "the period would be cut short")).filter(ofSeason) };
  }
  const held = (await seasonFixtures(ctx, season, "the period would be cut short")).filter(({ gameweek }) => gameweek !== null);
  const byGameweek = groupedBy(held, (fixture) => fixture.gameweek!);
  return { gameweeks: [...byGameweek.keys()], matchesIn: async (gameweek) => byGameweek.get(gameweek)! };
}

/** How a season's matches are priced: the site's set for each gameweek, and whether the league's
 *  overrides count. */
interface PeriodPricing {
  overridden: boolean;
  setIn: (gameweek: number) => StoredScoringSet;
}

/** How `season`'s matches are priced. In the season the feed sends, each gameweek is priced under
 *  the site's set in force then, and the league's override of a match counts in its place
 *  (seasonPoints.ts); in an earlier season, under the site's set in force, never a waiting patch's,
 *  with no overrides, as last season's points are (shownSeasonPoints.ts). */
async function periodPricingOf(ctx: QueryCtx, season: number | null): Promise<PeriodPricing> {
  if (season !== null && season === (await heldFixturesSeason(ctx))) return { overridden: true, setIn: await siteScoringByGameweek(ctx) };
  const inForce = await siteScoringInForce(ctx);
  return { overridden: false, setIn: () => inForce };
}

/** Each player's points over the period's matches, by his code and his positions now: each match
 *  he played at his main position, as his card prices it, or in a classic league at his line under
 *  classic's own set (seasonPoints.ts `pricedAtOf`), null ("—") with none priced. A caller asking
 *  for several periods of one season hands in its `pricing`, so it is read once. */
export async function periodPointsIn(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  { season, matches }: PeriodTotals,
  pricing?: PeriodPricing,
): Promise<SeasonPointsOf> {
  const { overridden, setIn } = pricing ?? (await periodPricingOf(ctx, season));
  const played = await Promise.all(
    matches.map(async ({ fixture, gameweek, records }) => {
      const overrides = overridden ? await overridesIn(ctx, leagueId, fixture.code) : new Map<number, number>();
      return records
        .filter((record) => record.played !== false)
        .map((record) => ({ record, set: setIn(gameweek), override: overrides.get(record.playerCode) ?? null }));
    }),
  );
  const byPlayer = groupedBy(played.flat(), ({ record }) => record.playerCode);
  return (playerCode, positions, line) => {
    const at = pricedAtOf(positions, line);
    if (at === null) return null;
    const priced = (byPlayer.get(playerCode) ?? []).flatMap(({ record, set, override }) => {
      const points = override ?? matchPointsAt(record, set, at);
      return points === null ? [] : [points];
    });
    return priced.length === 0 ? null : inTenths(priced.reduce((total, points) => total + points, 0));
  };
}

/** Each player's points in each of the last `count` finished gameweeks: the gameweeks, oldest first,
 *  and a reader for each, as `periodPointsIn` prices them. A club's Squad tab and a trade's new
 *  offer. `only` reads just those players' records. */
export async function gameweeksPointsIn(ctx: QueryCtx, leagueId: Id<"leagues">, count: number, only?: readonly number[]): Promise<{ gameweeks: number[]; pointsIn: SeasonPointsOf[] }> {
  const form = await lastGameweeksTotals(ctx, count, only);
  const pricing = await periodPricingOf(ctx, form.season);
  const pointsIn = await Promise.all(
    form.gameweeks.map((gameweek) => periodPointsIn(ctx, leagueId, { ...form, matches: form.matches.filter((match) => match.gameweek === gameweek) }, pricing)),
  );
  return { gameweeks: form.gameweeks, pointsIn };
}
