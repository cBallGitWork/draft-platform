// What a goal, an assist, a card or an own goal moves on the commentary, with the admin's figures
// laid over the lines (spec/10, The commentary; spec/07 `S07.17`; #4633): a line he takes away moves
// no points its man didn't lose or earn, and one he sets by hand with no Sportmonks line behind it gets
// its own line, "~62' Romero: 1 red card", −3, at the match clock he set it, at the end of the match
// after full time (`S10.24`). Both are judged against the event lines on every read, never stored, so
// once Sportmonks sends the event itself the move shows once. Pure: vidiprinter.ts asks this.

import type { Doc } from "../_generated/dataModel";
import type { Cell } from "../lineup/pitch";
import { scoreMatch } from "../scoring/scoring";
import { categoryName, countedName } from "../scoring/categories";
import type { ScoringSet } from "../scoring/scoringSet";
import { CATALOGUE_STATS } from "../scoring/statCatalogue";
import { RED_CARDS, SECOND_YELLOWS, YELLOW_CARDS } from "../scoring/statKeys";
import { inTenths, type MatchStats } from "../scoring/values";
import { signedWords } from "../shared/numberWords";
import type { Line } from "../shared/lineNames";
import type { PlayerCode } from "../football/clubs/players";
import { EVENT_STATS } from "../stats/matchRecords";
import { instructionLines, type Moved } from "./instructionLines";
import type { PricedLine, VidiprinterMatch, VidiprinterPlayer } from "./vidiprinter";

/** A figure the admin set by hand for one man's stat in the match, and the match clock when he set it,
 *  none after full time (schema/matchStats.ts's matchStatEdits). */
export type HandSetFigure = Pick<Doc<"matchStatEdits">, "playerCode" | "stat" | "value" | "minute">;

/** One man's count of one stat, as a match's lines and steps tally them. */
export const tallyKey = (playerCode: PlayerCode, stat: string) => `${playerCode}/${stat}`;

/** Each man's hand-set figure by `tallyKey`: what his lines of that stat are shown up to. */
export const handSetCounts = (figures: readonly HandSetFigure[]): ReadonlyMap<string, number> =>
  new Map(figures.map(({ playerCode, stat, value }) => [tallyKey(playerCode, stat), value]));

/** The stats a card line moves, the sending-off for a second yellow among them. */
const CARD_STATS: readonly string[] = [YELLOW_CARDS, RED_CARDS, SECOND_YELLOWS];

/** The stats with lines of their own, which a figure set by hand needs one of where they fall short. */
const LINED_STATS: ReadonlySet<string> = new Set(Object.values(EVENT_STATS));

/** An event line's man's record before and after it moves his `stat`, its count as the lines so far
 *  (`counted`, this one in) have shown it, never past the admin's figure (`held`). A card line's
 *  cards are all as the lines show them, never his whole match's: a second yellow's line then costs
 *  the red less the first yellow's line, −1 then −2 under the first set, −3 in all (spec/14 `S14.27`). */
export function eventMove(
  stats: MatchStats,
  code: PlayerCode,
  stat: string,
  sentOff: boolean,
  counted: ReadonlyMap<string, number>,
  held: ReadonlyMap<string, number>,
): Moved {
  const shown = (each: string, less = 0) => {
    const lines = (counted.get(tallyKey(code, each)) ?? 0) - less;
    const figure = held.get(tallyKey(code, each));
    return figure === undefined ? lines : Math.min(lines, figure);
  };
  if (!CARD_STATS.includes(stat)) return { before: { ...stats, [stat]: shown(stat, 1) }, after: { ...stats, [stat]: shown(stat) } };
  const after = { ...stats, ...Object.fromEntries(CARD_STATS.map((card) => [card, shown(card)])) };
  return { before: { ...after, [stat]: shown(stat, 1), ...(sentOff && { [SECOND_YELLOWS]: shown(SECOND_YELLOWS, 1) }) }, after };
}

/** A line for each figure the admin set above what the match's lines show of it (`counted`, every
 *  line in), priced for the men it is priced for from that count to his figure, with each team
 *  instruction it moves just above it; at his clock, or at the end of the match where it has none. */
export function handSetLines(
  { fixtureCode, handSet = [] }: Pick<VidiprinterMatch, "fixtureCode" | "handSet">,
  players: ReadonlyMap<PlayerCode, VidiprinterPlayer>,
  set: ScoringSet,
  counted: ReadonlyMap<string, number>,
): { line: PricedLine; minute: number | null; fullTime: boolean }[] {
  return handSet.flatMap(({ playerCode, stat, value, minute }) => {
    const shown = counted.get(tallyKey(playerCode, stat)) ?? 0;
    const player = players.get(playerCode);
    const stats = player?.inMatch.get(fixtureCode)?.stats ?? null;
    if (!LINED_STATS.has(stat) || value <= shown || player === undefined || stats === null) return [];
    const when = minute === undefined ? "" : `~${minute}' `;
    const key = `${fixtureCode}:hand:${playerCode}:${stat}`;
    const moved = { before: { ...stats, [stat]: shown }, after: { ...stats, [stat]: value } };
    const points = inTenths(totalOf(moved.after, player, set) - totalOf(moved.before, player, set));
    const line: PricedLine = {
      key,
      text: `${when}${player.name}: ${value} ${statWords(stat, value, set)}`,
      points: worth([{ name: player.name, points }], 1),
      priced: { fixtureCode, about: [playerCode], moves: [{ playerCode, points }] },
    };
    const instructed = instructionLines(moved, { key, when, fixtureCode, playerCode }, player, set);
    return [...instructed, ...(points === 0 ? [] : [line])].map((each) => ({ line: each, minute: minute ?? null, fullTime: minute === undefined }));
  });
}

/** Where the commentary prices him: his cell, or his line in a classic league. */
export const pricedAt = ({ cell, line }: VidiprinterPlayer): Cell | Line => line ?? cell;

/** His match's total with this record, where he is priced and in his role, which classic's set
 *  scores none of (spec/22 `S22.8`). */
export function totalOf(stats: MatchStats, player: VidiprinterPlayer, set: ScoringSet): number {
  return scoreMatch(stats, set, pricedAt(player), player.role).total ?? 0;
}

/** "+4" for a line naming one man; "Saka +4, Ødegaard +3" for one naming more. */
export function worth(moves: readonly { name: string; points: number }[], named: number): string | null {
  if (moves.length === 0) return null;
  if (named === 1) return signedWords(moves[0].points);
  return moves.map((move) => `${move.name} ${signedWords(move.points)}`).join(", ");
}

/** `count` of a stat as a threshold line says it: its name, lower-cased, an own stat's from the set. */
export function statWords(stat: string, count: number, set: ScoringSet): string {
  if (!CATALOGUE_STATS.has(stat) && !set.ownStats?.some((own) => own.stat === stat)) {
    throw new Error(`no stat ${JSON.stringify(stat)} in the catalogue or the set's own stats`);
  }
  return countedName(categoryName(stat, set.ownStats), count).toLowerCase();
}
