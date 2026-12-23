import type { TableNames } from "../../_generated/dataModel";
import type { QueryCtx } from "../../_generated/server";
import { linkedOf, MATCHES_MOST } from "./fplLinksSync";
import { NESTED, OWN_CODE, placeCodesOf, swapPlaceCodes, type CodePlace, type Row } from "./playerSwitchRows";

// Every place saved data holds a match by FPL's fixture code, and the rewrite of one row onto
// Sportmonks' fixture ids: the list the matches switch works from (#3164, part of #3020), the
// players' and clubs' lists' shape (playerSwitchRows.ts, clubSwitchRows.ts). Matches move onto
// Sportmonks' ids with the players (S20.34), and the switch waits on no link: a match none places
// moves onto a stand-in (S20.38). The
// Sportmonks tables' `fixtureCode`s are Sportmonks' ids already, and the runs' logs (a sync's or a
// tick's matches) are left as they were read, as the players' list leaves them.

/** Each table holding fixture codes, and where in its rows. */
export const MATCH_CODE_PLACES = {
  // The matches and their scores, moves and marks.
  fixtures: OWN_CODE,
  matchScores: { fields: ["fixtureCode"] },
  matchMoves: { fields: ["fixtureCode"] },
  matchMoveLog: { fields: ["fixtureCode"] },
  abandonedMatches: { fields: ["fixtureCode"] },
  abandonedMarksTakenBack: { fields: ["fixtureCode"] },
  // Match stats and their window.
  playerMatchStats: { fields: ["fixtureCode"] },
  matchStatsStatus: { fields: ["fixtureCode"] },
  lateStatCorrections: { fields: ["fixtureCode"] },
  matchStatsTries: { fields: ["fixtureCode"] },
  teamGameweekStats: { fields: ["fixtureCodes"] },
  // Live rows, threshold steps, team stats and sheets, and commentary.
  liveMatchPrints: { fields: ["fixtureCode"] },
  livePointsDelays: { fields: ["fixtureCode"] },
  thresholdStepReads: { fields: ["fixtureCode"] },
  thresholdSteps: { fields: ["fixtureCode"] },
  matchTeamStats: { fields: ["fixtureCode"] },
  matchTeamSheets: { fields: ["fixtureCode"] },
  matchCommentary: { fields: ["fixtureCode"] },
  commentaryChunks: { fields: ["fixtureCode"] },
  // Positions: the sheets filed, and each man's starts, on his row and his Scouting copy.
  positionSheets: { fields: ["fixtureCode"] },
  playerPositions: { inLists: { starts: "fixtureCode" } },
  scoutingPlayers: NESTED,
  // League events, the table's lines and the commissioner's overrides.
  leagueEvents: NESTED,
  finalScores: { fields: ["fixtureCodes"] },
  // Its lines' and delays' matches nest under `vidiprinter`.
  liveScores: { nested: true, fields: ["fixtureCodes"] },
  pointsOverrides: { fields: ["fixtureCode"] },
} as const satisfies Partial<Record<TableNames, CodePlace>>;

export type MatchCodeTable = keyof typeof MATCH_CODE_PLACES;

/** Every fixture code a row of `table` holds, in the row's order. */
export function matchCodesOf(table: MatchCodeTable, row: Row): number[] {
  return placeCodesOf(MATCH_CODE_PLACES[table], "fixtureCode", row);
}

/** A row of `table` on Sportmonks' fixture ids: each FPL fixture code it holds swapped through
 *  `keys`, its Sportmonks id or, for a match no link places, its stand-in (`switchKeys`, S20.38).
 *  A code `keys` lacks throws, never passes through, so no row is left half on FPL's codes. */
export function rowOnSportmonksMatchIds<R extends Row>(table: MatchCodeTable, row: R, keys: ReadonlyMap<number, number>): R {
  return swapPlaceCodes(MATCH_CODE_PLACES[table], "fixtureCode", row, (code) => {
    const id = keys.get(code);
    if (id === undefined) throw new Error(`FPL fixture code ${code} in ${table} has no Sportmonks link or stand-in`);
    return id;
  });
}

/** Each linked match's Sportmonks id by its FPL code: what the matches switch rewrites rows through. */
export async function sportmonksMatchIds(ctx: QueryCtx): Promise<Map<number, number>> {
  return new Map((await linkedOf(ctx, "match", MATCHES_MOST, "matches")).map(({ code, fplCode }) => [fplCode, code]));
}
