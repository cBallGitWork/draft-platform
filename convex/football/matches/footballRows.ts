import { paginationOptsValidator, type FunctionReference, type WithoutSystemFields } from "convex/server";
import { v, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc } from "../../_generated/dataModel";
import { internalMutation, type ActionCtx, type MutationCtx } from "../../_generated/server";
import { clubRow, fixtureRecord, playerRecord, roundRecord, sportmonksLineupMan, type tableWrites } from "../../schema";
import { inPremierLeague, PREMIER_LEAGUE } from "../../shared/competitions";
import { footballTable, heldByCode, keyOf, unmarkedPage, upserted, upsertEach, waitsForSecondRead, type FootballTable, type Keyed, type Upserted } from "./heldRows";
import { heldFixturesSeason, seasonOfMatches } from "./fixtures";
import { inOneOf, leavingTestGameweeks, testGameweeksHeld } from "../../shared/testGameweeks";
import { isLikelierToMiss } from "../../shared/playerAvailability";
import { BATCH_SIZE, inBatches } from "../../shared/syncRuns";
import { seedColours } from "../clubs/clubKits";
import { heldGameweeksSeason, heldRound } from "../../gameweeks/seasonGameweeks";
import { latestKickedOff } from "../../gameweeks/leagueDeadlines";
import { isCurrent } from "../clubs/players";
import { logFailure } from "../../shared/errors";
import { seasonStartYear } from "../../shared/time";
import { inKickoffOrder, placeInWindows } from "../../gameweeks/roundStarts";
import {
  afterGameweeksSent,
  afterGameweeksSentAgain,
  afterKickoffsChanged,
  afterMatchesDropped,
  afterMatchesSent,
  afterPlayersDropped,
  afterPlayersSent,
  afterSeasonMoved,
  beforeGameweeksDropped,
  beforeMatchesWritten,
} from "./afterFootballSync";

// The one writer of the site's clubs, players, fixtures and rounds (#21, #3467, #3468): what the feed
// sent for a competition upserted in batches, then every row of that competition it did not send
// marked `droppedAt`, never deleted, and only by a sync that read the whole list (#64). Rows are
// matched on their stable key, a player on his `code`, so one sent again is unmarked in his own
// row. Sportmonks' sync (feed/sportmonksSync.ts) sends all four, a competition at a time
// (S20.39); a past season's are added by hand (`addPast`). A sync only ever marks its own
// competition's rows. What follows the Premier League's, in the deadlines, stats, scoring, waivers
// and Scouting, runs from afterFootballSync.ts; another competition's rows are only written, as
// every league plays the Premier League's for now.

// The schema's counts are optional only for runs before #64; every run since writes them all.
export type TableWrites = Required<Infer<typeof tableWrites>>;
/** A table's share of a sync that read none of it. */
export const NO_WRITES: TableWrites = { received: 0, inserted: 0, updated: 0, marked: 0, unmarked: 0 };
const markedPage = v.object({ marked: v.number(), cursor: v.string(), isDone: v.boolean() });
type MarkedPage = Infer<typeof markedPage>;

/** The competition a sync's rows are for, by Sportmonks' league id. */
const competition = v.number();

export const upsertClubs = internalMutation({
  args: { competition, rows: v.array(clubRow) },
  returns: upserted,
  handler: async (ctx, { competition, rows }): Promise<Upserted> => {
    const upserted = await upsertEach(ctx, "clubs", rows.map(withDetailsSent), competition, (row) => heldByCode(ctx, "clubs", row.code));
    // A club with no colours held gets its first from the file (clubKits.ts, #838).
    if (competition === PREMIER_LEAGUE) await seedColours(ctx, rows);
    return upserted;
  },
});

/** A club with its ground, capacity and manager each set, to undefined where the feed sent none,
 *  so a sync that no longer sends one clears the held one rather than keeping it (#1938): the
 *  compare sees the change and the patch removes the field (Convex drops a field patched to
 *  undefined). The read's own undefined never reaches a mutation, as Convex drops it in transit. */
function withDetailsSent(row: Infer<typeof clubRow>): Infer<typeof clubRow> {
  return { stadium: undefined, capacity: undefined, manager: undefined, ...row };
}

