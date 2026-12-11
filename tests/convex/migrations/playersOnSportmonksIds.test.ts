// The players switch (#3158): every saved row, past seasons included, moved once onto Sportmonks'
// ids, the player list keyed on them with FPL's code kept as a note, and the `playerKey` setting
// turned last (S20.34); a man no link places moves onto a stand-in (S20.37), and it waits for a
// backup (S20.9). Which places hold
// codes and how a row is rewritten: playerSwitchRows.test.ts. A past season loaded and backtested
// on either key: roleBacktestRun.test.ts.

import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { PLAYER_CODE_TABLES, playerCodesOf } from "../../../convex/football/sportmonks/playerSwitchRows";
import { savedSetting } from "../../../convex/shared/platformSettingRows";
import { annsScoredGame, HULL_BENCH, HULL_SCORER, holdHullAndEverton, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords } from "../../support/convex/gameweekScoresMatch.harness";
import { insertPlayerLinks, sportmonksIdOf } from "../../support/convex/footballRows.harness";
import { ANN } from "../../support/convex/leagues.harness";
import { SLOW_TEST } from "../../support/convex/test.harness";

const migration = internal.migrations.playersOnSportmonksIds;
const BACKUP = { exportedTo: "players-switch-backup.zip" };

/** The scores league, Hull v Everton at full time, with a waiver claim, a trade, a draft pick and a
 *  past season's points beside its squads and lineups; each man linked unless `unlinked` names him. */
async function seededLeague({ unlinked = [] as number[] } = {}) {
  const league = await scoresLeague();
  const { t, leagueId, annsTeam, bobsTeam } = league;
  await holdHullAndEverton(league);
  await fullTimeRecords(league);
  await t.run(async (ctx) => {
    const [claimed, dropped, traded] = HULL_BENCH;
    await ctx.db.insert("waiverClaims", {
      leagueId,
      teamId: annsTeam,
      playerCode: claimed,
      dropCode: dropped,
      rank: 1,
      by: ANN,
    });
    await ctx.db.insert("tradeOffers", {
      leagueId,
      fromTeamId: annsTeam,
      toTeamId: bobsTeam,
      gives: [traded],
      gets: [],
      by: ANN,
      madeAt: 1,
    });
    await ctx.db.insert("draftPicks", {
      leagueId,
      pick: 1,
      teamId: annsTeam,
      playerCode: HULL_SCORER,
      at: 1,
      positions: [],
    });
    await ctx.db.insert("pastSeasonPoints", {
      season: 2024,
      playerCode: HULL_SCORER,
      points: { "1": 6 },
    });
    const players = await ctx.db.query("players").collect();
    await insertPlayerLinks(
      ctx,
      players.filter(({ code }) => !unlinked.includes(code)),
    );
  });
  return league;
}

/** Each team's points in gameweek 6 as Ann's matchup has them. */
async function points(league: ScoresLeague) {
  const { team, opponent } = await annsScoredGame(league);
  return [team.points, opponent.points];
}

/** Every player code each saved place holds. */
const savedCodes = ({ t }: ScoresLeague) =>
  t.run(async (ctx) => {
    const codes: Record<string, number[]> = {};
    for (const table of PLAYER_CODE_TABLES) codes[table] = (await ctx.db.query(table).collect()).flatMap((row) => playerCodesOf(table, row));
    return codes;
  });

/** The same codes as their men's Sportmonks ids. */
const onSportmonksIds = (codes: Record<string, number[]>) =>
  Object.fromEntries(Object.entries(codes).map(([table, held]) => [table, held.map((code) => sportmonksIdOf({ code }))]));

