import { describe, expect, test } from "vitest";
import { castRecording, recordingFor } from "../../../convex/e2e/recording";
import { GOALS, OWN_GOALS } from "../../../convex/stats/matchRecords";
import { DAY_MS, JUNE } from "../../../convex/shared/time";
import { ARSENAL, CHELSEA, COVENTRY } from "../../support/convex/footballRows.harness";
import { WORLD_CLUBS, seasonBefore, matchesOf, RECORDED_SEASON, twoSeasons } from "../../support/convex/testGameweeks.harness";

// What a gameweek is played from (spec/20 S20.46): last season's of the same number.

const FULHAM = { code: 54, name: "Fulham", shortName: "FUL" };
const [SCORER, CENTRE_BACK, KEEPER] = [1, 2, 3];
const THEN = 90;
const did = (playerCode: number, stats: Record<string, number>, parts: { fixtureCode?: number; played?: boolean; arrived?: boolean } = {}) => ({
  playerCode, fixtureCode: THEN, started: parts.played ?? true, played: true as boolean, arrived: true, stats, ...parts,
});
const FIRST = { code: 11, homeClubCode: ARSENAL.code, awayClubCode: CHELSEA.code, kickoff: DAY_MS };
const SECOND = { code: 12, homeClubCode: COVENTRY.code, awayClubCode: ARSENAL.code, kickoff: 2 * DAY_MS };
const clubNow = new Map([[SCORER, ARSENAL.code], [CENTRE_BACK, CHELSEA.code], [KEEPER, CHELSEA.code]]);
const codesIn = (cast: ReturnType<typeof castRecording>) => cast.map(({ fixtureCode, records }) => [fixtureCode, records.map(({ playerCode }) => playerCode)]);

describe("S20.46: casting last season's gameweek", () => {
  test("gives each player what he did, in his club's match now, whoever he played for then", () => {
    const [match] = castRecording([[{ ...did(SCORER, { [GOALS]: 2, minutes: 71 }), clubCode: FULHAM.code }]], clubNow, [FIRST]);
    expect(match.records).toEqual([
      { playerCode: SCORER, fixtureCode: FIRST.code, clubCode: ARSENAL.code, started: true, played: true, arrived: true, stats: { [GOALS]: 2, minutes: 71 } },
    ]);
  });

  test("adds the score up from its players' goals, an own goal to the other side", () => {
    const [match] = castRecording([[did(SCORER, { [GOALS]: 2 }), did(CENTRE_BACK, { [OWN_GOALS]: 1 }), did(KEEPER, { [GOALS]: 1 })]], clubNow, [FIRST]);
    expect([match.homeGoals, match.awayGoals]).toEqual([3, 1]);
  });

  test("plays a man once where his club plays twice, in its first match", () => {
    expect(codesIn(castRecording([[did(SCORER, { [GOALS]: 1 })]], clubNow, [SECOND, FIRST]))).toEqual([[FIRST.code, [SCORER]], [SECOND.code, []]]);
  });

  test("counts a man in two recorded matches once, in the first he played in", () => {
    const unused = did(SCORER, {}, { played: false });
    const later = did(SCORER, { [GOALS]: 1 }, { fixtureCode: 91 });
    const last = did(SCORER, { [GOALS]: 3 }, { fixtureCode: 92 });
    const [match] = castRecording([[unused], [later], [last]], clubNow, [FIRST]);
    expect(match.records.map(({ stats }) => stats)).toEqual([{ [GOALS]: 1 }]);
  });

  test("leaves out a man who has left, one whose club has no match, and one whose stats never came", () => {
    const left = did(99, { [GOALS]: 1 });
    const noMatch = did(SCORER, { [GOALS]: 1 });
    const neverCame = did(CENTRE_BACK, {}, { arrived: false });
    expect(codesIn(castRecording([[left, noMatch, neverCame]], clubNow, [{ ...FIRST, homeClubCode: COVENTRY.code }]))).toEqual([[FIRST.code, []]]);
  });
});

test("S20.46: last season's matches are its recording though the feed dropped them all in June, for next season's", async () => {
  const t = await twoSeasons();
  const droppedAt = Date.UTC(RECORDED_SEASON + 1, JUNE, 20);
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("fixtures").collect()) if (row.droppedAt !== undefined) await ctx.db.patch("fixtures", row._id, { droppedAt });
  });
  const { matches } = await t.run((ctx) => recordingFor(ctx, 1));
  for (const { records } of matches) expect(records.length).toBeGreaterThan(0);
});

test("S20.46: a match taken back or abandoned last season is no part of the recording", async () => {
  const t = await twoSeasons();
  const [takenBack, abandoned, played] = matchesOf(1, seasonBefore);
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("fixtures").collect()) if (row.code === takenBack.code) await ctx.db.patch("fixtures", row._id, { droppedAt: takenBack.kickoff });
    await ctx.db.insert("abandonedMatches", { fixtureCode: abandoned.code, at: abandoned.kickoff, teamSheet: [] });
    // Neither was ever whole, and neither stops the gameweek being played.
    for (const row of await ctx.db.query("matchStatsStatus").collect()) if (row.fixtureCode === takenBack.code) await ctx.db.delete("matchStatsStatus", row._id);
  });
  const { recordedSeason, matches } = await t.run((ctx) => recordingFor(ctx, 1));
  expect(recordedSeason).toBe(RECORDED_SEASON);
  expect(new Set(matches.flatMap(({ records }) => records.map(({ clubCode }) => clubCode)))).toEqual(new Set([played.homeClubCode, played.awayClubCode]));
  expect(matches).toHaveLength(WORLD_CLUBS.length / 2);
});
