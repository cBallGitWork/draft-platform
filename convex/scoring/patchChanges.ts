import { instructionName } from "../lineup/instructions";
import { roleName } from "../lineup/roles";
import { AREA_OF_POSITION, SLOT_POSITIONS, type SlotPosition } from "../lineup/pitch";
import { shownPositions } from "../positions/positionTables";
import type { StoredScoringSet } from "./scoringSetShape";
import { categoryName } from "./categories";
import { priceFor, type Priced } from "./priced";
import type { Band, InstructionLine, PointsLimit, RoleSide } from "./scoringSet";
import type { WeighedStat } from "./values";
import { groupedBy, keyedByCount } from "../shared/groupedBy";
import { sortedJson } from "../shared/sortedJson";
import { figureWords, MINUS_SIGN, signedWords } from "../shared/numberWords";

// What changed between two versions of the site's scoring set (spec/14, Changes and corrections:
// the patch notes list every version's changes; #356), worked out from the stored sets, never typed
// by hand: one line a change, in the words the patch notes and the patch's Mail letter say, in one
// place for Craig to change. A rule is compared position by position, so a value set by area that
// becomes one for all names only the positions whose points moved. The notes and the letter are
// the site's, read by every league, so they list every line; what one league plays changes is the
// same lines between its played sets (rules/gameMode.ts's `playedSet`), roles and instructions
// apart (#1582).

/** What the notes and the letter say for a version with no change to list: only reordering the
 *  categories makes one. */
export const NOTHING_SCORES_DIFFERENTLY = "Nothing scores differently.";

type Rule = StoredScoringSet["rules"][number];
type OwnStat = NonNullable<StoredScoringSet["ownStats"]>[number];
type PositionWords = ReadonlyMap<SlotPosition, string>;

/** An optional setting not set, such as no points limit. */
const NONE = "none";

/** What a priced setting gives each position, as words; an optional one not set is NONE. */
function wordsByPosition<Value>(priced: Priced<Value> | undefined, words: (value: Value) => string): PositionWords {
  return new Map(SLOT_POSITIONS.map((position) => [position, priced === undefined ? NONE : words(priceFor(priced, AREA_OF_POSITION[position], position))]));
}

/** A set of bands in words: "1 at 1+, 2 at 60+". */
export const bandWords = (bands: readonly Band[]) =>
  bands.length === 0 ? "nothing" : bands.map((band) => `${figureWords(band.points)} at ${band.atLeast}+`).join(", ");

/** A rule's points for each position: "3", "1 per 3", "1 at 1+, 2 at 60+". */
function valueWords(rule: Rule): PositionWords {
  switch (rule.shape) {
    case "perAction":
      return wordsByPosition(rule.values, figureWords);
    case "perCount":
      return wordsByPosition(rule.values, ({ points, every }) => `${figureWords(points)} per ${every}`);
    case "bands":
      return wordsByPosition<readonly Band[]>(rule.values, bandWords);
  }
}

function limitWords({ max, min }: PointsLimit): string {
  const ends = [
    ...(max === null ? [] : [`at most ${figureWords(max)}`]),
    ...(min === null ? [] : [`at least ${figureWords(min)}`]),
  ];
  return ends.length === 0 ? NONE : ends.join(", ");
}
export const minutesWords = (minutes: number) => `${minutes} minutes`;

/** Positions' words grouped where alike: "5" when every position says the same, else each group,
 *  "GK: 10; FB, CB: 6". Only the positions given are named. */
function grouped(words: ReadonlyArray<readonly [SlotPosition, string]>): string {
  const alike = groupedBy(words, ([, said]) => said);
  const groups = new Map([...alike].map(([said, each]) => [said, each.map(([position]) => position)]));
  if (groups.size === 1 && words.length === SLOT_POSITIONS.length) return [...groups.keys()][0];
  return [...groups].map(([said, positions]) => `${shownPositions(positions)}: ${said}`).join("; ");
}

/** One setting's change across the positions: "5 → 6" when every position moved alike, else each
 *  group of positions that moved alike, "GK, CB: 6 → 7; ST: 4 → 5". Null when none moved. */
function settingChange(before: PositionWords, after: PositionWords): string | null {
  const moved = SLOT_POSITIONS.filter((position) => before.get(position) !== after.get(position));
  if (moved.length === 0) return null;
  return grouped(moved.map((position) => [position, `${before.get(position)} → ${after.get(position)}`] as const));
}

