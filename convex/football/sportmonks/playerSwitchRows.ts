import type { TableNames } from "../../_generated/dataModel";

// Every place saved league data holds a player by FPL's code, and the rewrite of one row onto
// Sportmonks' ids: the list the players switch works from (#3156, part of #3018). One player list
// keyed on Sportmonks' id, every past season converted to it once at the switch (Craig, 12 Nov
// 2026, on #1423). The search for unlinked codes (savedPlayerCodes.ts) reads its codes from this
// same list, so the switch never meets a code the search didn't list. `players` itself is left
// out: the switch rewrites each man's `code` there and keeps FPL's as `fplCode`.

/** How one table holds codes. A field may hold a code, a code or null, or a list of either. */
export type CodePlace = {
  /** Every key of the list's own name anywhere in the row holds one (`playerCode` for players):
   *  events, lineups and stars nest them. */
  readonly nested?: true;
  /** Fields at the row's top that hold codes under names of their own. */
  readonly fields?: readonly string[];
  /** A list on the row and the field each of its items holds codes in. */
  readonly inLists?: Readonly<Record<string, string>>;
};

/** A table whose codes all sit under the list's own key, however deep. */
export const NESTED = { nested: true } as const satisfies CodePlace;
/** A table whose row is keyed on its own `code`. */
export const OWN_CODE = { fields: ["code"] } as const satisfies CodePlace;

/** Each table holding player codes, and where in its rows. */
export const PLAYER_CODE_PLACES = {
  // Squads, the draft, lineups, waivers and trades.
  squadPlayers: NESTED,
  shortlistPlayers: NESTED,
  leagueEvents: NESTED,
  draftPicks: NESTED,
  draftLists: { fields: ["queue", "doNotDraft"] },
  draftRanking: { inLists: { players: "code" } },
  lineups: { nested: true, fields: ["bench", "keptOutOfPosition"] },
  waiverPlayers: NESTED,
  waiverClaims: { nested: true, fields: ["dropCode"] },
  tradeOffers: { fields: ["gives", "gets"] },
  closedTradeOffers: { fields: ["gives", "gets"] },
  // Scouting, stars, positions and the admin's say.
  scouts: NESTED,
  scoutingPlayers: OWN_CODE,
  deadlineStars: NESTED,
  playerRoleStars: NESTED,
  playerPositions: OWN_CODE,
  positionWarnings: NESTED,
  availabilitySettings: OWN_CODE,
  clubNumbers: OWN_CODE,
  // Scores and the table's lines.
  pointsOverrides: NESTED,
  awards: NESTED,
  // Match stats and season totals.
  playerMatchStats: NESTED,
  lateStatCorrections: NESTED,
  playerSeasonStats: NESTED,
  playerSeasonPoints: NESTED,
  abandonedMatches: { fields: ["teamSheet"] },
  // Live rows, team sheets and commentary.
  liveMatchPrints: NESTED,
  thresholdStepReads: NESTED,
  thresholdSteps: NESTED,
  matchTeamSheets: NESTED,
  matchCommentary: { inLists: { lines: "playerCodes" } },
  commentaryChunks: { inLists: { lines: "playerCodes" } },
  // Past seasons.
  pastPlayerMatchStats: NESTED,
  pastSeasonPlayers: NESTED,
  pastSeasonPoints: NESTED,
} as const satisfies Partial<Record<TableNames, CodePlace>>;

export type PlayerCodeTable = keyof typeof PLAYER_CODE_PLACES;
export const PLAYER_CODE_TABLES = Object.keys(PLAYER_CODE_PLACES) as PlayerCodeTable[];

export type Row = Record<string, unknown>;

/** A bare field's value with each code in it passed through `to`; null and absent stay. */
function swapBare(value: unknown, to: (code: number) => number): unknown {
  if (Array.isArray(value)) return value.map((held) => swapBare(held, to));
  return typeof value === "number" ? to(value) : value;
}

/** A value with every `nestedKey` in it, however deep, passed through `to`. */
function swapNested(value: unknown, nestedKey: string, to: (code: number) => number): unknown {
  if (Array.isArray(value)) return value.map((held) => swapNested(held, nestedKey, to));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, held]) => [key, key === nestedKey && typeof held === "number" ? to(held) : swapNested(held, nestedKey, to)]),
  );
}

/** A row with each code `place` says it holds passed through `to`, `nestedKey` the key a nested
 *  code sits under: the players' list's and the clubs' (clubSwitchRows.ts) alike. */
export function swapPlaceCodes<R extends Row>(place: CodePlace, nestedKey: string, row: R, to: (code: number) => number): R {
  const swapped = (place.nested ? swapNested(row, nestedKey, to) : { ...row }) as Row;
  for (const field of place.fields ?? []) if (field in swapped) swapped[field] = swapBare(swapped[field], to);
  for (const [list, field] of Object.entries(place.inLists ?? {})) {
    const items = swapped[list];
    if (Array.isArray(items)) swapped[list] = items.map((item: Row) => (field in item ? { ...item, [field]: swapBare(item[field], to) } : item));
  }
  return swapped as R;
}

/** A row of `table` with each player code it holds passed through `to`. */
function swapCodes<R extends Row>(table: PlayerCodeTable, row: R, to: (code: number) => number): R {
  return swapPlaceCodes(PLAYER_CODE_PLACES[table], "playerCode", row, to);
}

/** Every player code a row of `table` holds, in the row's order. */
export function playerCodesOf(table: PlayerCodeTable, row: Row): number[] {
  const codes: number[] = [];
  swapCodes(table, row, (code) => {
    codes.push(code);
    return code;
  });
  return codes;
}

/** A row of `table` on Sportmonks' ids: each FPL code it holds swapped through `keys`, his
 *  Sportmonks id or, for a man no link places, his stand-in (`standInKeys`, savedPlayerCodes.ts;
 *  S20.37). A code `keys` lacks throws, never passes through, so no row is left half on FPL's codes. */
export function rowOnSportmonksIds<R extends Row>(table: PlayerCodeTable, row: R, keys: ReadonlyMap<number, number>): R {
  return swapCodes(table, row, (code) => {
    const id = keys.get(code);
    if (id === undefined) throw new Error(`FPL player code ${code} in ${table} has no Sportmonks link or stand-in`);
    return id;
  });
}
