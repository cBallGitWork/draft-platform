import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { CLASSIC_SCORING, DEFENDER_STAT, MIDFIELD_STAT } from "../../../convex/scoring/classicScoring";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { BLOCKS, CLEARANCES, INTERCEPTIONS, RECOVERIES, TACKLES } from "../../../convex/scoring/statKeys";
import { mostFirst } from "../../../convex/scouting/raceOrder";
import { rankAmong } from "../../../convex/shared/ranks";
import { refusals } from "../../../convex/shared/leagueAccess";
import { actingAs, OUTSIDER, ANN, CAT } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ANNS_TEAM, BOBS_TEAM, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// Scouting's stat race (#800, spec/19 The stat race): every team in the league with its season
// totals, ranked by the stat the manager picks. Totals are written here as teamSeasonStats.ts
// keeps them, so this tests only the read.

const CATS_TEAM = teamNumbered(3);

async function withTotals(league: ScoresLeague) {
  await league.t.run(async (ctx) => {
    const { leagueId, annsTeam, bobsTeam } = league;
    await ctx.db.insert("teamSeasonStats", { leagueId, teamId: annsTeam, stats: { goals_scored: 3, clean_sheets: 1, bonus: 9 } });
    await ctx.db.insert("teamSeasonStats", { leagueId, teamId: bobsTeam, stats: { goals_scored: 5 } });
  });
}

const raceOf = async ({ t, leagueId }: ScoresLeague, stat: string, descending = true, email = ANN) =>
  (await actingAs(t, email)).query(api.scouting.statRace.teams, { leagueId, stat, descending });
const race = async (league: ScoresLeague, stat: string, descending = true, email = ANN) => (await raceOf(league, stat, descending, email)).teams;

test("every team is ranked by the stat picked, most first, a team with none of it at 0", async () => {
  const league = await scoresLeague({ catToo: true });
  await withTotals(league);

  const ranked = await race(league, "goals_scored");
  expect(ranked.map(({ name, stat }) => [name, stat])).toEqual([
    [BOBS_TEAM, 5],
    [ANNS_TEAM, 3],
    [CATS_TEAM, 0],
  ]);
  expect(ranked.find((team) => team.name === CATS_TEAM)!.stats).toEqual({});
});

test("fewest first when asked, and ties fall back to the team's name", async () => {
  const league = await scoresLeague({ catToo: true });
  await withTotals(league);

  expect((await race(league, "clean_sheets", false)).map(({ name, stat }) => [name, stat])).toEqual([
    [BOBS_TEAM, 0],
    [CATS_TEAM, 0],
    [ANNS_TEAM, 1],
  ]);
});

test("the stats where fewer is better rank the team with fewest 1st, the rest the team with most (#1608, S19.1)", () => {
  const totals = [3, 0, 0, 1];
  for (const stat of ["red_cards", "yellow_cards", "own_goals", "goals_conceded", "penalties_missed"]) {
    expect(mostFirst(stat)).toBe(false);
    expect(totals.map((total) => rankAmong(total, totals, mostFirst(stat)))).toEqual([4, 1, 1, 3]);
  }
  expect(mostFirst("goals_scored")).toBe(true);
  expect(totals.map((total) => rankAmong(total, totals, mostFirst("goals_scored")))).toEqual([1, 3, 3, 2]);
});

test("only the catalogue's stats are shown: FPL's own bonus never is", async () => {
  const league = await scoresLeague();
  await withTotals(league);

  const anns = (await race(league, "goals_scored")).find((team) => team.name === ANNS_TEAM)!;
  expect(anns.stats).toEqual({ goals_scored: 3, clean_sheets: 1 });
  await expect(race(league, "bonus")).rejects.toThrow("No stat bonus is in the catalogue");
});

