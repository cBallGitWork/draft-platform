// The matches switch (#3165): every saved fixture code moved once onto Sportmonks' ids and the
// `matchKey` setting turned last (S20.34); it waits on no link (S20.38), only a backup (S20.9).
// Which places hold fixture codes and how a row is rewritten: matchSwitchRows.test.ts.

import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { MATCH_CODE_PLACES, type MatchCodeTable } from "../../../convex/football/sportmonks/matchSwitchRows";
import { swapPlaceCodes } from "../../../convex/football/sportmonks/playerSwitchRows";
import { savedSetting } from "../../../convex/shared/platformSettingRows";
import { insertMatchLinks, sportmonksIdOf } from "../../support/convex/footballRows.harness";
import { annsScoredGame, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { storedLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { SLOW_TEST } from "../../support/convex/test.harness";

const migration = internal.migrations.matchesOnSportmonksIds;
const BACKUP = { exportedTo: "matches-switch-backup.zip" };
const MATCH_TABLES = Object.keys(MATCH_CODE_PLACES) as MatchCodeTable[];

/** The scores league with gameweek 6 final and stored, and every match it holds linked unless
 *  `unlinked` names it. */
async function seededLeague({ unlinked = [] as number[] } = {}) {
  const league = await storedLeague();
  await league.t.run(async (ctx) => {
    const fixtures = await ctx.db.query("fixtures").collect();
    await insertMatchLinks(
      ctx,
      fixtures.filter(({ code }) => !unlinked.includes(code)),
    );
  });
  return league;
}

/** Each team's points in the past gameweek 6 as Ann's matchup has them. */
async function points(league: ScoresLeague) {
  const { team, opponent } = await annsScoredGame(league);
  return [team.points, opponent.points];
}

/** Every fixture code each listed place holds, by table. */
const savedCodes = ({ t }: ScoresLeague) =>
  t.run(async (ctx) => {
    const codes: Record<string, number[]> = {};
    for (const table of MATCH_TABLES) {
      const held: number[] = [];
      for (const row of await ctx.db.query(table).collect()) swapPlaceCodes(MATCH_CODE_PLACES[table], "fixtureCode", row, (code) => (held.push(code), code));
      codes[table] = held;
    }
    return codes;
  });

/** The same codes as their matches' Sportmonks ids. */
const onSportmonksIds = (codes: Record<string, number[]>) =>
  Object.fromEntries(Object.entries(codes).map(([table, held]) => [table, held.map((code) => sportmonksIdOf({ code }))]));

test("S20.34: every saved match key moves onto Sportmonks' ids, a past gameweek scores the same, and the setting turns", SLOW_TEST, async () => {
  const league = await seededLeague();
  const before = await points(league);
  const fplCodes = await savedCodes(league);

  await league.t.action(migration.switchMatches, BACKUP);

  expect(await savedCodes(league)).toEqual(onSportmonksIds(fplCodes));
  for (const table of ["fixtures", "playerMatchStats", "finalScores"]) expect(fplCodes[table]!.length).toBeGreaterThan(0);
  expect(await points(league)).toEqual(before);
  expect(await league.t.run((ctx) => savedSetting(ctx, "matchKey"))).toBe("sportmonksId");
  expect(await league.t.run((ctx) => ctx.db.query("matchSwitchRuns").collect())).toEqual([]);
});

test("S20.34: run again once done, the switch does nothing", SLOW_TEST, async () => {
  const league = await seededLeague();
  await league.t.action(migration.switchMatches, BACKUP);
  const once = await savedCodes(league);

  await league.t.action(migration.switchMatches, {});

  expect(await savedCodes(league)).toEqual(once);
});

test("S20.34: a run cut off part-way carries on from the page it reached", SLOW_TEST, async () => {
  const league = await seededLeague();
  const fplCodes = await savedCodes(league);
  await league.t.mutation(migration.start, BACKUP);
  await league.t.mutation(migration.switchPage, {});

  await league.t.action(migration.switchMatches, {});

  expect(await savedCodes(league)).toEqual(onSportmonksIds(fplCodes));
});

test("S20.38: a match no link places doesn't stop the switch: every row of it moves onto one stand-in, none keeps its FPL code, and it stays on the unlinked list", SLOW_TEST, async () => {
  const league = await seededLeague({ unlinked: [HULL_EVERTON] });
  const fplCodes = await savedCodes(league);

  await league.t.action(migration.switchMatches, BACKUP);

  const standIns = await league.t.run((ctx) => ctx.db.query("switchStandIns").collect());
  expect(standIns.map(({ kind, fplCode, standIn }) => ({ kind, fplCode, standIn }))).toEqual([{ kind: "match", fplCode: HULL_EVERTON, standIn: -1 }]);
  const keyOf = (code: number) => (code === HULL_EVERTON ? -1 : sportmonksIdOf({ code }));
  expect(await savedCodes(league)).toEqual(Object.fromEntries(Object.entries(fplCodes).map(([table, held]) => [table, held.map(keyOf)])));
  expect(fplCodes.fixtures).toContain(HULL_EVERTON);
  expect(await league.t.run((ctx) => savedSetting(ctx, "matchKey"))).toBe("sportmonksId");
  const unlinked = await league.t.query(internal.football.sportmonks.savedMatchCodes.unlinkedMatches, {});
  expect(unlinked.map(({ fplCode }) => fplCode)).toEqual([HULL_EVERTON]);
  expect(unlinked[0]!.kickoff).not.toBeNull();
});

test("S20.9: the switch refuses to start without the backup taken first", SLOW_TEST, async () => {
  const league = await seededLeague();
  const fplCodes = await savedCodes(league);

  await expect(league.t.action(migration.switchMatches, {})).rejects.toThrow("Take a backup first");

  expect(await savedCodes(league)).toEqual(fplCodes);
  expect(await league.t.run((ctx) => ctx.db.query("matchSwitchRuns").collect())).toEqual([]);
});
