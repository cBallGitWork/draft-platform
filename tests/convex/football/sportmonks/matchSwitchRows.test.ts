// The matches switch's list of every saved place holding a fixture code, the rewrite of a row onto
// Sportmonks' fixture ids, and the matches saved data holds with no link (#3164): matches move onto
// Sportmonks' ids with the players (S20.34), and the switch waits on no link (S20.38). The
// players' and clubs' lists: playerSwitchRows.test.ts, clubSwitchRows.test.ts.

import { expect, test } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { MATCH_CODE_PLACES, rowOnSportmonksMatchIds, sportmonksMatchIds, type MatchCodeTable } from "../../../../convex/football/sportmonks/matchSwitchRows";
import { swapPlaceCodes } from "../../../../convex/football/sportmonks/playerSwitchRows";
import { ARSENAL, CHELSEA, insertMatchLinks, SAKA, sportmonksIdOf } from "../../../support/convex/footballRows.harness";
import { ANN, freshLeague } from "../../../support/convex/leagues.harness";
import { KICKOFF } from "../../../support/convex/matchStats.harness";
import { MADE_UP_CODES, SLOW_TEST, type TestConvex } from "../../../support/convex/test.harness";

const unlinkedMatches = internal.football.sportmonks.savedMatchCodes.unlinkedMatches;
const MATCH_TABLES = Object.keys(MATCH_CODE_PLACES) as MatchCodeTable[];

/** Two FPL matches, and a third only the admin's move log names. */
const [MATCH, OTHER_MATCH, LOGGED_ONLY] = [MADE_UP_CODES + 1, MADE_UP_CODES + 2, MADE_UP_CODES + 3];

/** A league with a row in every listed place, each holding FPL's fixture codes, and both matches linked. */
async function seededLeague() {
  const { t, leagueId, teams } = await freshLeague({ managers: [ANN] });
  const teamId = teams[0]!;
  await t.run(async (ctx) => {
    const insert = ctx.db.insert.bind(ctx.db);
    const fixtureCode = MATCH;
    const playerCode = SAKA.code;
    const start = { fixtureCode, kickoff: KICKOFF, formation: "4-3-3", line: 3, place: 1 };
    const positions = { starts: [start], approved: [], set: [], removed: [] };
    const sideStats = { shots: 1, shotsOnTarget: 1, possession: 50, corners: 0, yellowCards: 0, redCards: 0 };
    const score = { state: "fullTime", homeGoals: 1, awayGoals: 0, minutes: 90, clockLabel: null } as const;
    for (const code of [MATCH, OTHER_MATCH]) await insert("fixtures", { code, gameweek: 1, homeClubCode: ARSENAL.code, awayClubCode: CHELSEA.code, kickoff: KICKOFF });
    await insert("matchScores", { fixtureCode, ...score, feed: "fpl", readAt: KICKOFF });
    await insert("matchMoves", { fixtureCode, gameweek: 2, unmoved: 1, movedAt: KICKOFF });
    await insert("matchMoveLog", { fixtureCode, from: 1, to: 2, at: KICKOFF });
    await insert("abandonedMatches", { fixtureCode: OTHER_MATCH, by: "admin@example.com", at: KICKOFF });
    await insert("abandonedMarksTakenBack", { fixtureCode: OTHER_MATCH, at: KICKOFF });
    await insert("playerMatchStats", { playerCode, fixtureCode, started: true, played: true, arrived: { fpl: true, pl: true }, stats: {}, state: "locked" });
    await insert("matchStatsStatus", { fixtureCode, state: "locked", fullTimeAt: KICKOFF, lastReadAt: KICKOFF });
    await insert("lateStatCorrections", { fixtureCode, playerCode, seenAt: KICKOFF, changes: [] });
    await insert("matchStatsTries", { fixtureCode, triedAt: KICKOFF });
    await insert("teamGameweekStats", { leagueId, gameweek: 1, teamId, fixtureCodes: [MATCH, OTHER_MATCH], stats: {} });
    await insert("liveMatchPrints", { fixtureCode, prints: [{ playerCode, print: 1 }] });
    await insert("livePointsDelays", { fixtureCode, delayedFrom: KICKOFF });
    await insert("thresholdStepReads", { fixtureCode, minute: 10, steps: [] });
    await insert("thresholdSteps", { fixtureCode, playerCode, stat: "goals", from: 0, to: 1, minutes: 10, minute: 10 });
    await insert("matchTeamStats", { fixtureCode, home: sideStats, away: sideStats });
    await insert("matchTeamSheets", { fixtureCode, men: [{ playerCode, started: true }] });
    await insert("matchCommentary", { fixtureCode, delayed: null });
    await insert("commentaryChunks", { fixtureCode, chunk: 0, lines: [] });
    await insert("positionSheets", { fixtureCode });
    await insert("playerPositions", { code: playerCode, ...positions });
    await insert("scoutingPlayers", { code: playerCode, name: SAKA.name, fullName: SAKA.fullName, clubCode: ARSENAL.code, positions });
    const overridden = { playerCode, playerName: SAKA.name, fixtureCode, matchName: "Arsenal v Chelsea", gameweek: 1, from: 2, to: 5, reason: "VAR", teams: [] };
    await insert("leagueEvents", { leagueId, at: KICKOFF, by: "ann@example.com", event: { kind: "pointsOverridden", ...overridden } });
    await insert("finalScores", { leagueId, gameweek: 1, teamId, points: 50, fixtureCodes: [MATCH, OTHER_MATCH], storedAt: KICKOFF });
    await insert("liveScores", {
      leagueId,
      gameweek: 1,
      teamIds: [teamId],
      fixtureCodes: [MATCH, OTHER_MATCH],
      teams: { kind: "scored", scores: [] },
      vidiprinter: { kind: "read", lines: [{ fixtureCode, key: "goal", text: "Goal", points: null }], delays: [{ fixtureCode: OTHER_MATCH, delayedFrom: null }] },
    });
    await insert("pointsOverrides", { leagueId, gameweek: 1, fixtureCode, playerCode, points: 5, reason: "VAR", by: "ann@example.com", at: KICKOFF });
    await insertMatchLinks(ctx, [{ code: MATCH }, { code: OTHER_MATCH }]);
  });
  return { t };
}

