import type { TableNames } from "../../_generated/dataModel";
import type { QueryCtx } from "../../_generated/server";
import { linkedOf, MATCHES_MOST } from "./fplLinksSync";
import { swapPlaceCodes, type CodePlace, type Row } from "./playerSwitchRows";

// Every place saved data holds a match by FPL's fixture code, and the rewrite of one row onto
// Sportmonks' fixture ids: the list the matches switch works from (#3164, part of #3020), the
// players' and clubs' lists' shape (playerSwitchRows.ts, clubSwitchRows.ts). Matches move onto
// Sportmonks' ids with the players (S20.34), and the switch waits for every link (S20.35). The
// Sportmonks tables' `fixtureCode`s are Sportmonks' ids already, and the runs' logs (a sync's or a
// tick's matches) are left as they were read, as the players' list leaves them.

/** Each table holding fixture codes, and where in its rows. */
export const MATCH_CODE_PLACES = {
  // The matches and their scores, moves and marks.
  fixtures: { fields: ["code"] },
  matchScores: { fields: ["fixtureCode"] },
  matchMoves: { fields: ["fixtureCode"] },
  matchMoveLog: { fields: ["fixtureCode"] },
  abandonedMatches: { fields: ["fixtureCode"] },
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
  scoutingPlayers: { nested: true },
  // League events, the table's lines and the commissioner's overrides.
  leagueEvents: { nested: true },
  finalScores: { fields: ["fixtureCodes"] },
  // Its lines' and delays' matches nest under `vidiprinter`.
  liveScores: { nested: true, fields: ["fixtureCodes"] },
  pointsOverrides: { fields: ["fixtureCode"] },
} as const satisfies Partial<Record<TableNames, CodePlace>>;

export type MatchCodeTable = keyof typeof MATCH_CODE_PLACES;

/** A row of `table` on Sportmonks' fixture ids: each FPL fixture code it holds swapped through
 *  `sportmonksIds`. A code the map lacks throws, never passes through ("Wait for every link"). */
export function rowOnSportmonksMatchIds<R extends Row>(table: MatchCodeTable, row: R, sportmonksIds: ReadonlyMap<number, number>): R {
  return swapPlaceCodes(MATCH_CODE_PLACES[table], "fixtureCode", row, (code) => {
    const id = sportmonksIds.get(code);
    if (id === undefined) throw new Error(`FPL fixture code ${code} in ${table} has no Sportmonks link`);
    return id;
  });
}

/** Each linked match's Sportmonks id by its FPL code: what the matches switch rewrites rows through. */
export async function sportmonksMatchIds(ctx: QueryCtx): Promise<Map<number, number>> {
  return new Map((await linkedOf(ctx, "match", MATCHES_MOST, "matches")).map(({ code, fplCode }) => [fplCode, code]));
}
