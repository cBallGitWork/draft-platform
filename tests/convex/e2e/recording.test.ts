import { describe, expect, test } from "vitest";
import { castRecording, recordingFor } from "../../../convex/e2e/recording";
import { GOALS, OWN_GOALS } from "../../../convex/stats/matchRecords";
import { DAY_MS, JUNE } from "../../../convex/shared/time";
import { ARSENAL, CHELSEA, COVENTRY } from "../../support/convex/footballRows.harness";
import { WORLD_CLUBS, seasonBefore, matchesOf, RECORDED_SEASON, twoSeasons } from "../../support/convex/testGameweeks.harness";

// What a gameweek is played from (spec/20 S20.46): last season's of the same number.

const FULHAM = { clubId: 54, name: "Fulham", shortName: "FUL" };
const [SCORER, CENTRE_BACK, KEEPER] = [1, 2, 3];
const THEN = 90;
const did = (playerId: number, stats: Record<string, number>, parts: { fixtureId?: number; played?: boolean; arrived?: boolean } = {}) => ({
  playerId, fixtureId: THEN, started: parts.played ?? true, played: true as boolean, arrived: true, stats, ...parts,
});
const FIRST = { fixtureId: 11, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff: DAY_MS };
const SECOND = { fixtureId: 12, homeClubId: COVENTRY.clubId, awayClubId: ARSENAL.clubId, kickoff: 2 * DAY_MS };
const clubNow = new Map([[SCORER, ARSENAL.clubId], [CENTRE_BACK, CHELSEA.clubId], [KEEPER, CHELSEA.clubId]]);
const idsIn = (cast: ReturnType<typeof castRecording>) => cast.map(({ fixtureId, records }) => [fixtureId, records.map(({ playerId }) => playerId)]);

describe("S20.46: casting last season's gameweek", () => {
  test("gives each player what he did, in his club's match now, whoever he played for then", () => {
    const [match] = castRecording([[{ ...did(SCORER, { [GOALS]: 2, minutes: 71 }), clubId: FULHAM.clubId }]], clubNow, [FIRST]);
    expect(match.records).toEqual([
      { playerId: SCORER, fixtureId: FIRST.fixtureId, clubId: ARSENAL.clubId, started: true, played: true, arrived: true, stats: { [GOALS]: 2, minutes: 71 } },
    ]);
  });

  test("adds the score up from its players' goals, an own goal to the other side", () => {
    const [match] = castRecording([[did(SCORER, { [GOALS]: 2 }), did(CENTRE_BACK, { [OWN_GOALS]: 1 }), did(KEEPER, { [GOALS]: 1 })]], clubNow, [FIRST]);
    expect([match.homeGoals, match.awayGoals]).toEqual([3, 1]);
  });

  test("plays a man once where his club plays twice, in its first match", () => {
    expect(idsIn(castRecording([[did(SCORER, { [GOALS]: 1 })]], clubNow, [SECOND, FIRST]))).toEqual([[FIRST.fixtureId, [SCORER]], [SECOND.fixtureId, []]]);
  });

  test("counts a man in two recorded matches once, in the first he played in", () => {
    const unused = did(SCORER, {}, { played: false });
    const later = did(SCORER, { [GOALS]: 1 }, { fixtureId: 91 });
    const last = did(SCORER, { [GOALS]: 3 }, { fixtureId: 92 });
    const [match] = castRecording([[unused], [later], [last]], clubNow, [FIRST]);
    expect(match.records.map(({ stats }) => stats)).toEqual([{ [GOALS]: 1 }]);
  });

  test("leaves out a man who has left, one whose club has no match, and one whose stats never came", () => {
    const left = did(99, { [GOALS]: 1 });
    const noMatch = did(SCORER, { [GOALS]: 1 });
    const neverCame = did(CENTRE_BACK, {}, { arrived: false });
    expect(idsIn(castRecording([[left, noMatch, neverCame]], clubNow, [{ ...FIRST, homeClubId: COVENTRY.clubId }]))).toEqual([[FIRST.fixtureId, []]]);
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
    for (const row of await ctx.db.query("fixtures").collect()) if (row.fixtureId === takenBack.fixtureId) await ctx.db.patch("fixtures", row._id, { droppedAt: takenBack.kickoff });
    await ctx.db.insert("abandonedMatches", { fixtureId: abandoned.fixtureId, at: abandoned.kickoff, teamSheet: [] });
    // Neither was ever whole, and neither stops the gameweek being played.
    for (const row of await ctx.db.query("matchStatsStatus").collect()) if (row.fixtureId === takenBack.fixtureId) await ctx.db.delete("matchStatsStatus", row._id);
  });
  const { recordedSeason, matches } = await t.run((ctx) => recordingFor(ctx, 1));
  expect(recordedSeason).toBe(RECORDED_SEASON);
  expect(new Set(matches.flatMap(({ records }) => records.map(({ clubId }) => clubId)))).toEqual(new Set([played.homeClubId, played.awayClubId]));
  expect(matches).toHaveLength(WORLD_CLUBS.length / 2);
});