export const upsertPlayers = internalMutation({
  args: { competition, rows: v.array(playerRecord) },
  returns: upserted,
  handler: async (ctx, { competition, rows: sent }): Promise<Upserted> => {
    // A photo or club number set to undefined where none came, so one taken back, or left behind at
    // his old club, is cleared, as a club's details are; so is the mark of a man only a line-up had named.
    const heldRows = new Map(await Promise.all(sent.map(async ({ code }) => [code, await heldByCode(ctx, "players", code)] as const)));
    const since = await clubSinceOf(ctx, competition, Date.now());
    const rows = sent.map((row) => ({
      photo: undefined,
      clubNumber: undefined,
      lineupSeason: undefined,
      ...row,
      ...since(heldRows.get(row.code) ?? null, row.clubCode),
    }));
    const newcomers: number[] = [];
    const written: number[] = [];
    const sidelined: number[] = [];
    const upserted = await upsertEach(ctx, "players", rows, competition, async (row) => {
      const held = heldRows.get(row.code) ?? null;
      if (arrivedOf(held)) newcomers.push(row.code);
      if (held === null) written.push(row.code);
      return held;
    }, (held, row) => {
      written.push(held.code);
      if (isLikelierToMiss(held.availability, row.availability)) sidelined.push(held.code);
    });
    // New, or sent again after a gap (#1489); only the rows written move Scouting's (#2010).
    if (competition === PREMIER_LEAGUE) await afterPlayersSent(ctx, newcomers, written, sidelined);
    return upserted;
  },
});

/** A Premier League man's `clubSince` (#4503): `now` where the feed sends a held man at another club,
 *  begun or not, so it is always his club's (#4638), or, once the season has begun, a man who arrived,
 *  who is given `arrivedAt` too, so only an arrival hides his weeks before he came (#4806). */
async function clubSinceOf(ctx: MutationCtx, competition: number, now: number) {
  const begun = competition === PREMIER_LEAGUE && (await latestKickedOff(ctx)) !== null;
  return (held: Doc<"players"> | null, clubCode: number): { clubSince?: number; arrivedAt?: number } => {
    if (competition !== PREMIER_LEAGUE) return {};
    if (begun && arrivedOf(held)) return { clubSince: now, arrivedAt: now };
    return held !== null && held.clubCode !== clubCode ? { clubSince: now } : {};
  };
}

/** A man new to the Premier League's rows, or sent again after a gap (#1489). */
const arrivedOf = (held: Doc<"players"> | null) => held === null || held.droppedAt !== undefined || !inPremierLeague(held);

export const upsertFixtures = internalMutation({
  args: { competition, rows: v.array(fixtureRecord) },
  returns: upserted,
  handler: async (ctx, { competition, rows: sent }): Promise<Upserted> => {
    // Another competition's matches keep their feed's round: the windows are the Premier League's.
    if (competition !== PREMIER_LEAGUE) return await upsertEach(ctx, "fixtures", sent, competition, (row) => heldByCode(ctx, "fixtures", row.code));
    // In the same transaction as the kickoffs it may move (#150).
    await beforeMatchesWritten(ctx);
    const season = await heldFixturesSeason(ctx);
    // Each match is held in the gameweek its kickoff falls in, never the feed's round (#1416).
    // One in a gameweek test mode has finished stays as it is (S20.47).
    // Each keeps the feed's round, the held one while the feed gives none, as for a postponed
    // match waiting for a new date (#4164).
    const rounded = await Promise.all(sent.map(async (row) => ({ ...row, round: row.gameweek ?? (await heldByCode(ctx, "fixtures", row.code))?.round })));
    const rows = await leavingTestGameweeks(ctx, await placeInWindows(ctx, rounded, Date.now()));
    const moved: WithoutSystemFields<Doc<"fixtures">>[] = [];
    let kickoffsChanged = false;
    const touched: (number | null)[] = [];
    const held = async (row: WithoutSystemFields<Doc<"fixtures">>) => {
      const fixture = await heldByCode(ctx, "fixtures", row.code);
      kickoffsChanged ||= fixture === null || fixture.kickoff !== row.kickoff;
      // Where each match new, moved, re-timed or sent again was and now is.
      if (fixture?.kickoff !== row.kickoff || fixture.gameweek !== row.gameweek || fixture.droppedAt !== undefined) touched.push(fixture?.gameweek ?? null, row.gameweek);
      return fixture;
    };
    const upserted = await upsertEach(ctx, "fixtures", rows, competition, held, (fixture, row) => {
      if (fixture.gameweek !== row.gameweek || fixture.droppedAt !== undefined) moved.push(row);
    });
    await afterMatchesSent(ctx, moved, touched);
    if (kickoffsChanged && moved.length === 0) await afterKickoffsChanged(ctx);
    await afterSeasonMoved(ctx, season);
    return upserted;
  },
});

