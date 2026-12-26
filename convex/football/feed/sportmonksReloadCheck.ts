import { paginationOptsValidator } from "convex/server";
import { v, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import { internalAction, internalQuery, type ActionCtx } from "../../_generated/server";
import { STARTER_COUNT } from "../../lineup/lineup";
import { positionsFrom } from "../../positions/playerPositions";
import { EVERY_LEAGUE, howPositionsCount } from "../../positions/positionSettings";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { inPremierLeague } from "../../shared/competitions";
import { LIVE_WINDOW_MS } from "./dueMatches";
import { groupedBy } from "../../shared/groupedBy";
import { findClubById, playerById } from "../clubs/players";
import { seasonName, seasonStartYear } from "../../shared/time";
import { SEASON_PLAYERS_MOST } from "../../stats/matchRecords";

// The go or no-go list after a season load (#3446; docs/setup.md, "The fresh start"), run by hand
// and changing nothing:
//   npx convex run football/feed/sportmonksReloadCheck:run '{"competition":8}'
// It counts what the site holds of one competition, season by season, and names what is missing or
// points at a row that isn't there: `ok` is true with no problem found. Whether every season asked
// for was loaded only the reader knows, so each one held is listed. It reads every match record of
// the competition, about 15,000 a season, a page at a time: for after a load, never a timed job.

/** The most of each held at once, several seasons' together, with room. More throws, never a
 *  silent cut. */
const CLUBS_MOST = 200;
const MATCHES_MOST = 6_000;
const PLAYERS_MOST = 8_000;
/** Match records read in one page, each about 1.5 KB. */
const RECORDS_PAGE = 2_000;
/** Position rows read in one page. */
const POSITIONS_PAGE = 500;
/** The most ids looked up in one read, and named in one problem. */
const LOOKED_UP_MOST = 500;
const NAMED_MOST = 20;
/** Each match has two sides, and each pair of clubs plays twice in a season. */
const SIDES = 2;
const MEETINGS = 2;

const heldMatch = v.object({
  fixtureId: v.number(),
  /** The year its season starts; the held season's for one waiting for a date. */
  season: v.number(),
  round: v.union(v.number(), v.null()),
  clubs: v.array(v.number()),
  /** Over by now and not marked abandoned or awarded, so its stats should be held. */
  played: v.boolean(),
  /** Every man who played has his stats. */
  whole: v.boolean(),
});
type HeldMatch = Infer<typeof heldMatch>;

/** What is held of a competition but its match records. */
export const football = internalQuery({
  args: { competition: v.number(), now: v.number() },
  returns: v.object({
    clubs: v.array(v.object({ clubId: v.number(), current: v.boolean() })),
    players: v.array(v.object({ playerId: v.number(), clubId: v.number(), current: v.boolean() })),
    matches: v.array(heldMatch),
    /** Matches with a stats row and no match. */
    strayStatuses: v.array(v.number()),
    /** The tables holding a row that names no competition. */
    unnamed: v.array(v.string()),
  }),
  handler: async (ctx, { competition, now }) => {
    const tooMany = (what: string) => `More ${what} are held than the check counts, so it would miss some`;
    const clubs = await takeAllOrThrow(ctx.db.query("clubs").withIndex("by_competition", (q) => q.eq("competition", competition)), CLUBS_MOST, tooMany("clubs"));
    const players = await takeAllOrThrow(ctx.db.query("players").withIndex("by_competition", (q) => q.eq("competition", competition)), PLAYERS_MOST, tooMany("players"));
    const fixtures = await takeAllOrThrow(ctx.db.query("fixtures").withIndex("by_competition", (q) => q.eq("competition", competition)), MATCHES_MOST, tooMany("matches"));
    const statuses = (await takeAllOrThrow(ctx.db.query("matchStatsStatus"), MATCHES_MOST, tooMany("match stats rows"))).filter((row) => row.competition === competition);
    const called = new Set((await takeAllOrThrow(ctx.db.query("abandonedMatches"), MATCHES_MOST, tooMany("abandoned matches"))).map(({ fixtureId }) => fixtureId));
    const stateOf = new Map(statuses.map(({ fixtureId, state }) => [fixtureId, state]));
    const codes = new Set(fixtures.map(({ fixtureId }) => fixtureId));
    const seasons = fixtures.flatMap(({ kickoff }) => (kickoff === null ? [] : [seasonStartYear(kickoff)]));
    const newest = seasons.length === 0 ? seasonStartYear(now) : Math.max(...seasons);
    const unnamed: string[] = [];
    for (const table of ["clubs", "players", "fixtures"] as const) {
      if ((await ctx.db.query(table).withIndex("by_competition", (q) => q.eq("competition", undefined)).first()) !== null) unnamed.push(table);
    }
    return {
      clubs: clubs.map(({ clubId, droppedAt }) => ({ clubId, current: droppedAt === undefined })),
      players: players.map(({ playerId, clubId, droppedAt }) => ({ playerId, clubId, current: droppedAt === undefined })),
      matches: fixtures.map(({ fixtureId, kickoff, gameweek, homeClubId, awayClubId }) => ({
        fixtureId,
        season: kickoff === null ? newest : seasonStartYear(kickoff),
        round: gameweek,
        clubs: [homeClubId, awayClubId],
        played: kickoff !== null && kickoff <= now - LIVE_WINDOW_MS && !called.has(fixtureId),
        whole: stateOf.has(fixtureId) && stateOf.get(fixtureId) !== "provisional",
      })),
      strayStatuses: statuses.map(({ fixtureId }) => fixtureId).filter((code) => !codes.has(code)),
      unnamed,
    };
  },
});

/** A page of a season's match records, of those who started or those who didn't. */
export const records = internalQuery({
  args: { competition: v.number(), season: v.number(), started: v.boolean(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { competition, season, started, paginationOpts }) => {
    const { page, isDone, continueCursor } = await ctx.db
      .query("playerMatchStats")
      .withIndex("by_competition_and_started_and_season", (q) => q.eq("competition", competition).eq("started", started).eq("season", season))
      .paginate(paginationOpts);
    return { rows: page.map(({ fixtureId, playerId, played }) => ({ fixtureId, playerId, played: played === true })), isDone, continueCursor };
  },
});

/** A page of players' positions: whether he has one, and the starts held of him. */
export const positions = internalQuery({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const how = await howPositionsCount(ctx, EVERY_LEAGUE);
    const { page, isDone, continueCursor } = await ctx.db.query("playerPositions").paginate(paginationOpts);
    return { rows: page.map((row) => ({ playerId: row.playerId, placed: positionsFrom(row, how).positions.length > 0, starts: row.starts.length })), isDone, continueCursor };
  },
});

/** The men with totals and with points in a season. */
export const seasonRows = internalQuery({
  args: { competition: v.number(), season: v.number() },
  returns: v.object({ totals: v.array(v.number()), points: v.array(v.number()) }),
  handler: async (ctx, { competition, season }) => {
    const menIn = async (table: "playerSeasonStats" | "playerSeasonPoints") => {
      const inSeason = ctx.db.query(table).withIndex("by_competition_and_season_and_playerId", (q) => q.eq("competition", competition).eq("season", season));
      const rows = await takeAllOrThrow(inSeason, SEASON_PLAYERS_MOST, `More than ${SEASON_PLAYERS_MOST} players have ${table} rows for ${seasonName(season)}`);
      return rows.map(({ playerId }) => playerId);
    };
    return { totals: await menIn("playerSeasonStats"), points: await menIn("playerSeasonPoints") };
  },
});

/** Of these ids, those no row is held for, whichever competition it would be in. */
export const unheld = internalQuery({
  args: { clubs: v.array(v.number()), players: v.array(v.number()) },
  returns: v.object({ clubs: v.array(v.number()), players: v.array(v.number()) }),
  handler: async (ctx, { clubs, players }) => {
    const without = async (codes: number[], held: (code: number) => Promise<unknown>) => {
      const missing: number[] = [];
      for (const code of codes) if ((await held(code)) === null) missing.push(code);
      return missing;
    };
    return { clubs: await without(clubs, (code) => findClubById(ctx, code)), players: await without(players, (code) => playerById(ctx, code)) };
  },
});

/** What went wrong in the newest run of each read of the competition; one that never ran is named. */
export const failedReads = internalQuery({
  args: { competition: v.number() },
  returns: v.array(v.string()),
  handler: async (ctx, { competition }) => {
    const wrong: string[] = [];
    const sync = await ctx.db.query("sportmonksSyncs").withIndex("by_competition", (q) => q.eq("competition", competition)).order("desc").first();
    if (sync === null) wrong.push("clubs, players and matches have never been read");
    else if (!sync.outcome.ok) wrong.push(`the last read of clubs, players and matches failed: ${sync.outcome.error}`);
    else if (sync.outcome.scores.problems.length > 0) wrong.push(`the last read couldn't take the scores of matches ${named(sync.outcome.scores.problems.map(({ fixtureId }) => fixtureId))}`);
    const placed = await ctx.db.query("sportmonksPositionsSyncs").withIndex("by_competition", (q) => q.eq("competition", competition)).order("desc").first();
    if (placed === null) wrong.push("positions have never been read");
    else if (!placed.outcome.ok) wrong.push(`the last read of positions failed: ${placed.outcome.error}`);
    else {
      const { matchesLeft, matchesRefused = [], unknownFormations, unknownLabels } = placed.outcome;
      if (matchesLeft > 0) wrong.push(`positions: ${matchesLeft} matches still to read`);
      if (matchesRefused.length > 0) wrong.push(`positions: line-ups that can't be read: ${named(matchesRefused)}`);
      if (unknownFormations.length > 0) wrong.push(`positions: formations the site doesn't know: ${named(unknownFormations)}`);
      if (unknownLabels.length > 0) wrong.push(`positions: labels the site doesn't know: ${named(unknownLabels)}`);
    }
    return wrong;
  },
});

const seasonCounts = v.object({
  season: v.string(),
  clubs: v.number(),
  rounds: v.number(),
  matches: v.number(),
  played: v.number(),
  withStats: v.number(),
  locked: v.number(),
  /** Men in its line-ups, and those with season totals and season points. */
  players: v.number(),
  totals: v.number(),
  points: v.number(),
});

const report = v.object({
  ok: v.boolean(),
  problems: v.array(v.string()),
  /** Newest first. */
  seasons: v.array(seasonCounts),
  now: v.object({ clubs: v.number(), players: v.number(), withPosition: v.number(), withoutPosition: v.number() }),
});
type Report = Infer<typeof report>;

/** What is held of `competition`, counted, and every problem found. */
export const run = internalAction({
  args: { competition: v.number() },
  returns: report,
  handler: async (ctx, { competition }): Promise<Report> => {
    const { football, positions, failedReads } = internal.football.feed.sportmonksReloadCheck;
    const now = Date.now();
    const held = await ctx.runQuery(football, { competition, now });
    if (held.matches.length === 0) throw new Error(`Competition ${competition} holds no matches, so there is nothing to check`);
    const problems = await ctx.runQuery(failedReads, { competition });
    for (const table of held.unnamed) problems.push(`${table} holds a row that names no competition`);
    if (held.strayStatuses.length > 0) problems.push(`stats are held for matches that aren't: ${named(held.strayStatuses)}`);

    const bySeason = [...groupedBy(held.matches, ({ season }) => season)].sort(([one], [other]) => other - one);
    const newest = bySeason[0][0];
    const current = { clubs: held.clubs.filter((club) => club.current), players: held.players.filter((player) => player.current) };
    const menNamed = new Set<number>();
    const seasons: Report["seasons"] = [];
    for (const [season, matches] of bySeason) {
      const checked = await checkSeason(ctx, { competition, season, matches, isNewest: season === newest, now });
      seasons.push(checked.counts);
      for (const man of checked.men) menNamed.add(man);
      problems.push(...checked.problems.map((problem) => `${seasonName(season)}: ${problem}`));
    }

    const placedOf = new Map<number, { placed: boolean; starts: number }>();
    await everyPage(POSITIONS_PAGE, (paginationOpts) => ctx.runQuery(positions, { paginationOpts }), ({ playerId, ...row }) => placedOf.set(playerId, row));
    const withoutPosition = current.players.filter(({ playerId }) => !placedOf.get(playerId)?.placed);
    const startedUnplaced = withoutPosition.filter(({ playerId }) => (placedOf.get(playerId)?.starts ?? 0) > 0);
    if (startedUnplaced.length > 0) problems.push(`players who have started a match and have no position: ${named(startedUnplaced.map(({ playerId }) => playerId))}`);

    const inSeason = new Set(bySeason[0][1].flatMap(({ clubs }) => clubs));
    const idle = current.clubs.filter(({ clubId }) => !inSeason.has(clubId));
    if (idle.length > 0) problems.push(`clubs held as this season's with no match in it: ${named(idle.map(({ clubId }) => clubId))}`);

    const missing = await missingRows(ctx, held, new Set([...menNamed, ...placedOf.keys()]));
    if (missing.clubs.length > 0) problems.push(`clubs named by a match or a player, and not held: ${named(missing.clubs)}`);
    if (missing.players.length > 0) problems.push(`players named by a match or a position, and not held: ${named(missing.players)}`);
    return {
      ok: problems.length === 0,
      problems,
      seasons,
      now: { clubs: current.clubs.length, players: current.players.length, withPosition: current.players.length - withoutPosition.length, withoutPosition: withoutPosition.length },
    };
  },
});

/** One season's counts, the men its matches name, and what is wrong with it. */
async function checkSeason(
  ctx: ActionCtx,
  { competition, season, matches, isNewest, now }: { competition: number; season: number; matches: HeldMatch[]; isNewest: boolean; now: number },
): Promise<{ counts: Report["seasons"][number]; men: Set<number>; problems: string[] }> {
  const { records, seasonRows } = internal.football.feed.sportmonksReloadCheck;
  const men = new Set<number>();
  const whoPlayed = new Set<number>();
  const starters = new Map<number, number>();
  const strays = new Set<number>();
  const codes = new Set(matches.map(({ fixtureId }) => fixtureId));
  for (const started of [true, false]) {
    await everyPage(
      RECORDS_PAGE,
      (paginationOpts) => ctx.runQuery(records, { competition, season, started, paginationOpts }),
      ({ fixtureId, playerId, played }) => {
        men.add(playerId);
        if (played) whoPlayed.add(playerId);
        if (started) starters.set(fixtureId, (starters.get(fixtureId) ?? 0) + 1);
        if (!codes.has(fixtureId)) strays.add(fixtureId);
      },
    );
  }

  const played = matches.filter((match) => match.played);
  // What a load still has to do: this season's matches inside their correction window aren't due yet.
  const toLoad = await ctx.runQuery(internal.football.feed.sportmonksReload.toLoad, { competition, now, ...(!isNewest && { season }) });
  const unlocked = new Set(toLoad);
  const withStats = played.filter((match) => match.whole);
  const { totals, points } = await ctx.runQuery(seasonRows, { competition, season });
  const clubs = new Set(matches.flatMap((match) => match.clubs));
  const rounds = new Set(matches.flatMap(({ round }) => round ?? []));

  const problems: string[] = [];
  const complain = (ids: Iterable<number>, what: string) => {
    const list = [...ids];
    if (list.length > 0) problems.push(`${what}: ${named(list)}`);
  };
  // Only the Premier League's shape is known: Scotland's splits after 33 rounds.
  if (inPremierLeague({ competition })) {
    const due = { matches: clubs.size * (clubs.size - 1), rounds: MEETINGS * (clubs.size - 1) };
    if (matches.length !== due.matches) problems.push(`${matches.length} matches for ${clubs.size} clubs, not ${due.matches}`);
    if (rounds.size !== due.rounds) problems.push(`${rounds.size} rounds for ${clubs.size} clubs, not ${due.rounds}`);
    complain(missingFrom(whoPlayed, totals), "players who played and have no season totals");
    complain(missingFrom(totals, points), "players with season totals and no season points");
  }
  complain(played.filter((match) => !match.whole).map(({ fixtureId }) => fixtureId), "matches played without full stats");
  complain(withStats.filter(({ fixtureId }) => unlocked.has(fixtureId)).map(({ fixtureId }) => fixtureId), "matches with full stats and not locked");
  complain(withStats.filter(({ fixtureId }) => starters.get(fixtureId) !== SIDES * STARTER_COUNT).map(({ fixtureId }) => fixtureId), `matches without ${SIDES * STARTER_COUNT} starters`);
  complain(strays, "players' stats held for matches that aren't in it");
  return {
    counts: {
      season: seasonName(season),
      clubs: clubs.size,
      rounds: rounds.size,
      matches: matches.length,
      played: played.length,
      withStats: withStats.length,
      locked: withStats.filter(({ fixtureId }) => !unlocked.has(fixtureId)).length,
      players: men.size,
      totals: totals.length,
      points: points.length,
    },
    men,
    problems,
  };
}

/** The clubs and players named by what is held, with no row of their own: one in another
 *  competition now still has his. */
async function missingRows(
  ctx: ActionCtx,
  held: { clubs: { clubId: number }[]; players: { playerId: number; clubId: number }[]; matches: HeldMatch[] },
  menNamed: ReadonlySet<number>,
): Promise<{ clubs: number[]; players: number[] }> {
  const clubsNamed = new Set([...held.matches.flatMap(({ clubs }) => clubs), ...held.players.map(({ clubId }) => clubId)]);
  const clubs = missingFrom(clubsNamed, held.clubs.map(({ clubId }) => clubId));
  const players = missingFrom(menNamed, held.players.map(({ playerId }) => playerId));
  // Past the most one read looks up, the rest wait for the first ones to be put right.
  return await ctx.runQuery(internal.football.feed.sportmonksReloadCheck.unheld, { clubs: clubs.slice(0, LOOKED_UP_MOST), players: players.slice(0, LOOKED_UP_MOST) });
}

/** Those of `wanted` not in `held`. */
function missingFrom(wanted: Iterable<number>, held: Iterable<number>): number[] {
  const known = new Set(held);
  return [...wanted].filter((code) => !known.has(code));
}

/** A list as a problem names it: its first `NAMED_MOST`, and how many more there are. */
function named(list: readonly (number | string)[]): string {
  const more = list.length - NAMED_MOST;
  return `${list.slice(0, NAMED_MOST).join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
}

/** Each row of every page `read` gives, `numItems` at a time. */
async function everyPage<Row>(
  numItems: number,
  read: (paginationOpts: { numItems: number; cursor: string | null }) => Promise<{ rows: Row[]; isDone: boolean; continueCursor: string }>,
  each: (row: Row) => void,
): Promise<void> {
  for (let cursor: string | null = null, done = false; !done; ) {
    const page: { rows: Row[]; isDone: boolean; continueCursor: string } = await read({ numItems, cursor });
    page.rows.forEach(each);
    cursor = page.continueCursor;
    done = page.isDone;
  }
}
