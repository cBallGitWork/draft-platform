import { describe, expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { seasonGameweekCount } from "../../../convex/gameweeks/seasonGameweeks";
import { seasonGameweeks } from "../../../convex/gameweeks/usedGameweeks";
import { playerOfTheSeasonLetter } from "../../../convex/table/awardWords";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import { statsIfWhole } from "../../../convex/stats/matchRecords";
import { playersOfTheSeason } from "../../../convex/table/playerOfTheSeason";
import { setLines } from "../../support/convex/footballRows.harness";
import { GAMEWEEK, HULL_SCORER, nameOf, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, lockMatch, storeLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { fakeClaude } from "../../support/convex/scouts.harness";
import { HULL_EVERTON, mergedHullEverton } from "../../support/convex/matchStats.harness";
import { CENTRE_BACK, played } from "../../support/convex/positionStarts.harness";
import { DEWSBURY_HALL } from "../../support/convex/teamPoints.harness";
import { everyJobRuns } from "../../support/convex/test.harness";

// Player of the Season (spec/09, Awards; #2678): the most points over the league's own gameweeks,
// those level split by the best points per game (every match he played in), any still level
// sharing it (Craig, 19 and 26 Nov 2026, on #2678).

const [SAKA, PALMER, HAALAND] = [1, 2, 3];

describe("the season's winner", () => {
  test("S09.5: the player with the most points wins", () => {
    const tallies = [
      { playerCode: SAKA, points: 231.5, games: 34 },
      { playerCode: PALMER, points: 240, games: 36 },
      { playerCode: HAALAND, points: 199, games: 30 },
    ];
    expect(playersOfTheSeason(tallies)).toEqual([tallies[1]]);
  });

  test("S09.5: players level on points are split by the best points per game", () => {
    const saka = { playerCode: SAKA, points: 231.5, games: 34 };
    const palmer = { playerCode: PALMER, points: 231.5, games: 30 };
    expect(playersOfTheSeason([saka, palmer])).toEqual([palmer]);
  });

  test("S09.5: players still level after points per game share it", () => {
    const saka = { playerCode: SAKA, points: 231.5, games: 34 };
    const palmer = { playerCode: PALMER, points: 231.5, games: 34 };
    expect(playersOfTheSeason([saka, palmer, { playerCode: HAALAND, points: 100, games: 20 }])).toEqual([saka, palmer]);
  });

  test("S09.5: a season no player has played in has no winner", () => {
    expect(playersOfTheSeason([])).toEqual([]);
  });

  test("S09.5: Mail names each winner, the points and the games", () => {
    const { subject, body } = playerOfTheSeasonLetter(["Saka"], 231.5, 34);
    expect(subject).toContain("Saka");
    expect(body).toContain("231.5");
    expect(body).toContain("34 matches");
    expect(playerOfTheSeasonLetter(["Saka", "Palmer"], 231.5, 34).subject).toContain("Saka and Palmer share");
  });
});

/** The scores league, classic with `classic`, with gameweek 6 its only one, so its season ends once it is final, its match
 *  at full time and locked, and a read of its Player of the Season rows. */
async function lastGameweekLeague({ classic = false } = {}) {
  const league = await scoresLeague({ classic });
  const count = await league.t.run((ctx) => seasonGameweekCount(ctx));
  const unusedGameweeks = seasonGameweeks(count).filter((gameweek) => gameweek > GAMEWEEK);
  await league.t.run((ctx) => ctx.db.patch("leagues", league.leagueId, { unusedGameweeks, scoringStart: GAMEWEEK }));
  await fullTimeRecords(league);
  await lockMatch(league);
  fakeClaude();
  const awards = () => league.t.run(async (ctx) => (await ctx.db.query("awards").collect()).filter((award) => "playerCode" in award));
  return { league, awards };
}

test("S09.5: once the league's last gameweek is final, its Player of the Season is stored and Mailed once", async () => {
  const { league, awards } = await lastGameweekLeague();
  const awardLetters = async () =>
    (await league.t.run((ctx) => ctx.db.query("letters").collect())).filter((letter) => letter.subject.includes("Player of the Season"));

  await storeLeague(league);
  await everyJobRuns(league.t);
  const [award, ...others] = await awards();
  expect(others).toEqual([]);
  expect(award).toMatchObject({ leagueId: league.leagueId, games: 1 });
  const told = await awardLetters();
  expect(told.length).toBeGreaterThan(0);
  const name = await nameOf(league, "playerCode" in award ? award.playerCode : 0);
  expect(told.every((letter) => letter.subject.includes(name) && letter.body.includes(`${award.points}`))).toBe(true);

  // Stored again, it is awarded and Mailed no more.
  await league.t.mutation(internal.table.finalScores.rescore, { leagueId: league.leagueId, gameweek: GAMEWEEK });
  await everyJobRuns(league.t);
  expect(await awards()).toHaveLength(1);
  expect(await awardLetters()).toHaveLength(told.length);
});

/** The commissioner overrides `playerCode`'s points in the match to `points`. */
const overridePoints = ({ t, leagueId }: ScoresLeague, playerCode: number, points: number) =>
  t.run((ctx) =>
    ctx.db.insert("pointsOverrides", {
      leagueId,
      gameweek: GAMEWEEK,
      fixtureCode: HULL_EVERTON,
      playerCode,
      points,
      reason: "The feed was wrong",
      by: "commissioner@example.com",
      at: Date.now(),
    }),
  );

test("S09.5: a match's points override counts in the league's Player of the Season", async () => {
  const { league, awards } = await lastGameweekLeague();
  const [{ playerCode }] = mergedHullEverton().filter((record) => record.played !== false).slice(-1);
  await overridePoints(league, playerCode, 99);

  await storeLeague(league);
  await everyJobRuns(league.t);
  expect(await awards()).toEqual([expect.objectContaining({ playerCode, points: 99, games: 1 })]);
});

test("S09.5, S14.2: an override counts where the player's record isn't whole, as in his season points", async () => {
  const { league, awards } = await lastGameweekLeague();
  // A live tick's record the full-time read left out: still not whole after the lock (#805).
  await league.t.run(async (ctx) => {
    const record = (await ctx.db.query("playerMatchStats").collect()).find(({ playerCode }) => playerCode === HULL_SCORER)!;
    await ctx.db.patch("playerMatchStats", record._id, { arrived: false });
  });
  await overridePoints(league, HULL_SCORER, 99);

  await storeLeague(league);
  await everyJobRuns(league.t);
  expect(await awards()).toEqual([expect.objectContaining({ playerCode: HULL_SCORER, points: 99, games: 1 })]);
});

test("S09.5: an overridden player with no position counts for nothing, as his season points show none", async () => {
  const { league, awards } = await lastGameweekLeague();
  await league.t.run(async (ctx) => {
    const positions = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", HULL_SCORER)).unique())!;
    await ctx.db.delete("playerPositions", positions._id);
  });
  await overridePoints(league, HULL_SCORER, 99);

  await storeLeague(league);
  await everyJobRuns(league.t);
  const [award] = await awards();
  expect("playerCode" in award && award.playerCode).not.toBe(HULL_SCORER);
});

test("S09.5, S19.6: a player with no position but starts counts, at the position they give most, as his season points do", async () => {
  const { league, awards } = await lastGameweekLeague();
  await league.t.run(async (ctx) => {
    const positions = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", HULL_SCORER)).unique())!;
    await ctx.db.patch("playerPositions", positions._id, { set: [], approved: [], starts: played(CENTRE_BACK) });
  });
  await overridePoints(league, HULL_SCORER, 99);

  await storeLeague(league);
  await everyJobRuns(league.t);
  expect(await awards()).toEqual([expect.objectContaining({ playerCode: HULL_SCORER, points: 99 })]);
});

test("S22.26: in a classic league each match counts classic's points at his line", async () => {
  const { league, awards } = await lastGameweekLeague({ classic: true });
  const best = await league.t.run(async (ctx) => {
    // Everton's midfielder set at keeper, whose goal and assist classic prices apart from the site's.
    await setLines(ctx, new Map([[DEWSBURY_HALL, "GK"]]));
    const lineOf = new Map((await ctx.db.query("playerPositions").collect()).map(({ code, line }) => [code, line]));
    const priced = (await ctx.db.query("playerMatchStats").collect()).flatMap((record) => {
      const line = lineOf.get(record.playerCode);
      const points = record.played === false || line === undefined ? null : scoreMatch(statsIfWhole(record), CLASSIC_SCORING, line).total;
      return points === null ? [] : [points];
    });
    return Math.max(...priced);
  });

  await storeLeague(league);
  await everyJobRuns(league.t);
  const won = await awards();
  expect(won.length).toBeGreaterThan(0);
  expect(won.map(({ points }) => points)).toEqual(won.map(() => best));
});
