import type { Infer } from "convex/values";
import { beforeEach, expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { mapSportmonks } from "../../../convex/football/feed/sportmonks";
import { DEFAULT_DEADLINE_RULE, leagueDeadline } from "../../../convex/gameweeks/deadline";
import { firstKickoffs } from "../../../convex/gameweeks/gameweekStarts";
import { inKickoffOrder, windowGameweek, windowOpenings } from "../../../convex/gameweeks/roundStarts";
import type { fixtureRecord } from "../../../convex/schema";
import { DAY_MS, HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { freshConvex, type TestConvex } from "../../support/convex/test.harness";
import { recordedKickoffs } from "../../support/recorded/season.payloads";

// A gameweek is a date window (spec/05 S05.22, spec/07 S07.9; #1416): gameweek N runs from the
// Friday, or for a midweek round the Tuesday, of the feed's round N as first scheduled to round
// N+1's (S05.72, S07.15; #3612), and each match counts in the window it kicks off in, so a
// rearranged match makes a double or a blank week.

type Fixture = Infer<typeof fixtureRecord>;

const ROUND_12 = Date.parse("2026-11-21T15:00:00Z");
const ROUND_13 = ROUND_12 + WEEK_MS;
const ROUND_14 = ROUND_13 + WEEK_MS;
/** The Tuesday evening after round 14 starts. */
const MIDWEEK_AFTER_14 = ROUND_14 + 3 * DAY_MS + 4 * HOUR_MS;

/** Two matches a round, clubs 1 and 2 meeting in each round, 3 and 4 too, home and away turned. */
const SENT: Fixture[] = [ROUND_12, ROUND_13, ROUND_14].flatMap((kickoff, index) => {
  const round = 12 + index;
  const turned = index % 2 === 1;
  return [
    { fixtureId: round * 10 + 1, gameweek: round, homeClubId: turned ? 2 : 1, awayClubId: turned ? 1 : 2, kickoff },
    { fixtureId: round * 10 + 2, gameweek: round, homeClubId: turned ? 4 : 3, awayClubId: turned ? 3 : 4, kickoff: kickoff + 2 * HOUR_MS },
  ];
});
/** Round 12's clubs 1 v 2. */
const REARRANGED = 121;

let t: TestConvex;
beforeEach(() => {
  t = freshConvex();
});

const sync = (rows: Fixture[]) => t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows });
/** Each held match's gameweek, by its code. */
const heldGameweeks = async () => new Map((await t.run((ctx) => ctx.db.query("fixtures").collect())).map((row) => [row.fixtureId, row.gameweek]));
/** The gameweeks a club plays in, a double named twice. */
const gameweeksOf = async (club: number) =>
  (await t.run((ctx) => ctx.db.query("fixtures").collect()))
    .filter((row) => row.homeClubId === club || row.awayClubId === club)
    .map((row) => row.gameweek);
const rearranged = (change: Partial<Fixture>) => SENT.map((row) => (row.fixtureId === REARRANGED ? { ...row, ...change } : row));

test("each match is held in the gameweek its round makes, while nothing has moved", async () => {
  await sync(SENT);

  expect(await heldGameweeks()).toEqual(new Map(SENT.map((row) => [row.fixtureId, row.gameweek])));
});

test("a round 12 match moved to a midweek after round 14 starts counts in gameweek 14: a double for both clubs, a blank in 12", async () => {
  await sync(SENT);

  await sync(rearranged({ kickoff: MIDWEEK_AFTER_14 }));

  expect((await heldGameweeks()).get(REARRANGED)).toBe(14);
  for (const club of [1, 2]) expect((await gameweeksOf(club)).toSorted()).toEqual([13, 14, 14]);
  expect((await gameweeksOf(3)).toSorted()).toEqual([12, 13, 14]);
});

test("the feed's round isn't followed: a match it renumbers stays in the window it kicks off in", async () => {
  await sync(SENT);

  await sync(rearranged({ gameweek: 14 }));

  expect((await heldGameweeks()).get(REARRANGED)).toBe(12);
});

test("a match moved with no new date is in no gameweek until it gets one", async () => {
  await sync(SENT);

  await sync(rearranged({ gameweek: null, kickoff: null }));
  expect((await heldGameweeks()).get(REARRANGED)).toBeNull();

  await sync(rearranged({ gameweek: null }));
  expect((await heldGameweeks()).get(REARRANGED)).toBeNull();

  await sync(rearranged({ kickoff: MIDWEEK_AFTER_14 }));
  expect((await heldGameweeks()).get(REARRANGED)).toBe(14);
});

test("a round's start is its first kickoff as first seen: later moves never change it", async () => {
  await sync(SENT);
  const starts = () => t.run(async (ctx) => (await ctx.db.query("roundStarts").collect()).map(({ round, firstKickoff }) => [round, firstKickoff]));
  const first = await starts();
  expect(first).toEqual([
    [12, ROUND_12],
    [13, ROUND_13],
    [14, ROUND_14],
  ]);

  await sync(SENT.map((row) => ({ ...row, kickoff: row.kickoff! + HOUR_MS })));

  expect(await starts()).toEqual(first);
});

test("a kickoff before the season's first round starts is in no gameweek; one after the last start is in the last", () => {
  const starts = new Map([
    [1, ROUND_12],
    [2, ROUND_13],
  ]);

  expect(windowGameweek(ROUND_12 - 1, starts)).toBeNull();
  expect(windowGameweek(ROUND_12, starts)).toBe(1);
  expect(windowGameweek(ROUND_13 - 1, starts)).toBe(1);
  expect(windowGameweek(ROUND_13 + 10 * WEEK_MS, starts)).toBe(2);
  expect(windowGameweek(null, starts)).toBeNull();
});