export const upsertRounds = internalMutation({
  args: { competition, rows: v.array(roundRecord) },
  returns: upserted,
  handler: async (ctx, { competition, rows: sent }): Promise<Upserted> => {
    const rows = sent.map((row) => ({ ...row, competition }));
    // Each season's are their own rows, never last season's overwritten (#66).
    const sentAgain: Doc<"rounds">[] = [];
    const upserted = await upsertEach(ctx, "rounds", rows, competition, (row) => heldRound(ctx, row), (held) => {
      if (held.droppedAt !== undefined) sentAgain.push(held);
    });
    if (competition !== PREMIER_LEAGUE) return upserted;
    // A gameweek of this season sent again after a read left it out lets go of the deadline it kept (#4426).
    const heldSeason = await heldGameweeksSeason(ctx);
    await afterGameweeksSentAgain(ctx, sentAgain.filter((held) => held.season === heldSeason).map(({ number }) => number));
    await afterGameweeksSent(ctx);
    return upserted;
  },
});

type LineupMan = Pick<Infer<typeof sportmonksLineupMan>, "playerId" | "teamId" | "name" | "number">;

/** The men a Premier League line-up names whom no squad has sent, an academy man on the bench say, held at
 *  the club they are named for (S20.52), and what follows a new player run for each. One the league has now
 *  is left at his club, kept for the season if the last read left him out; one who had left it, or was in another competition, is back in his own row. One sent
 *  with no name is logged and left out. Each is dated at his club as a squad's man is (`clubSinceOf`, #4806). */
export async function holdLineupMen(ctx: MutationCtx, fixtureCode: number, men: readonly LineupMan[]): Promise<void> {
  const now = Date.now();
  const since = await clubSinceOf(ctx, PREMIER_LEAGUE, now);
  const added: number[] = [];
  for (const { playerId: code, teamId: clubCode, name, number: clubNumber } of men) {
    const held = await heldByCode(ctx, "players", code);
    if (held !== null && isCurrent(held)) {
      // One the last read left out is kept for the season, as one who had gone (#4758).
      if (held.unsentAt !== undefined) await ctx.db.patch("players", held._id, { lineupSeason: seasonStartYear(now), unsentAt: undefined });
      continue;
    }
    const here = { clubCode, clubNumber, competition: PREMIER_LEAGUE, lineupSeason: seasonStartYear(now), availability: "available" as const, availabilityReason: "", sidelineKind: undefined, ...since(held, clubCode) };
    if (held !== null) await ctx.db.patch("players", held._id, { ...here, droppedAt: undefined });
    else if (name) await ctx.db.insert("players", { code, name, fullName: name, ...here });
    else {
      logFailure(`match ${fixtureCode}'s line-ups`, `player ${code} was sent with no name, and isn't held`);
      continue;
    }
    added.push(code);
  }
  if (added.length > 0) await afterPlayersSent(ctx, added, added, []);
}

/** `holdLineupMen`, for the read of a match's team sheets. */
export const holdTeamSheetMen = internalMutation({
  args: { fixtureCode: v.number(), men: v.array(sportmonksLineupMan.pick("playerId", "teamId", "name", "number")) },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, men }) => {
    await holdLineupMen(ctx, fixtureCode, men);
    return null;
  },
});

/** A past season's clubs, men and matches (S20.40), each held as dropped from the start, so it is in
 *  no current list. A row already held, this season's or one written before, is left as it is, and
 *  nothing follows from any: no league's waivers, trades, deadlines or Scouting. */
export const addPast = internalMutation({
  args: { competition, addedAt: v.number(), clubs: v.optional(v.array(clubRow)), players: v.optional(v.array(playerRecord)), fixtures: v.optional(v.array(fixtureRecord)) },
  returns: v.null(),
  handler: async (ctx, { competition, addedAt, clubs = [], players = [], fixtures = [] }) => {
    const past = { competition, droppedAt: addedAt };
    for (const row of clubs) if ((await heldByCode(ctx, "clubs", row.code)) === null) await ctx.db.insert("clubs", { ...row, ...past });
    for (const row of players) if ((await heldByCode(ctx, "players", row.code)) === null) await ctx.db.insert("players", { ...row, ...past });
    for (const row of fixtures) if ((await heldByCode(ctx, "fixtures", row.code)) === null) await ctx.db.insert("fixtures", { ...row, ...past });
    return null;
  },
});

/** One page of the competition's held rows in `table` not yet marked: each not in `sentKeys` is
 *  marked `droppedAt`. A page at a time, because a table's every unmarked row is read. Where
 *  `secondReadDecides` (the sync's), a man or a match with a kickoff waits a read (#4730), a match
 *  only if it is of `sentSeason`, the season of the matches sent (#4757). */
