// The signing and handover tests' shared setup (tests/convex/lineup/signedIn*.test.ts): the 4-4-2's
// slots by name, and the players a pure swap is judged by (convex/shared/signedIn.ts `SigningPlayers`).
// SAKA and RICE play centre midfield only here, as does the bench, unless a test says otherwise.
// One object, so its short names don't clash with other test files' own.

import type { Lineup, LineupMode, PlayerPositions } from "../../../convex/lineup/lineup";
import { heldCell } from "../../../convex/lineup/pitch";
import type { Position } from "../../../convex/positions/positionTables";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import type { Line } from "../../../convex/shared/lineNames";
import type { SigningPlayers } from "../../../convex/shared/signedIn";
import { openLimits } from "./lineup.harness";
import { FOUR_FOUR_TWO, RICE, SAKA, SQUAD, STARTER_POSITIONS } from "./lineupSquad.harness";

const inArea = (area: string) => FOUR_FOUR_TWO.starters.filter((starter) => starter.area === area);
const withoutRoles = (starters: Lineup["starters"]) => starters.map(({ playerCode, area, lane }) => ({ playerCode, area, lane }));
const CM: Position[] = ["CM"];
const noStars = () => [];
/** Every starter on his slot's positions, the bench and the men signed in centre midfield but as `changed` says. */
const positionsWith = (changed: [number, Position[]][] = []): PlayerPositions =>
  new Map([...STARTER_POSITIONS, ...[...FOUR_FOUR_TWO.bench, SAKA, RICE].map((code): [number, Position[]] => [code, CM]), ...changed]);
/** A normal league's, with `injured` the men who have the red cross. */
const normal = (positions = positionsWith(), inSquad: readonly number[] = [...SQUAD, SAKA, RICE], injured: readonly number[] = []): SigningPlayers => ({
  positions,
  rules: openLimits(),
  ratingsOf: noStars,
  inSquad: new Set(inSquad),
  injured: new Set(injured),
});
const LINES: Record<string, Line> = { goalkeeper: "GK", defence: "DEF", midfield: "CM", attack: "FWD" };
const [firstSub, secondSub, thirdSub] = FOUR_FOUR_TWO.bench;

export const signings = {
  centreMid: inArea("midfield").find(({ lane }) => lane.endsWith("entre"))!,
  keeper: inArea("goalkeeper")[0],
  leftBack: inArea("defence")[0],
  striker: inArea("attack")[0],
  firstSub,
  secondSub,
  thirdSub,
  withoutRoles,
  codesOf: (starters: Lineup["starters"]) => starters.map(({ playerCode }) => playerCode),
  /** The 4-4-2's slots with `signed` where `dropped` stood. */
  swappedIn: (signed: number, dropped: number) =>
    withoutRoles(FOUR_FOUR_TWO.starters).map((starter) => (starter.playerCode === dropped ? { ...starter, playerCode: signed } : starter)),
  /** The 4-4-2 as a saved row holds it. */
  ELEVEN: { starters: FOUR_FOUR_TWO.starters.map(({ playerCode, ...cell }) => ({ playerCode, ...heldCell(cell) })), bench: [...FOUR_FOUR_TWO.bench] },
  positionsWith,
  normal,
  /** The squad once `departed` have left and `arrived` joined, in that order. */
  squadAfter: (departed: readonly number[], arrived: readonly number[] = []) => [...SQUAD.filter((code) => !departed.includes(code)), ...arrived],
  /** A classic league's: each starter on his area's line, the bench and SAKA as given. */
  classic: (signedLine: Line | null, benchLines: Line[], inSquad?: readonly number[], injured?: readonly number[]): SigningPlayers => {
    const lines = new Map<number, Line | null>([
      ...FOUR_FOUR_TWO.starters.map(({ playerCode, area }): [number, Line] => [playerCode, LINES[area]]),
      ...FOUR_FOUR_TWO.bench.map((code, index): [number, Line] => [code, benchLines[index] ?? "CM"]),
      [SAKA, signedLine],
      [RICE, "CM"],
    ]);
    const mode: LineupMode = { classic: true, lines, lineLimits: lineLimitsOf({}) };
    return { ...normal(new Map(), inSquad, injured), rules: { ...openLimits(), mode } };
  },
};