/** Every fixture code each listed place holds, by table. */
function savedCodes(t: TestConvex) {
  return t.run(async (ctx) => {
    const codes: Partial<Record<MatchCodeTable, number[]>> = {};
    for (const table of MATCH_TABLES) {
      const held: number[] = [];
      for (const row of await ctx.db.query(table).collect()) {
        swapPlaceCodes(MATCH_CODE_PLACES[table], "fixtureCode", row, (code) => (held.push(code), code));
      }
      codes[table] = held;
    }
    return codes;
  });
}

test("S20.34: every listed place moves onto Sportmonks' fixture ids, nothing else in its rows touched", SLOW_TEST, async () => {
  const { t } = await seededLeague();
  const before = await savedCodes(t);
  expect(MATCH_TABLES.filter((table) => before[table]!.length === 0)).toEqual([]);
  const otherFields = await t.run((ctx) => ctx.db.query("liveScores").first());

  await t.run(async (ctx) => {
    const ids = await sportmonksMatchIds(ctx);
    for (const table of MATCH_TABLES) {
      for (const { _id, _creationTime, ...row } of await ctx.db.query(table).collect()) await ctx.db.replace(_id, rowOnSportmonksMatchIds(table, row, ids) as never);
    }
  });

  const after = await savedCodes(t);
  expect(after).toEqual(Object.fromEntries(MATCH_TABLES.map((table) => [table, before[table]!.map((code) => sportmonksIdOf({ code }))])));
  const liveScores = await t.run((ctx) => ctx.db.query("liveScores").first());
  expect({ ...liveScores, fixtureCodes: [], vidiprinter: null }).toEqual({ ...otherFields, fixtureCodes: [], vidiprinter: null });
});

test("S20.38: a fixture code with no Sportmonks link moves onto the stand-in it is given, and one given neither stops the rewrite rather than keeping its FPL code", () => {
  expect(rowOnSportmonksMatchIds("finalScores", { fixtureCodes: [MATCH, LOGGED_ONLY] }, new Map([[MATCH, 1], [LOGGED_ONLY, -1]]))).toEqual({ fixtureCodes: [1, -1] });
  expect(() => rowOnSportmonksMatchIds("finalScores", { fixtureCodes: [MATCH, LOGGED_ONLY] }, new Map([[MATCH, 1]]))).toThrow(
    `FPL fixture code ${LOGGED_ONLY} in finalScores has no Sportmonks link or stand-in`,
  );
});

test("S20.35: the unlinked matches list a match saved data holds with no link, one only the admin's tables hold too, and never a linked one", SLOW_TEST, async () => {
  const { t } = await seededLeague();
  await t.run(async (ctx) => {
    const link = await ctx.db
      .query("sportmonksFplLinks")
      .withIndex("by_kind_and_fplCode", (q) => q.eq("kind", "match").eq("fplCode", OTHER_MATCH))
      .unique();
    await ctx.db.delete(link!._id);
    await ctx.db.insert("matchMoveLog", { fixtureCode: LOGGED_ONLY, from: 3, to: null, at: KICKOFF });
  });

  expect(await t.query(unlinkedMatches, {})).toEqual([
    { fplCode: OTHER_MATCH, homeClubCode: ARSENAL.code, awayClubCode: CHELSEA.code, kickoff: KICKOFF },
    { fplCode: LOGGED_ONLY, homeClubCode: null, awayClubCode: null, kickoff: null },
  ]);
});
