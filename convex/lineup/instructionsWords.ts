// Team instructions in words (spec/05, Team instructions; #990): what each shape need asks for, the
// line a formation change leaves when it switches a pick, a save's refusal of a pair, and the Mail
// to a manager whose pick #1452 took off, and each instruction's points in numbers.

import type { Words } from "../mail/letterShape";
import { shownPositions } from "../positions/positionTables";
import { minutesWords, partsWords } from "../scoring/patchChanges";
import type { InstructionLine } from "../scoring/scoringSet";
import type { StoredScoringSet } from "../scoring/scoringSetShape";
import { figureWords, signedWords } from "../shared/numberWords";
import type { Instruction, ShapeNeed, Side, Switched } from "./instructions";
import { SLOT_POSITIONS, type SlotPosition } from "./pitch";

/** What each need asks of a formation, as "Park the bus needs …" ends. */
const NEEDS_WORDS: Record<ShapeNeed, string> = {
  anyShape: "any formation",
  oneUpTopNoWingers: "one up top and no wingers",
  wideOnBothFlanks: "wide players on both flanks",
  twoAtTheBack: "2 at the back",
  threeInARow: "3 or more in one row of midfield or attack",
  twoUpFront: "2 or more in attack and attacking midfield",
  backThreeOrFour: "3 or 4 at the back",
  fiveAtTheBack: "5 at the back",
};

/** The line under the toolbar after a formation change switched picks (spec/05: "Park the bus needs
 *  5 at the back: switched to Keep it tight early"); null when none switched. */
export function switchedWords(switched: readonly Switched[]): string | null {
  if (switched.length === 0) return null;
  return switched.map(({ from, to }) => `${from.name} needs ${NEEDS_WORDS[from.needs]}: switched to ${to.name}`).join(". ");
}

/** A pick #1452 took off a manager's line-up or one of his plans (highLineDropped.ts): its key and
 *  name, the default it switched to, and the plan's name, absent for his line-up. */
export interface LostInstruction {
  from: string;
  fromName: string;
  toName: string;
  plan?: string;
}

/** A manager's own line-up, as this Mail and league home's strip (src/home/words.ts) name it. */
export const YOUR_LINEUP = "Your line-up";

/** A Mail's last line when the app changed a manager's pick for him: this one's and the changed
 *  roles one (lineupWords.ts). */
export const PICK_ANOTHER = "Pick another on the Tactics tab if you'd rather.";

/** Why each pick #1452 took off went, by its key, after its name (spec/05 S05.37, S05.42). */
const WHY_LOST: Record<string, string> = {
  holdAHighLine: "is off until our match data includes offsides won.",
  pressHigh: `now needs ${NEEDS_WORDS.twoUpFront}.`,
};

/** The Mail to a manager whose line-up or plans lost a pick (spec/05 S05.48: "Mail says so, so he
 *  can pick another"). */
export function lostInstructionsLetter(lost: readonly LostInstruction[]): Words {
  const why = [...new Set(lost.flatMap(({ from, fromName }) => (WHY_LOST[from] === undefined ? [] : [`${fromName} ${WHY_LOST[from]}`])))];
  const switched = lost.map(({ fromName, toName, plan }) =>
    `${plan === undefined ? YOUR_LINEUP :`Your preset "${plan}"`} switched from ${fromName} to ${toName}, its formation's default.`,
  );
  return {
    subject: "Your team instructions changed",
    body: [...why, ...switched, PICK_ANOTHER].join(" "),
  };
}

/** Why a saved pair is refused: a key the league's set doesn't hold on that side, or one the
 *  lineup's shape blocks. */
export function pairRefusalWords(refusal: { side: Side; key: string; blockedBy?: ShapeNeed }, set: readonly Instruction[]): string {
  const name = set.find(({ key }) => key === refusal.key)?.name;
  if (refusal.blockedBy === undefined || name === undefined) return `That isn't one of this league's ${refusal.side} instructions.`;
  return `${name} needs ${NEEDS_WORDS[refusal.blockedBy]}, which this line-up's formation doesn't have.`;
}

/** One team instruction's points in numbers, as the scoring in force holds them (spec/05
 *  `S05.84`): each line it can gain a man and each it can cost him. */
export interface InstructionPoints {
  instruction: string;
  gains: string[];
  costs: string[];
  /** The same for one man, by his slot's position: what the instruction scores him, without saying
   *  whom ("Accurate passes +1 per 30"); a position it never scores is left out. */
  bySlot: { position: SlotPosition; lines: string[] }[];
}

/** One line of an instruction: "Accurate passes by GK, FB, CB, WB +1 per 30", "Yellow cards −2
 *  each", with its cap and its minutes where it has them. */
function pointsLineWords({ positions, stats, every, points, most, minMinutes }: InstructionLine, set: StoredScoringSet): string {
  return [
    `${partsWords(stats, set)}${positions === undefined ? "" : ` by ${shownPositions(positions)}`} ${signedWords(points)} ${every === 1 ? "each" : `per ${figureWords(every)}`}`,
    ...(most === undefined ? [] : [`up to ${figureWords(most)}`]),
    ...(minMinutes === undefined ? [] : [`if he plays ${minutesWords(minMinutes)}`]),
  ].join(", ");
}

/** Every instruction the scoring set scores, its gains and costs in words (spec/05 `S05.84`): what
 *  the Tactics tab's menus and Instructions panel show, read from the set, never typed. */
export const instructionPointsOf = (set: StoredScoringSet): InstructionPoints[] =>
  (set.instructions ?? []).map(({ instruction, lines }) => ({
    instruction,
    gains: lines.filter(({ points }) => points > 0).map((line) => pointsLineWords(line, set)),
    costs: lines.filter(({ points }) => points < 0).map((line) => pointsLineWords(line, set)),
    bySlot: SLOT_POSITIONS.map((position) => ({
      position,
      lines: lines
        .filter(({ positions }) => positions === undefined || positions.includes(position))
        .map((line) => pointsLineWords({ ...line, positions: undefined }, set)),
    })).filter((slot) => slot.lines.length > 0),
  }));
