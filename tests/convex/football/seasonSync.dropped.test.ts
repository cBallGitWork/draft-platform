import { beforeEach, expect, test, vi } from "vitest";
import {
  crowdedSeason,
  held,
  heldCounts,
  losesItsHomeClub,
  LEAGUE_READ,
  NOTHING_CHANGED,
  SCHEDULE_READ,
  syncRun,
  syncWith,
  TEAMS_READ,
} from "../../support/convex/seasonSync.harness";
import { matchesOf, PLAYER_ID, RECORDED_COUNT, recordedOpening, seasonRounds } from "../../support/recorded/season.payloads";
import { freshConvex, refusedError, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";
import { BATCH_SIZE } from "../../../convex/shared/syncRuns";

// #64: a club, player, fixture or round Sportmonks stops sending is kept and marked, never deleted.

const FIRST_SYNC = Date.parse("2026-10-19T06:00:00Z");
const SECOND_SYNC = Date.parse("2026-10-19T12:00:00Z");
const THIRD_SYNC = Date.parse("2026-10-19T18:00:00Z");
const FOURTH_SYNC = Date.parse("2026-10-20T00:00:00Z");
const ONE_MARKED = { ...NOTHING_CHANGED, marked: 1 };
const ONE_UNMARKED = { ...NOTHING_CHANGED, unmarked: 1 };
const NO_ROW_MARKED = { clubs: [], players: [], fixtures: [], rounds: [] };
const FOOTBALL_TABLES = ["clubs", "players", "fixtures", "rounds"] as const;
/** The field each of them is keyed on. */
const KEY_OF = { clubs: "clubId", players: "playerId", fixtures: "fixtureId", rounds: "number" } as const;
/** The first key of the rows a test holds that the recording never sends. */
const UNSENT_KEY_FROM = 900_000;

/** The recording less one of each: Raya, a club no kept player or match names, and the last round with
 *  its match. Returns the payloads and each dropped row's key. */
function withOneOfEachDropped() {
  const payloads = recordedOpening();
  const playing = new Set(matchesOf(payloads).flatMap((match) => match.participants!.map(({ id }) => id)));
  const club = payloads.teams.find((team) => !playing.has(team.id) && team.players!.length === 0)!;
  payloads.teams = payloads.teams.filter((team) => team !== club);
  for (const team of payloads.teams) team.players = team.players!.filter(({ player_id }) => player_id !== PLAYER_ID.raya);
  const round = seasonRounds(payloads).at(-1)!;
  for (const stage of payloads.schedule) stage.rounds = stage.rounds!.filter((each) => each !== round);
  return { payloads, dropped: { club: club.id, player: PLAYER_ID.raya, fixture: round.fixtures![0].id, gameweek: Number(round.name) } };
}

/** Each held row's key with its mark, only for the rows that are marked. */
async function marks(t: TestConvex) {
  const rows = await held(t);
  const marked = <Row extends { droppedAt?: number }>(table: Row[], keyOf: (row: Row) => number) =>
    table.filter((row) => "droppedAt" in row).map((row) => [keyOf(row), row.droppedAt]);
  return {
    clubs: marked(rows.clubs, (club) => club.clubId),
    players: marked(rows.players, (player) => player.playerId),
    fixtures: marked(rows.fixtures, (fixture) => fixture.fixtureId),
    rounds: marked(rows.rounds, (gameweek) => gameweek.number),
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(FIRST_SYNC);
});

/** The recording less one of each, read at the second sync and again at the third. */
async function twoReadsWithOneOfEachDropped(t: TestConvex) {
  const { payloads, dropped } = withOneOfEachDropped();
  vi.setSystemTime(SECOND_SYNC);
  const second = await syncRun(t, payloads);
  vi.setSystemTime(THIRD_SYNC);
  const third = await syncRun(t, payloads);
  return { dropped, second, third };
}

test("a club or round missing from a re-sync is kept and marked with its time, a man or match with a kickoff only on the second read in a row without it, each counted on its run row (#4730)", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());

  const { dropped, second, third } = await twoReadsWithOneOfEachDropped(t);

  expect(second.ranAt).toBe(SECOND_SYNC);
  expect(second.outcome).toMatchObject({ ok: true, clubs: ONE_MARKED, players: NOTHING_CHANGED, fixtures: NOTHING_CHANGED, rounds: ONE_MARKED });
  expect(third.outcome).toMatchObject({ ok: true, clubs: NOTHING_CHANGED, players: ONE_MARKED, fixtures: ONE_MARKED, rounds: NOTHING_CHANGED });
  expect(await marks(t)).toEqual({
    clubs: [[dropped.club, SECOND_SYNC]],
    players: [[dropped.player, THIRD_SYNC]],
    fixtures: [[dropped.fixture, THIRD_SYNC]],
    rounds: [[dropped.gameweek, SECOND_SYNC]],
  });
  expect(await heldCounts(t)).toEqual(RECORDED_COUNT);
});