test("S20.34: every saved row moves onto Sportmonks' ids, the player list keeps FPL's code, and a past gameweek scores the same", SLOW_TEST, async () => {
  const league = await seededLeague();
  const before = await points(league);
  const fplCodes = await savedCodes(league);

  await league.t.action(migration.switchPlayers, BACKUP);

  expect(await savedCodes(league)).toEqual(onSportmonksIds(fplCodes));
  for (const table of ["squadPlayers", "lineups", "waiverClaims", "tradeOffers", "draftPicks", "playerMatchStats", "pastSeasonPoints"]) {
    expect(fplCodes[table]!.length).toBeGreaterThan(0);
  }
  const players = await league.t.run((ctx) => ctx.db.query("players").collect());
  expect(players.every(({ code, fplCode }) => fplCode !== undefined && code === sportmonksIdOf({ code: fplCode }))).toBe(true);
  expect(await league.t.run((ctx) => savedSetting(ctx, "playerKey"))).toBe("sportmonksId");
  expect(await points(league)).toEqual(before);
});

test("S20.34: run again once done, the switch does nothing", SLOW_TEST, async () => {
  const league = await seededLeague();
  await league.t.action(migration.switchPlayers, BACKUP);
  const once = await savedCodes(league);

  await league.t.action(migration.switchPlayers, {});

  expect(await savedCodes(league)).toEqual(once);
  expect(await league.t.run((ctx) => ctx.db.query("playerSwitchRuns").collect())).toEqual([]);
});

test("S20.34: a run cut off part-way carries on from the page it reached", SLOW_TEST, async () => {
  const league = await seededLeague();
  const fplCodes = await savedCodes(league);
  const links = await league.t.query(internal.football.sportmonks.savedPlayerCodes.linkedPlayers, {});
  await league.t.mutation(migration.start, BACKUP);
  await league.t.mutation(migration.switchPage, { links });

  await league.t.action(migration.switchPlayers, {});

  expect(await savedCodes(league)).toEqual(onSportmonksIds(fplCodes));
});

// S20.37 replaces S20.35's "the switch refuses to start while a man has no link" for players.
test("S20.37: a man no link places doesn't stop the switch: his rows move onto a stand-in, never his FPL code, he keeps his name marked left, and stays on the admin's list", SLOW_TEST, async () => {
  const [unlinkedBench] = HULL_BENCH;
  const league = await seededLeague({ unlinked: [HULL_SCORER, unlinkedBench] });
  const fplCodes = await savedCodes(league);
  const before = await points(league);

  await league.t.action(migration.switchPlayers, BACKUP);

  const listed = await league.t.run((ctx) => ctx.db.query("unlinkedSavedPlayers").collect());
  const standIns = new Map(listed.map(({ fplCode, standIn }) => [fplCode, standIn]));
  expect([...standIns.keys()].sort()).toEqual([HULL_SCORER, unlinkedBench].sort());
  expect(new Set(standIns.values()).size).toBe(2);
  for (const standIn of standIns.values()) expect(standIn).toBeLessThan(0);
  const keyOf = (code: number) => standIns.get(code) ?? sportmonksIdOf({ code });
  expect(await savedCodes(league)).toEqual(Object.fromEntries(Object.entries(fplCodes).map(([table, held]) => [table, held.map(keyOf)])));
  const players = await league.t.run((ctx) => ctx.db.query("players").collect());
  const scorer = players.find(({ code }) => code === standIns.get(HULL_SCORER));
  expect(scorer).toMatchObject({ left: true });
  expect(scorer?.fplCode).toBeUndefined();
  expect(players.filter(({ left }) => left === true)).toHaveLength(2);
  expect(players.some(({ code }) => code === HULL_SCORER || code === unlinkedBench)).toBe(false);
  expect(await league.t.run((ctx) => savedSetting(ctx, "playerKey"))).toBe("sportmonksId");
  expect(await points(league)).toEqual(before);
});

test("S20.9: the switch refuses to start without the backup taken first", SLOW_TEST, async () => {
  const league = await seededLeague();
  const fplCodes = await savedCodes(league);

  await expect(league.t.action(migration.switchPlayers, {})).rejects.toThrow("Take a backup first");

  expect(await savedCodes(league)).toEqual(fplCodes);
  expect(await league.t.run((ctx) => ctx.db.query("playerSwitchRuns").collect())).toEqual([]);
});