export const markDropped = internalMutation({
  args: {
    table: footballTable,
    competition,
    sentKeys: v.array(v.number()),
    droppedAt: v.number(),
    secondReadDecides: v.optional(v.boolean()),
    sentSeason: v.optional(v.number()),
    paginationOpts: paginationOptsValidator,
  },
  returns: markedPage,
  handler: async (ctx, { table, competition, sentKeys, droppedAt, secondReadDecides = false, sentSeason, paginationOpts }): Promise<MarkedPage> => {
    const isSite = competition === PREMIER_LEAGUE;
    // Dropping a match can move its gameweek's first kickoff: as upsertFixtures (#150).
    const season = isSite && table === "fixtures" ? await heldFixturesSeason(ctx) : null;
    if (isSite && table === "fixtures") await beforeMatchesWritten(ctx);
    const sent = new Set(sentKeys);
    const page = await unmarkedPage(ctx, table, competition, paginationOpts);
    // A man this season's line-ups named, whom no squad sends, stays until it ends (S20.52).
    const inLineups = (held: Doc<FootballTable>) => "lineupSeason" in held && held.lineupSeason === seasonStartYear(droppedAt);
    const notSent = page.page.filter((held) => !sent.has(keyOf(held)) && !inLineups(held));
    const missedOnce = secondReadDecides ? notSent.filter((held) => waitsForSecondRead(table, held, sentSeason)) : [];
    await Promise.all(missedOnce.map((held) => ctx.db.patch(table, held._id, { unsentAt: droppedAt })));
    const unsent = notSent.filter((held) => !missedOnce.includes(held));
    const testPlayed = isSite && table === "fixtures" ? await testGameweeksHeld(ctx) : null;
    // On the fixtures table, its page holds fixtures: one in a gameweek test mode has finished stays (S20.47).
    const dropped = testPlayed === null ? unsent : unsent.filter((held) => !inOneOf(testPlayed, held as Doc<"fixtures">));
    // A gameweek of this season the feed stops sending keeps its last deadline (#202); last
    // season's, left out once the feed sends the new one's, are only marked (#66).
    if (isSite && table === "rounds") {
      const heldSeason = await heldGameweeksSeason(ctx);
      const thisSeason = (dropped as Doc<"rounds">[]).filter((held) => held.season === heldSeason);
      await beforeGameweeksDropped(ctx, thisSeason.map(({ number }) => number));
    }
    await Promise.all(dropped.map((held) => ctx.db.patch(table, held._id, { droppedAt })));
    // On the players table, its page holds players: each leaves Scouting's list with his row (#1559).
    if (isSite && table === "players") await afterPlayersDropped(ctx, (dropped as Doc<"players">[]).map(({ code }) => code));
    if (isSite && table === "fixtures") {
      await afterMatchesDropped(ctx, dropped as Doc<"fixtures">[]); // Its page holds fixtures.
      await afterSeasonMoved(ctx, season);
    }
    return { marked: dropped.length, cursor: page.continueCursor, isDone: page.isDone };
  },
});

/** Every match of the competition the feed sent, written as `syncTable` writes: earliest first, so
 *  each round's first kickoff is in the first batch naming it (#1416). */
export const syncFixtures = (ctx: ActionCtx, rows: Infer<typeof fixtureRecord>[], run: SyncOf) =>
  syncTable(ctx, "fixtures", internal.football.matches.footballRows.upsertFixtures, inKickoffOrder(rows), { ...run, sentSeason: seasonOfMatches(rows) ?? undefined });

/** The competition a sync's rows are for, when it ran, and for matches, the season they are for. */
interface SyncOf {
  competition: number;
  ranAt: number;
  sentSeason?: number;
}

/** Every row the feed sent for the competition, upserted in batches of `BATCH_SIZE`; then every
 *  held row of it the feed did not send is marked as dropped at `ranAt` (`markDropped`, #4730). */
export async function syncTable<Row extends Keyed>(
  ctx: ActionCtx,
  table: FootballTable,
  upsertBatch: FunctionReference<"mutation", "internal", { competition: number; rows: Row[] }, Upserted>,
  rows: Row[],
  { competition, ranAt, sentSeason }: SyncOf,
): Promise<TableWrites> {
  const writes: TableWrites = { ...NO_WRITES, received: rows.length };
  for (const sent of inBatches(rows)) {
    const batch: Upserted = await ctx.runMutation(upsertBatch, { competition, rows: sent });
    writes.inserted += batch.inserted;
    writes.updated += batch.updated;
    writes.unmarked += batch.unmarked;
  }
  const sentKeys = rows.map(keyOf);
  let cursor: string | null = null;
  for (let isDone = false; !isDone; ) {
    const page: MarkedPage = await ctx.runMutation(
      internal.football.matches.footballRows.markDropped,
      { table, competition, sentKeys, droppedAt: ranAt, secondReadDecides: true, sentSeason, paginationOpts: { cursor, numItems: BATCH_SIZE } },
    );
    writes.marked += page.marked;
    ({ cursor, isDone } = page);
  }
  return writes;
}
