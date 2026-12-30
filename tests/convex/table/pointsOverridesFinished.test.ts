import { expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { inTenths } from "../../../convex/scoring/values";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS } from "../../../convex/shared/time";
import { overrideRefusals } from "../../../convex/table/pointsOverrides";
import { EVERTON_POINTS, GAMEWEEK, HULL_POINTS, HULL_SCORER, HULL_STARTERS, LEAGUE_KICKOFF, readTable, sideTotal, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { storedLeague, storedTotals } from "../../support/convex/gameweekScoresMatch.harness";
import { readLeavingOut } from "../../support/convex/footballRows.harness";
import { actingAs, COMMISSIONER } from "../../support/convex/leagues.harness";
import { EVERTON, HULL, HULL_EVERTON, mergedHullEverton } from "../../support/convex/matchStats.harness";
import { expectRefused } from "../../support/convex/test.harness";

// A finished league's own matches stay open to the player override once next season's fixtures
// mark them dropped: "b any match any time" (S14.2), and "remove override" puts his points back
// (S14.5). A match of a later season is refused, and so is one dropped in the season being played
// (#4827). Hull v Everton, locked and stored, Ann fielding Hull and Bob Everton.

/** Hull's scorer's own points in the match, at the cell he starts in. */
const SCORERS_POINTS = sideTotal(mergedHullEverton(), HULL_STARTERS.filter((starter) => starter.playerCode === HULL_SCORER));
/** Next season's Hull v Everton, a year on, in the same gameweek number. */
const NEXT_SEASON_MATCH = 999_002;

const overrides = async ({ t, leagueId }: ScoresLeague, points: number, fixtureCode: number = HULL_EVERTON) =>
  (await actingAs(t, COMMISSIONER)).mutation(api.table.pointsOverrides.override, { leagueId, fixtureCode, playerCode: HULL_SCORER, points, reason: "A goal he was owed" });
const removes = async ({ t, leagueId }: ScoresLeague) =>
  (await actingAs(t, COMMISSIONER)).mutation(api.table.pointsOverrides.removeOverride, { leagueId, fixtureCode: HULL_EVERTON, playerCode: HULL_SCORER });

/** Each team's points in gameweek 6, as the table has them. */
const tablePoints = async (league: ScoresLeague) =>
  (await readTable(league))!.results.find((each) => each.gameweek === GAMEWEEK)!.teams.map(({ teamId, points }) => ({ teamId, points }));
const withAnns = (league: ScoresLeague, annsPoints: number) => [
  { teamId: league.annsTeam, points: annsPoints },
  { teamId: league.bobsTeam, points: EVERTON_POINTS },
];

const hullEverton = ({ t }: ScoresLeague) => t.run((ctx) => ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", HULL_EVERTON)).unique());

/** Next season's fixtures load through the six-hourly read: its match sent, this season's left out
 *  two reads in a row, so marked dropped (#4730). */
async function nextSeasonLoads(league: ScoresLeague) {
  const kickoff = LEAGUE_KICKOFF + 365 * DAY_MS;
  await league.t.mutation(internal.football.matches.footballRows.upsertFixtures, {
    competition: PREMIER_LEAGUE,
    rows: [{ code: NEXT_SEASON_MATCH, gameweek: GAMEWEEK, homeClubCode: HULL, awayClubCode: EVERTON, kickoff }],
  });
  await readLeavingOut(league.t, "fixtures", [HULL_EVERTON]);
  await readLeavingOut(league.t, "fixtures", [HULL_EVERTON]);
  expect((await hullEverton(league))?.droppedAt).toBeDefined();
}

test("S14.2, S14.5: a finished league's own match is overridden, changed and put back once next season's fixtures load, and next season's is refused (#4827)", async () => {
  const league = await storedLeague();
  await overrides(league, 9);
  await nextSeasonLoads(league);

  await overrides(league, 4);
  expect(await tablePoints(league)).toEqual(withAnns(league, inTenths(HULL_POINTS - SCORERS_POINTS + 4)));
  await removes(league);
  expect(await tablePoints(league)).toEqual(withAnns(league, HULL_POINTS));

  await expectRefused(overrides(league, 4, NEXT_SEASON_MATCH), overrideRefusals.noMatch);
});

test("S14.2: a match taken off the fixture list in the season being played can't be overridden (#4827)", async () => {
  const league = await storedLeague();
  const match = (await hullEverton(league))!;
  await league.t.run((ctx) => ctx.db.patch("fixtures", match._id, { droppedAt: Date.now() }));

  await expectRefused(overrides(league, 4), overrideRefusals.noMatch);
});

const resultLetters = ({ t }: ScoresLeague) => t.run(async (ctx) => (await ctx.db.query("letters").collect()).filter(({ kind }) => kind === "result").length);
const storedGameweek = async (league: ScoresLeague) => (await storedTotals(league)).map(({ teamId, points }) => ({ teamId, points }));

test("S14.2, S14.5: a finished league's override and its removal store the gameweek's new totals, with no result letter again (#4856)", async () => {
  const league = await storedLeague();
  await nextSeasonLoads(league);
  const results = await resultLetters(league);

  await overrides(league, 4);
  expect(await storedGameweek(league)).toEqual(withAnns(league, inTenths(HULL_POINTS - SCORERS_POINTS + 4)));
  await removes(league);
  expect(await storedGameweek(league)).toEqual(withAnns(league, HULL_POINTS));
  expect(await resultLetters(league)).toBe(results);
});
