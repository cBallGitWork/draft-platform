// The admin's ranking file read and checked (spec/04, The queue and the ranking; #1093): a CSV of
// `player,rank` (or `player;rank`, S04.23), one player a line, `player` his Sportmonks player id,
// not FPL's code (S04.8; Craig, 9 Nov 2026, on #1196). No two lines may share a player or a rank;
// gaps between ranks are fine, as auto-pick needs only the order. The file of every player the
// admin downloads (S04.40) uploads as it is: its first line names its columns, his name and club
// among them, and a line with no rank typed is left out. Pure: whether each id is a player the site
// holds is draftRanking.ts's check.

/** One line of the file, read: the player's Sportmonks id and his rank. */
export type RankedLine = { line: number; player: number; rank: number };

/** A line the file can't be stored with, and why, in the words the admin is shown. */
export type RankingProblem = { line: number; words: string };

/** Why a line is bad, in the words the admin is shown beside its number: a row, as a spreadsheet
 *  numbers it. */
export const rankingProblems = {
  notTwoColumns: "Needs a player and a rank, split by a comma or semicolon.",
  notTheColumns: "Doesn't match the columns in the first row.",
  badPlayer: (player: string) => `"${player}" isn't a Sportmonks player id.`,
  badRank: (rank: string) => `Rank "${rank}" isn't a whole number, 1 or more.`,
  samePlayer: (player: number, line: number) => `Player ${player} is also in row ${line}.`,
  sameRank: (rank: number, line: number) => `Rank ${rank} is also in row ${line}.`,
  unknownPlayer: (player: number) => `No player has Sportmonks id ${player}.`,
};

/** The columns of the file of every player (S04.40): his id, name and club, and his rank to type. */
const PLAYERS_FILE_COLUMNS = ["player", "name", "club", "rank"] as const;

/** One player in the file of every player. */
export type PlayerToRank = { player: number; name: string; club: string };

/** A value as a CSV holds it: in quotes, its own quotes doubled, when it holds a separator or a
 *  quote, so a name like "Son, Heung-min" stays one value. */
const csvValue = (text: string) => (/[",;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);

/** Excel's byte-order mark, which it writes at the start of a CSV it saves as UTF-8 (S04.23). */
export const BYTE_ORDER_MARK = String.fromCharCode(0xfeff);

/** The file of every player for the admin to type the ranks into (S04.40): the columns' names, then
 *  a line a player, his rank empty. It starts with the byte-order mark, so Excel reads a name like
 *  Ødegaard right, and uploads as it is. */
export function writePlayersFile(players: readonly PlayerToRank[]): string {
  const lines = players.map(({ player, name, club }) => [String(player), name, club, ""].map(csvValue).join(","));
  return BYTE_ORDER_MARK + [PLAYERS_FILE_COLUMNS.join(","), ...lines].map((line) => `${line}\r\n`).join("");
}

/** Digits a number holds exactly: past 2^53 two different ranks could read as the same. */
const isWhole = (text: string) => /^\d+$/.test(text) && Number.isSafeInteger(Number(text));

/** What divides a line's values: ";" when the whole file uses it outside quotes, as Excel saves a
 *  CSV where the decimal point is a comma, otherwise "," (S04.23). */
function separatorOf(text: string): string {
  const unquoted = text.replace(/"[^"]*"/g, "");
  return unquoted.includes(",") || !unquoted.includes(";") ? "," : ";";
}

/** A line's values, each trimmed: a value in quotes may hold the separator, and "" in it is one
 *  quote. */
function valuesOf(raw: string, separator: string): string[] {
  const values: string[] = [];
  let value = "";
  let quoted = false;
  for (let at = 0; at < raw.length; at++) {
    const char = raw[at];
    if (quoted && char === '"' && raw[at + 1] === '"') {
      value += '"';
      at++;
    } else if (char === '"') quoted = !quoted;
    else if (char === separator && !quoted) {
      values.push(value.trim());
      value = "";
    } else value += char;
  }
  values.push(value.trim());
  return values;
}

/** Where a line holds its player and its rank, and how many values it has. */
type Columns = { count: number; player: number; rank: number };

/** The plain file's: a player and a rank. */
const PLAIN_COLUMNS: Columns = { count: 2, player: 0, rank: 1 };

/** The columns a first line names, as a spreadsheet writes it: a player and a rank among them, in
 *  any order; null for a line that doesn't name them. */
function headerOf(fields: string[]): Columns | null {
  const names = fields.map((field) => field.toLowerCase());
  const player = names.indexOf("player");
  const rank = names.indexOf("rank");
  return player < 0 || rank < 0 ? null : { count: fields.length, player, rank };
}

/** The file's lines, each read or its problem, numbered from 1 as a spreadsheet numbers them. A
 *  byte-order mark at the start is ignored, and ";" divides the values when the whole file uses it
 *  (S04.23). Blank lines, and a spreadsheet's empty rows (a lone separator), are passed over, and a
 *  first line naming the columns is the header: past it, columns besides the player and the rank
 *  are passed over too. A line with no rank typed leaves its player out (S04.40). */
export function readRankingFile(text: string): { ranked: RankedLine[]; problems: RankingProblem[] } {
  const ranked: RankedLine[] = [];
  const problems: RankingProblem[] = [];
  const lineOfPlayer = new Map<number, number>();
  const lineOfRank = new Map<number, number>();
  const body = text.startsWith(BYTE_ORDER_MARK) ? text.slice(BYTE_ORDER_MARK.length) : text;
  const separator = separatorOf(body);
  const filled = body
    .split(/\r?\n/)
    .map((raw, index) => ({ line: index + 1, fields: valuesOf(raw, separator) }))
    .filter(({ fields }) => fields.join("") !== "");
  const header = filled.length > 0 ? headerOf(filled[0].fields) : null;
  if (header !== null) filled.shift();
  const columns = header ?? PLAIN_COLUMNS;
  for (const { line, fields } of filled) {
    const problem = (words: string) => problems.push({ line, words });
    if (fields.length !== columns.count) {
      problem(header === null ? rankingProblems.notTwoColumns : rankingProblems.notTheColumns);
      continue;
    }
    const playerText = fields[columns.player];
    const rankText = fields[columns.rank];
    if (rankText === "") continue;
    const playerOk = isWhole(playerText);
    const rankOk = isWhole(rankText) && Number(rankText) >= 1;
    if (!playerOk) problem(rankingProblems.badPlayer(playerText));
    if (!rankOk) problem(rankingProblems.badRank(rankText));
    if (!playerOk || !rankOk) continue;
    const player = Number(playerText);
    const rank = Number(rankText);
    const playerLine = lineOfPlayer.get(player);
    const rankLine = lineOfRank.get(rank);
    if (playerLine !== undefined) problem(rankingProblems.samePlayer(player, playerLine));
    if (rankLine !== undefined) problem(rankingProblems.sameRank(rank, rankLine));
    if (playerLine !== undefined || rankLine !== undefined) continue;
    lineOfPlayer.set(player, line);
    lineOfRank.set(rank, line);
    ranked.push({ line, player, rank });
  }
  return { ranked, problems };
}