/** What follows a rule's values; one per so many says it already ("1 per 2"). */
const SHAPE_WORDS: Record<Rule["shape"], string> = { perAction: " per action", perCount: "", bands: " in bands" };

/** A whole rule, as a category newly scored or newly shaped is described: "3 per action". */
function ruleWords(rule: Rule): string {
  const stacking = rule.shape === "bands" && rule.stack ? ", every band reached counting" : "";
  return `${grouped([...valueWords(rule)])}${SHAPE_WORDS[rule.shape]}${stacking}`;
}

/** The lines saying how one category's rule changed, each naming it. */
function ruleChanges(name: string, before: Rule, after: Rule): string[] {
  if (before.shape !== after.shape) return [`${name}: now worth ${ruleWords(after)}`];
  const lines: string[] = [];
  const values = settingChange(valueWords(before), valueWords(after));
  if (values) lines.push(`${name}: ${values}`);
  if (before.shape === "bands" && after.shape === "bands" && before.stack !== after.stack) {
    lines.push(`${name}: ${after.stack ? "every band reached now counts" : "only the highest band reached now counts"}`);
  }
  const limit = settingChange(wordsByPosition(before.limit, limitWords), wordsByPosition(after.limit, limitWords));
  if (limit) lines.push(`${name}, points limit: ${limit}`);
  const minutes = settingChange(wordsByPosition(before.minMinutes, minutesWords), wordsByPosition(after.minMinutes, minutesWords));
  if (minutes) lines.push(`${name}, earned only after: ${minutes}`);
  return lines;
}

/** "Tackles + 0.5 × Clearances − Shots on target". */
export function ownStatParts(parts: OwnStat["parts"]): string {
  return parts
    .map(({ stat, weight }, index) => {
      const sign = weight < 0 ? `${MINUS_SIGN} ` : index === 0 ? "" : "+ ";
      const size = Math.abs(weight) === 1 ? "" : `${Math.abs(weight)} × `;
      return `${sign}${size}${categoryName(stat)}`;
    })
    .join(" ");
}
const ownStatWords = (own: OwnStat) => `${own.name} (${own.shortCode}) = ${ownStatParts(own.parts)}`;

function ownStatChanges(before: readonly OwnStat[], after: readonly OwnStat[]): string[] {
  const lines: string[] = [];
  for (const own of after) {
    const was = before.find((each) => each.stat === own.stat);
    if (was === undefined) lines.push(`New own stat: ${ownStatWords(own)}`);
    else if (ownStatWords(was) !== ownStatWords(own)) lines.push(`Own stat ${was.name} (${was.shortCode}) is now ${ownStatWords(own)}`);
  }
  for (const own of before) if (!after.some((each) => each.stat === own.stat)) lines.push(`Own stat removed: ${own.name} (${own.shortCode})`);
  return lines;
}

/** Each rule by its category, a second rule for one category told apart by its count. */
const rulesByKey = (rules: readonly Rule[]) => keyedByCount(rules, (rule) => rule.stat);

/** Every change from `before` to `after`, one line each: the rules in the new set's order, those
 *  no longer scored, whole points, own stats, roles, team instructions, then the roles' runs. None
 *  when the two score and run alike. */
export function scoringChanges(before: StoredScoringSet, after: StoredScoringSet): string[] {
  const beforeRules = rulesByKey(before.rules);
  const afterRules = rulesByKey(after.rules);
  const lines: string[] = [];
  for (const [key, rule] of afterRules) {
    const was = beforeRules.get(key);
    const name = categoryName(rule.stat, after.ownStats);
    lines.push(...(was === undefined ? [`${name}: newly scored, ${ruleWords(rule)}`] : ruleChanges(name, was, rule)));
  }
  for (const [key, rule] of beforeRules) if (!afterRules.has(key)) lines.push(`${categoryName(rule.stat, before.ownStats)}: no longer scored`);
  if (before.wholePointsOnly !== after.wholePointsOnly) lines.push(after.wholePointsOnly ? "Points are now whole only" : "Points can now be fractions");
  lines.push(...ownStatChanges(before.ownStats ?? [], after.ownStats ?? []));
  lines.push(...roleChanges(before, after));
  lines.push(...instructionChanges(before, after));
  lines.push(...runChanges(before, after));
  return lines;
}

/** One line for each of the `keys`, each once in the order first named, whose words before and
 *  after the change differ. */