test("a marked row sent again is unmarked, updated if it changed, and counted on its run row", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const { dropped } = await twoReadsWithOneOfEachDropped(t);

  // Raya comes back under a new display name.
  const sentAgain = recordedOpening();
  for (const man of sentAgain.teams.flatMap((team) => team.players!)) if (man.player_id === dropped.player) man.player!.display_name = "David Raya";
  vi.setSystemTime(FOURTH_SYNC);
  const outcome = await syncWith(t, sentAgain);

  expect(outcome).toMatchObject({
    ok: true,
    clubs: ONE_UNMARKED,
    players: { ...ONE_UNMARKED, updated: 1 },
    fixtures: ONE_UNMARKED,
    rounds: ONE_UNMARKED,
  });
  expect(await marks(t)).toEqual(NO_ROW_MARKED);
  const rows = await held(t);
  expect(rows.players.find((player) => player.playerId === dropped.player)?.name).toBe("David Raya");
  expect(rows.players.filter((player) => "unsentAt" in player)).toEqual([]);
  expect(rows.fixtures.filter((fixture) => "unsentAt" in fixture)).toEqual([]);
});

test("a re-run while a row is still missing changes nothing, and its mark keeps the first time", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  await twoReadsWithOneOfEachDropped(t);
  const before = await held(t);

  vi.setSystemTime(FOURTH_SYNC);
  const outcome = await syncWith(t, withOneOfEachDropped().payloads);

  expect(outcome).toMatchObject({
    ok: true,
    clubs: NOTHING_CHANGED,
    players: NOTHING_CHANGED,
    fixtures: NOTHING_CHANGED,
    rounds: NOTHING_CHANGED,
  });
  expect(await held(t)).toEqual(before);
});

test.each([
  ["the league", LEAGUE_READ],
  ["the squads", TEAMS_READ],
  ["the schedule", SCHEDULE_READ],
])("a failed fetch of %s marks nothing", async (_feed, refused) => {
  silenceConsoleError();
  const t = freshConvex();
  await syncWith(t, recordedOpening());

  vi.setSystemTime(SECOND_SYNC);
  const outcome = await syncWith(t, withOneOfEachDropped().payloads, refused);

  expect(outcome).toEqual({ ok: false, error: refusedError(refused) });
  expect(await marks(t)).toEqual(NO_ROW_MARKED);
});

test("a payload refused as changed marks nothing", async () => {
  silenceConsoleError();
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const { payloads } = withOneOfEachDropped();
  const refusal = losesItsHomeClub(payloads);

  vi.setSystemTime(SECOND_SYNC);
  const outcome = await syncWith(t, payloads);

  expect(outcome).toEqual({ ok: false, error: refusal });
  expect(await marks(t)).toEqual(NO_ROW_MARKED);
});

test("a re-sync sending no players is refused, and marks nothing", async () => {
  silenceConsoleError();
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const noPlayers = recordedOpening();
  for (const team of noPlayers.teams) team.players = [];

  vi.setSystemTime(SECOND_SYNC);
  const outcome = await syncWith(t, noPlayers);

  expect(outcome).toEqual({ ok: false, error: "Sportmonks sent no players for Arsenal, Fulham, Man City, where some are held" });
  expect(await marks(t)).toEqual(NO_ROW_MARKED);
});

test("held rows past the first page are checked too, and each missing one is marked once", async () => {
  const t = freshConvex();
  const { payloads: crowded, count } = crowdedSeason();
  await syncWith(t, crowded);

  const kept = 10;
  crowded.teams[0].players = crowded.teams[0].players!.slice(0, kept);
  vi.setSystemTime(SECOND_SYNC);
  expect(await syncWith(t, crowded)).toMatchObject({ ok: true, players: { received: kept, marked: 0 } });
  vi.setSystemTime(THIRD_SYNC);
  const outcome = await syncWith(t, crowded);

  expect(outcome).toMatchObject({ ok: true, players: { received: kept, marked: count - kept } });
  const markedCodes = (await marks(t)).players.map(([code]) => code);
  expect(markedCodes).toEqual(Array.from({ length: count - kept }, (_, index) => kept + index + 1));
});

test("past several pages of every table, only unsent rows not yet marked are marked, and old marks keep their time", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  // Rows the feed never sends, more than two pages of each table, every other one already marked
  // at the first sync, so marked and unmarked rows share each page.
  const unsent = BATCH_SIZE * 2 + 50;
  const expected = await t.run(async (ctx) => {
    const marksBy: Record<(typeof FOOTBALL_TABLES)[number], (number | undefined)[][]> = {
      clubs: [],
      players: [],
      fixtures: [],
      rounds: [],
    };
    for (const table of FOOTBALL_TABLES) {
      const { _id, _creationTime, ...template } = (await ctx.db.query(table).first())!;
      for (let index = 0; index < unsent; index++) {
        const key = UNSENT_KEY_FROM + index;
        const alreadyMarked = index % 2 === 0;
        const keyed = { [KEY_OF[table]]: key };
        // A man or match not yet marked was left out of the read before too, so this one marks it (#4730).
        const missedBefore = table === "players" || table === "fixtures" ? { unsentAt: FIRST_SYNC } : {};
        const mark = alreadyMarked ? { droppedAt: FIRST_SYNC } : missedBefore;
        // The template is the table's own row, so only its key and mark change.
        await ctx.db.insert(table, { ...template, ...keyed, ...mark } as never);
        marksBy[table].push([key, alreadyMarked ? FIRST_SYNC : SECOND_SYNC]);
      }
    }
    return marksBy;
  });

  vi.setSystemTime(SECOND_SYNC);
  const outcome = await syncWith(t, recordedOpening());

  const newlyMarked = { ...NOTHING_CHANGED, marked: unsent / 2 };
  expect(outcome).toMatchObject({
    ok: true,
    clubs: newlyMarked,
    players: newlyMarked,
    fixtures: newlyMarked,
    rounds: newlyMarked,
  });
  expect(await marks(t)).toEqual(expected);
});