test("the categories are the stats the site's scoring scores, in its order, minutes left out", async () => {
  const categories = (await raceOf(await scoresLeague(), "goals_scored")).categories;
  const scored = [...new Set(FIRST_SCORING.rules.map((rule) => rule.stat))].filter((stat) => stat !== "minutes");
  expect(categories).toEqual(scored);
  expect(categories).toContain("clean_sheets");
});

test("a classic league races in classic's own set, its midfield and defender stats added up from the season totals (S22.13, S22.14)", async () => {
  const league = await scoresLeague({ classic: true });
  await league.t.run(async (ctx) => {
    const { leagueId, annsTeam, bobsTeam } = league;
    await ctx.db.insert("teamSeasonStats", { leagueId, teamId: annsTeam, stats: { [TACKLES]: 10, [INTERCEPTIONS]: 4, [BLOCKS]: 2, [RECOVERIES]: 8, [CLEARANCES]: 20 } });
    await ctx.db.insert("teamSeasonStats", { leagueId, teamId: bobsTeam, stats: { [TACKLES]: 12, [RECOVERIES]: 4, [CLEARANCES]: 4 } });
  });

  const midfield = await raceOf(league, MIDFIELD_STAT);
  const classicScored = [...new Set(CLASSIC_SCORING.rules.map((rule) => rule.stat))].filter((stat) => stat !== "minutes");
  expect(midfield.categories).toEqual(classicScored);
  expect(midfield.categories).toEqual(expect.arrayContaining([MIDFIELD_STAT, DEFENDER_STAT]));
  expect(midfield.ownStats).toEqual([
    { stat: MIDFIELD_STAT, name: "Midfield stat", shortCode: "MIDS" },
    { stat: DEFENDER_STAT, name: "Defender stat", shortCode: "DEFS" },
  ]);
  // Ann: 10 + 4 + 2 + ¼ of 8 = 18; Bob: 12 + ¼ of 4 = 13.
  expect(midfield.teams.map(({ name, stat }) => [name, stat])).toEqual([
    [ANNS_TEAM, 18],
    [BOBS_TEAM, 13],
  ]);
  // Ann: 16 + ¼ of 20 = 21; Bob: 12 + ¼ of 4 = 13.
  expect((await race(league, DEFENDER_STAT)).map(({ name, stat }) => [name, stat])).toEqual([
    [ANNS_TEAM, 21],
    [BOBS_TEAM, 13],
  ]);
});

test("a normal league's categories leave classic's own stats out, and refuse racing in one (S22.13)", async () => {
  const league = await scoresLeague();
  const { categories, ownStats } = await raceOf(league, "goals_scored");
  expect(categories).not.toContain(MIDFIELD_STAT);
  expect(ownStats).toEqual([]);
  await expect(race(league, MIDFIELD_STAT)).rejects.toThrow();
});

test("a league whose first begun gameweek is after FPL's first says where its totals start", async () => {
  // The harness's league begins at gameweek 6.
  expect((await raceOf(await scoresLeague(), "goals_scored")).since).toBe(6);
});

test("a league not begun yet, or begun at gameweek 1, has no start to say", async () => {
  const league = await scoresLeague();
  const { t, leagueId } = league;
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("passedDeadlines").collect()) await ctx.db.delete("passedDeadlines", row._id);
  });
  expect((await raceOf(league, "goals_scored")).since).toBeNull();

  await t.run(async (ctx) => {
    const deadline = (await ctx.db.get("leagues", leagueId))!._creationTime + 1;
    await ctx.db.insert("passedDeadlines", { leagueId, gameweek: 1, deadline, recordedAt: deadline });
  });
  expect((await raceOf(league, "goals_scored")).since).toBeNull();
});

test("anyone not in the league is refused", async () => {
  const league = await scoresLeague();
  await expectRefused(race(league, "goals_scored", true, OUTSIDER), refusals.notInLeague);
  // Cat holds no team in this two-team league.
  await expectRefused(race(league, "goals_scored", true, CAT), refusals.notInLeague);
});
