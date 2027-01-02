import { expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { clockHourOf } from "../../../convex/home/homeAt";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { DAY_MS } from "../../../convex/shared/time";
import { annsSquadAndEvery, GAMEWEEK, HULL_SCORER, LEAGUE_KICKOFF, matchupAs, readTable, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { finalRows, storedLeague, storeLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { completeRecord, insertLockedStatus, insertSeasonPoints, TESTS_SEASON } from "../../support/convex/footballRows.harness";
import { holdSeasonTotals } from "../../support/convex/scouting.harness";
import { MINUTES_STAT } from "../../../convex/stats/matchRecords";
import { EXAMPLE_SET } from "../../support/convex/scoring.example";
import { teamSquadOf } from "../../support/convex/screenReads.harness";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { EVERTON, HULL, HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { pendingJobs } from "../../support/convex/test.harness";

// A league is one season's (Craig, 12 Nov 2026, on #1437: "a hard cut off when the season ends"):
// once the feed sends next season's matches under the same gameweek numbers, the finished league's
// table and stored scores stay as they were (#4348).

/** Next season's Hull v Everton, a year on, in the same gameweek number. */
const NEXT_SEASON_MATCH = 999_002;
const NEXT_KICKOFF = LEAGUE_KICKOFF + 365 * DAY_MS;

/** The football sync moves on to next season: its match held in gameweek 6, this season's marked
 *  dropped, as upsertFixtures and markDropped leave them. */
const nextSeasonLoads = ({ t }: ScoresLeague) =>
  t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { fixtureId: NEXT_SEASON_MATCH, gameweek: GAMEWEEK, homeClubId: HULL, awayClubId: EVERTON, kickoff: NEXT_KICKOFF });
    const old = (await ctx.db.query("fixtures").collect()).find((fixture) => fixture.fixtureId === HULL_EVERTON)!;
    await ctx.db.patch("fixtures", old._id, { droppedAt: NEXT_KICKOFF - 30 * DAY_MS });
  });


test("S07.2: next season's matches under the same gameweek number leave a finished league's table and stored scores as they were", async () => {
  const league = await storedLeague();
  const table = await readTable(league);
  const rows = await finalRows(league);
  expect(rows.map(({ fixtureIds }) => fixtureIds)).toEqual([[HULL_EVERTON], [HULL_EVERTON]]);

  await nextSeasonLoads(league);
  expect(await readTable(league)).toEqual(table);

  // Next season's gameweek 6 goes live, then locks.
  vi.setSystemTime(NEXT_KICKOFF + DAY_MS);
  await league.t.mutation(internal.table.liveScores.scoreLeague, { leagueId: league.leagueId, gameweeks: [GAMEWEEK] });
  expect(await league.t.run((ctx) => ctx.db.query("liveScores").collect())).toEqual([]);
  await league.t.run((ctx) => insertLockedStatus(ctx, NEXT_SEASON_MATCH, Date.now()));
  expect(await storeLeague(league)).toEqual([]);
  expect(await finalRows(league)).toEqual(rows);
  expect(await readTable(league)).toEqual(table);
});

test("S07.2: next season's matches under the same gameweek number leave a finished league's matchup and player cards on its own season's (#4365)", async () => {
  const league = await storedLeague();
  const matchup = await matchupAs(league, ANN, { gameweek: GAMEWEEK });
  const cards = await annsSquadAndEvery(league);

  await nextSeasonLoads(league);
  expect(await matchupAs(league, ANN, { gameweek: GAMEWEEK })).toEqual(matchup);
  expect(await annsSquadAndEvery(league)).toEqual(cards);
});

test("S07.2: a finished league records no deadline of next season's in a gameweek number it never passed (#4365)", async () => {
  const league = await storedLeague();
  await nextSeasonLoads(league);
  await league.t.run((ctx) => ctx.db.insert("fixtures", { fixtureId: NEXT_SEASON_MATCH + 1, gameweek: GAMEWEEK + 1, homeClubId: EVERTON, awayClubId: HULL, kickoff: NEXT_KICKOFF + 7 * DAY_MS }));

  vi.setSystemTime(NEXT_KICKOFF + 8 * DAY_MS);
  await league.t.mutation(internal.gameweeks.deadlineRecorder.recordDueDeadlines, {});
  const passed = await league.t.run((ctx) => ctx.db.query("passedDeadlines").collect());
  expect(passed.map(({ gameweek }) => gameweek)).toEqual([GAMEWEEK]);
});

test("S07.2: a deadline passed in next season begins none of a finished league's gameweeks", async () => {
  const league = await storedLeague();
  await nextSeasonLoads(league);
  await league.t.run((ctx) => ctx.db.insert("passedDeadlines", { leagueId: league.leagueId, gameweek: GAMEWEEK + 1, deadline: NEXT_KICKOFF, recordedAt: NEXT_KICKOFF }));

  expect((await readTable(league)).results.map(({ gameweek }) => gameweek)).toEqual([GAMEWEEK]);
});

test("S05.66: a finished league's missing stars are worked out again from its own locked gameweek, never kept as they are now because next season's match of that number hasn't locked (#4385)", async () => {
  const league = await storedLeague();
  await nextSeasonLoads(league);
  await league.t.run(async (ctx) => {
    for (const row of await ctx.db.query("deadlineStars").collect()) await ctx.db.delete("deadlineStars", row._id);
  });

  await league.t.mutation(internal.stars.deadlineStars.keepMissing, { recordedBefore: Date.now() + 1 });

  const asked = { leagueId: league.leagueId, gameweek: GAMEWEEK };
  expect((await pendingJobs(league.t, internal.stars.deadlineStars.rebuildLeague)).map((job) => job.args[0])).toContainEqual({ ...asked, cursor: null, priced: [] });
  expect((await pendingJobs(league.t, internal.stars.deadlineStars.storeLeague)).map((job) => job.args[0])).not.toContainEqual(asked);
});

/** Ann's Squad and her scorer's card, as she reads them: the matches the card lists, and the
 *  Squad's figures read from his matches. */
const squadAndCard = async (league: ScoresLeague) => {
  const ann = await actingAs(league.t, ANN);
  const squad = await teamSquadOf(ann, league.leagueId);
  const card = await ann.query(api.playerCard.playerCard.card, { leagueId: league.leagueId, playerId: HULL_SCORER, now: Date.now() });
  return {
    squad: squad.players.map(({ playerId, lastGameweekPoints, form, started, rolePoints, seasonPoints, stats }) => ({ playerId, lastGameweekPoints, form, started, rolePoints, seasonPoints, stats })),
    card: card!.matches,
    lastSeason: card!.lastSeason,
  };
};

test("S12.34: a finished league's Squad keeps its own season's points, override in, and stats, and its cards the season before as last season's, once next season's matches load and one is played (#4636)", async () => {
  const league = await storedLeague();
  await league.t.run(async (ctx) => {
    await ctx.db.insert("pointsOverrides", { leagueId: league.leagueId, gameweek: GAMEWEEK, fixtureId: HULL_EVERTON, playerId: HULL_SCORER, points: 14, reason: "Goal given to him", by: ANN, at: 0 });
    await insertSeasonPoints(ctx, TESTS_SEASON - 1, HULL_SCORER, { FWD: 120 });
  });
  const before = await squadAndCard(league);
  expect(before.squad.find(({ playerId }) => playerId === HULL_SCORER)?.seasonPoints).toBe(14);
  expect(before.lastSeason?.season).toBe(TESTS_SEASON - 1);

  await nextSeasonLoads(league);
  expect(await squadAndCard(league)).toEqual(before);

  await league.t.run(async (ctx) => {
    await ctx.db.insert("playerMatchStats", completeRecord(HULL_SCORER, NEXT_SEASON_MATCH, { minutes: 90 }, { season: TESTS_SEASON + 1 }));
    await holdSeasonTotals(ctx, HULL_SCORER, { [MINUTES_STAT]: 180 }, TESTS_SEASON + 1);
    await insertSeasonPoints(ctx, TESTS_SEASON + 1, HULL_SCORER, { FWD: 11 });
  });
  expect(await squadAndCard(league)).toEqual(before);
});

/** New offer's figures for Ann's scorer: his season points and form, as the Trades screen reads them. */
const offerFigures = async (league: ScoresLeague) => {
  const ann = await actingAs(league.t, ANN);
  const figures = await ann.query(api.trades.squadFigures.ofTeam, { leagueId: league.leagueId, teamId: league.annsTeam });
  return figures.find(({ playerId }) => playerId === HULL_SCORER);
};

test("S08.41: a finished league's New offer keeps its own season's points and form, override in, once next season's matches load and one is played and its gameweek finished (#4759)", async () => {
  const league = await storedLeague();
  await league.t.run((ctx) =>
    ctx.db.insert("pointsOverrides", { leagueId: league.leagueId, gameweek: GAMEWEEK, fixtureId: HULL_EVERTON, playerId: HULL_SCORER, points: 14, reason: "Goal given to him", by: ANN, at: 0 }),
  );
  const before = await offerFigures(league);
  expect(before).toEqual({ playerId: HULL_SCORER, seasonPoints: 14, form: [14] });

  await nextSeasonLoads(league);
  expect(await offerFigures(league)).toEqual(before);

  await league.t.run(async (ctx) => {
    await ctx.db.insert("playerMatchStats", completeRecord(HULL_SCORER, NEXT_SEASON_MATCH, { minutes: 90 }, { season: TESTS_SEASON + 1 }));
    await holdSeasonTotals(ctx, HULL_SCORER, { [MINUTES_STAT]: 90 }, TESTS_SEASON + 1);
    await insertSeasonPoints(ctx, TESTS_SEASON + 1, HULL_SCORER, { FWD: 11 });
    await insertLockedStatus(ctx, NEXT_SEASON_MATCH, NEXT_KICKOFF + 2 * 60 * 60 * 1000);
  });
  expect(await offerFigures(league)).toEqual(before);
});

test("S07.2: a finished league's Squad and cards keep their own season's matches once next season's are held, and still open when a man plays next season's match of a gameweek he was named in (#4499)", async () => {
  const league = await storedLeague();
  const before = await squadAndCard(league);
  expect(before.card.map(({ fixtureId }) => fixtureId)).toEqual([HULL_EVERTON]);

  await nextSeasonLoads(league);
  await league.t.run((ctx) => ctx.db.insert("playerMatchStats", completeRecord(HULL_SCORER, NEXT_SEASON_MATCH, { minutes: 90 }, { season: TESTS_SEASON + 1 })));

  expect(await squadAndCard(league)).toEqual(before);
});

test("S14.1: a finished league's gameweek keeps the version in force at its own deadline once next season's matches are held, never a patch made since (#4499)", async () => {
  const league = await storedLeague();
  const matchup = await matchupAs(league, ANN, { gameweek: GAMEWEEK });
  const { card } = await squadAndCard(league);

  const patch = structuredClone(EXAMPLE_SET) as StoredScoringSet;
  await league.t.run((ctx) => holdSiteScoring(ctx, { scoring: patch, kind: "patch", season: TESTS_SEASON, at: LEAGUE_KICKOFF + 30 * DAY_MS }));
  await nextSeasonLoads(league);

  expect(await matchupAs(league, ANN, { gameweek: GAMEWEEK })).toEqual(matchup);
  expect((await squadAndCard(league)).card).toEqual(card);
});

test("S07.2: a finished league's Home opens no matchday on next season's matches, while one still playing opens its own (#4499)", async () => {
  const league = await storedLeague();
  const clockAt = async (now: number) => (await actingAs(league.t, ANN)).query(api.home.homeClock.clockOf, { leagueId: league.leagueId, hour: clockHourOf(now) });
  expect((await clockAt(LEAGUE_KICKOFF)).matches.map(({ fixtureId }) => fixtureId)).toEqual([HULL_EVERTON]);

  await nextSeasonLoads(league);
  expect((await clockAt(NEXT_KICKOFF)).matches).toEqual([]);
});

/** The league's Player of the Season counted over gameweek 6, each winner and his points, the
 *  awards cleared after so it can be counted again. */
const playerOfTheSeason = async ({ t, leagueId }: ScoresLeague) => {
  await t.mutation(internal.table.playerOfTheSeason.tallySeason, { leagueId, season: TESTS_SEASON, gameweeks: [GAMEWEEK], tallies: [] });
  return t.run(async (ctx) => {
    const awards = await ctx.db.query("awards").collect();
    for (const award of awards) await ctx.db.delete("awards", award._id);
    return awards.flatMap((award) => ("playerId" in award ? [{ playerId: award.playerId, points: award.points }] : []));
  });
};

test("S09.5, S14.1: a finished league's Player of the Season counts its gameweeks under the version in force at its own deadlines, never a patch made for next season's (#4615)", async () => {
  const league = await storedLeague();
  await nextSeasonLoads(league);
  const before = await playerOfTheSeason(league);
  expect(before.length).toBeGreaterThan(0);

  // Next season's patch scores nothing, in force before its gameweek 6.
  const nothing = { ...structuredClone(EXAMPLE_SET), rules: [] } as StoredScoringSet;
  await league.t.run((ctx) => holdSiteScoring(ctx, { scoring: nothing, kind: "patch", season: TESTS_SEASON + 1, at: NEXT_KICKOFF - 7 * DAY_MS }));

  expect(await playerOfTheSeason(league)).toEqual(before);
});
