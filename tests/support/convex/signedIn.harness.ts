// The signing and handover tests' shared setup (tests/convex/lineup/signedIn*.test.ts): the 4-4-2's
// slots by name, and the players a pure swap is judged by (convex/shared/signedIn.ts `SigningPlayers`).
// SAKA and RICE play centre midfield only here, as does the bench, unless a test says otherwise.

import type { Lineup, LineupMode, PlayerPositions } from "../../../convex/lineup/lineup";
import { heldCell } from "../../../convex/lineup/pitch";
import type { Position } from "../../../convex/positions/positionTables";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import type { Line } from "../../../convex/shared/lineNames";
import type { SigningPlayers } from "../../../convex/shared/signedIn";
import { openLimits } from "./lineup.harness";
import { FOUR_FOUR_TWO, RICE, SAKA, SQUAD, STARTER_POSITIONS } from "./lineupSquad.harness";

const inArea = (area: string) => FOUR_FOUR_TWO.starters.filter((starter) => starter.area === area);
export const centreMid = inArea("midfield").find(({ lane }) => lane.endsWith("entre"))!;
export const [keeper] = inArea("goalkeeper");
export const [leftBack] = inArea("defence");
export const [striker] = inArea("attack");
export const [firstSub, secondSub, thirdSub] = FOUR_FOUR_TWO.bench;
export const withoutRoles = (starters: Lineup["starters"]) => starters.map(({ playerCode, area, lane }) => ({ playerCode, area, lane }));
export const codesOf = (starters: Lineup["starters"]) => starters.map(({ playerCode }) => playerCode);
/** The 4-4-2's slots with `signed` where `dropped` stood. */
export const swappedIn = (signed: number, dropped: number) =>
  withoutRoles(FOUR_FOUR_TWO.starters).map((starter) => (starter.playerCode === dropped ? { ...starter, playerCode: signed } : starter));

const CM: Position[] = ["CM"];
const noStars = () => [];
/** The 4-4-2 as a saved row holds it. */
export const ELEVEN = { starters: FOUR_FOUR_TWO.starters.map(({ playerCode, ...cell }) => ({ playerCode, ...heldCell(cell) })), bench: [...FOUR_FOUR_TWO.bench] };
/** Every starter on his slot's positions, the bench and the men signed in centre midfield but as `changed` says. */
export const positionsWith = (changed: [number, Position[]][] = []): PlayerPositions =>
  new Map([...STARTER_POSITIONS, ...[...FOUR_FOUR_TWO.bench, SAKA, RICE].map((code): [number, Position[]] => [code, CM]), ...changed]);
/** A normal league's, with `injured` the men who have the red cross. */
export const normal = (positions = positionsWith(), inSquad: readonly number[] = [...SQUAD, SAKA, RICE], injured: readonly number[] = []): SigningPlayers => ({
  positions,
  rules: openLimits(),
  ratingsOf: noStars,
  inSquad: new Set(inSquad),
  injured: new Set(injured),
});
/** The squad once `departed` have left and `arrived` joined, in that order. */
export const squadAfter = (departed: readonly number[], arrived: readonly number[] = []) => [...SQUAD.filter((code) => !departed.includes(code)), ...arrived];
const LINES: Record<string, Line> = { goalkeeper: "GK", defence: "DEF", midfield: "CM", attack: "FWD" };
/** A classic league's: each starter on his area's line, the bench and SAKA as given. */
export const classic = (signedLine: Line | null, benchLines: Line[], inSquad?: readonly number[], injured?: readonly number[]): SigningPlayers => {
  const lines = new Map<number, Line | null>([
    ...FOUR_FOUR_TWO.starters.map(({ playerCode, area }): [number, Line] => [playerCode, LINES[area]]),
    ...FOUR_FOUR_TWO.bench.map((code, index): [number, Line] => [code, benchLines[index] ?? "CM"]),
    [SAKA, signedLine],
    [RICE, "CM"],
  ]);
  const mode: LineupMode = { classic: true, lines, lineLimits: lineLimitsOf({}) };
  return { ...normal(new Map(), inSquad, injured), rules: { ...openLimits(), mode } };
};