function changedLines<Key>(keys: readonly Key[], beforeAndAfter: (key: Key) => [string, string], lineOf: (key: Key, was: string, now: string) => string): string[] {
  return [...new Set(keys)].flatMap((key) => {
    const [was, now] = beforeAndAfter(key);
    return was === now ? [] : [lineOf(key, was, now)];
  });
}

/** A role's or an instruction's changed line: what it scores now, or that it no longer does. */
const scoredNow = (name: string, now: string) => `${name}: ${now === "" ? "no longer scored" : `now ${now}`}`;

/** One line for each role whose run on the pitch changed (spec/05 Runs, `S05.8`): that it has one
 *  now, holds his place now, or that its run changes. */
function runChanges(before: StoredScoringSet, after: StoredScoringSet): string[] {
  const pathOf = (set: StoredScoringSet, role: string) => sortedJson((set.runs ?? []).find((each) => each.role === role)?.path ?? null);
  const change = (was: string, now: string) =>
    was === "null" ? "now makes a run on the pitch" : now === "null" ? "now holds his place on the pitch" : "his run on the pitch changes";
  const roles = [...(before.runs ?? []), ...(after.runs ?? [])].map(({ role }) => role);
  return changedLines(roles, (role) => [pathOf(before, role), pathOf(after, role)], (role, was, now) => `${roleName(role)}: ${change(was, now)}`);
}

/** Weighed stats added up, as a role's side and an instruction's line count them: "2 × Goals in
 *  box + Shots on target in box". */
export const partsWords = (parts: readonly WeighedStat[], set: StoredScoringSet) =>
  parts.map(({ stat, weight }) => `${weight === 1 ? "" : `${figureWords(weight)} × `}${categoryName(stat, set.ownStats)}`).join(" + ");

/** One line for each role whose scoring changed, named as managers say it, each side's bars and
 *  mix (spec/05 Roles): "Poacher: now +1 at 2, +2 at 3, +3 at 4 of 2 × Goals in box + Shots on
 *  target in box; −1 at 1, −2 at 4, −3 at 7 of Big chances missed", or that it no longer scores. */
function roleChanges(before: StoredScoringSet, after: StoredScoringSet): string[] {
  const words = (set: StoredScoringSet, role: string) => {
    const scoring = (set.roles ?? []).find((each) => each.role === role);
    if (scoring === undefined) return "";
    const side = ({ parts, bars }: RoleSide, sign: 1 | -1) =>
      `${bars.map((bar, index) => `${signedWords(sign * (index + 1))} at ${figureWords(bar)}`).join(", ")} of ${partsWords(parts, set)}`;
    return `${side(scoring.bonus, 1)}; ${side(scoring.cost, -1)}`;
  };
  const roles = [...(before.roles ?? []), ...(after.roles ?? [])].map(({ role }) => role);
  return changedLines(roles, (role) => [words(before, role), words(after, role)], (role, _was, now) => scoredNow(roleName(role), now));
}

/** One line for each team instruction whose scoring changed, each of its lines in words (spec/05
 *  Team instructions): "Park the bus: now +1 per 1 of Clean sheets (GK, FB, CB, WB), after 60
 *  minutes; −1 per 2 of Goals conceded, up to 3", or that it no longer scores. */
function instructionChanges(before: StoredScoringSet, after: StoredScoringSet): string[] {
  const line = (set: StoredScoringSet, { positions, stats, every, points, most, minMinutes }: InstructionLine) =>
    [
      `${signedWords(points)} per ${figureWords(every)} of ${partsWords(stats, set)}${positions === undefined ? "" : ` (${shownPositions(positions)})`}`,
      ...(most === undefined ? [] : [`up to ${figureWords(most)}`]),
      ...(minMinutes === undefined ? [] : [`after ${minutesWords(minMinutes)}`]),
    ].join(", ");
  const words = (set: StoredScoringSet, instruction: string) => {
    const scoring = (set.instructions ?? []).find((each) => each.instruction === instruction);
    return scoring === undefined ? "" : scoring.lines.map((each) => line(set, each)).join("; ");
  };
  const instructions = [...(before.instructions ?? []), ...(after.instructions ?? [])].map(({ instruction }) => instruction);
  return changedLines(instructions, (each) => [words(before, each), words(after, each)], (each, _was, now) => scoredNow(instructionName(each), now));
}