test("the sync hands its matches over earliest first, those with no kickoff time last", () => {
  const unordered: Fixture[] = [{ ...SENT[3], kickoff: null }, SENT[2], SENT[0]];

  expect(inKickoffOrder(unordered).map(({ fixtureId }) => fixtureId)).toEqual([SENT[0].fixtureId, SENT[2].fixtureId, SENT[3].fixtureId]);
});

/** Round 13 starts Saturday 28 November at 3pm: the night before, and the days before that. */
const FRIDAY_BEFORE_13 = ROUND_13 - DAY_MS + 5 * HOUR_MS;
const OF_ROUND_13 = 131;
const movedTo = (code: number, kickoff: number) => SENT.map((row) => (row.fixtureId === code ? { ...row, kickoff } : row));
const heldDeadline = async (gameweek: number) =>
  leagueDeadline(gameweek, await t.run((ctx) => ctx.db.query("fixtures").collect()), DEFAULT_DEADLINE_RULE, null);

test("S05.72 S07.15 a Saturday match moved to Friday for TV stays in its gameweek, and the deadline moves earlier with it", async () => {
  await sync(SENT);
  expect(await heldDeadline(13)).toBe(ROUND_13 - 15 * MINUTE_MS);

  await sync(movedTo(OF_ROUND_13, FRIDAY_BEFORE_13));

  expect((await heldGameweeks()).get(OF_ROUND_13)).toBe(13);
  expect(await heldDeadline(13)).toBe(FRIDAY_BEFORE_13 - 15 * MINUTE_MS);
});

test("S05.72 a match moved to earlier on its gameweek's first day stays in it", async () => {
  await sync(SENT);

  await sync(movedTo(OF_ROUND_13, ROUND_13 - 2.5 * HOUR_MS));

  expect((await heldGameweeks()).get(OF_ROUND_13)).toBe(13);
});

test.each([
  ["Thursday", 1],
  ["Tuesday", 3],
])("S05.72 a Saturday match moved to the %s before goes into the previous gameweek, and its own deadline stays", async (_day, daysBefore) => {
  await sync(SENT);

  await sync(movedTo(OF_ROUND_13, FRIDAY_BEFORE_13 - daysBefore * DAY_MS));

  expect((await heldGameweeks()).get(OF_ROUND_13)).toBe(12);
  expect(await heldDeadline(13)).toBe(ROUND_13 + 2 * HOUR_MS - 15 * MINUTE_MS);
});

/** What each round of `rounds` (its first kickoff, by its number) opens at. */
const opens = (rounds: Record<number, string>) =>
  Object.fromEntries(
    [...windowOpenings(new Map(Object.entries(rounds).map(([round, at]) => [Number(round), Date.parse(at)])))].map(([round, at]) => [round, new Date(at).toISOString()]),
  );

test("S05.72 a weekend gameweek opens on its Friday and a midweek one on its Tuesday, at midnight in the UK whatever the clocks", () => {
  // 22 August is on summer time, so its Friday starts at 11pm UTC on the Thursday.
  expect(opens({ 1: "2026-08-22T14:00:00Z", 13: "2026-12-02T19:30:00Z", 14: "2026-12-05T12:30:00Z", 37: "2027-05-23T14:00:00Z" })).toEqual({
    1: "2026-08-20T23:00:00.000Z",
    13: "2026-12-01T00:00:00.000Z",
    14: "2026-12-04T00:00:00.000Z",
    37: "2027-05-20T23:00:00.000Z",
  });
  // S05.73: a Monday belongs to the weekend before it, a Thursday to its midweek.
  expect(opens({ 2: "2026-08-31T14:00:00Z", 18: "2026-12-31T20:00:00Z" })).toEqual({ 2: "2026-08-27T23:00:00.000Z", 18: "2026-12-29T00:00:00.000Z" });
});

test("a round packed close behind another opens at its own first kickoff, so it takes none of the other's matches", () => {
  // S05.73. Christmas 2024: round 18 played Thursday 26 and Friday 27 December, round 19 from Sunday 29.
  const christmas2024 = { 18: "2024-12-26T12:30:00Z", 19: "2024-12-29T14:30:00Z" };
  expect(opens(christmas2024)[19]).toBe("2024-12-29T14:30:00.000Z");
  // Christmas 2020: round 15 from Saturday 26 December, round 16 from Monday 28.
  expect(opens({ 15: "2020-12-26T12:30:00Z", 16: "2020-12-28T15:00:00Z" })[16]).toBe("2020-12-28T15:00:00.000Z");
});

test("S05.72 through the recorded 2026/27 season every match keeps its round's gameweek, and so does one TV moves to the Friday", () => {
  const { fixtures } = mapSportmonks(recordedKickoffs());
  const openings = windowOpenings(firstKickoffs(fixtures));
  const placed = (at: number | null) => windowGameweek(at, openings);

  expect(fixtures).toHaveLength(380);
  expect(fixtures.filter(({ gameweek, kickoff }) => placed(kickoff) !== gameweek)).toEqual([]);

  const saturdayStarts = [...firstKickoffs(fixtures)].filter(([, first]) => new Date(first).getUTCDay() === 6);
  expect(saturdayStarts.length).toBeGreaterThan(10);
  for (const [gameweek, first] of saturdayStarts) expect([gameweek, placed(first - 18 * HOUR_MS)]).toEqual([gameweek, gameweek]);
});
