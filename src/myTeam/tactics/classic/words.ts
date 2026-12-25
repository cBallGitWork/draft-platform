// What a classic league's Tactics tab says (spec/22), in one place for Craig to change; what it
// shares with every league's is ../words.ts. On screen a line is his position (S22.22).

import type { AreaLimit } from "../../../../convex/lineup/lineup";
import { DEFENDER_STAT, MIDFIELD_STAT } from "../../../../convex/scoring/classicScoring";
import {
  ASSISTS,
  CLEAN_SHEETS,
  GOALS,
  GOALS_CONCEDED,
  MINUTES_STAT,
  OWN_GOALS,
  PENALTIES_MISSED,
  PENALTIES_SAVED,
  RED_CARDS,
  SAVES,
  YELLOW_CARDS,
} from "../../../../convex/scoring/statKeys";
import type { Line } from "../../../../convex/shared/lineNames";
import { matchEventWords, noPositionWords, statNames } from "../../../shared/words";
import type { ClassicRefusal } from "./classicMoves";

/** The strip under the tabs: each position's count on the pitch against its limits (S22.9). */
export const positionsStripLabel = "Positions";
export const limitWords = ({ minimum, maximum }: AreaLimit) => (minimum === maximum ? `(${minimum})` : `(${minimum} to ${maximum})`);

/** The toolbar over a classic league's pitch, for screen readers. */
export const classicToolbarLabel = "Positions and Undo";
/** Beside the bench's title: what its order is for (S22.11). */
export const benchOrderWords = "auto-sub order";

/** A man with no position yet can't come on (S22.21). */
const staysOnBenchWords = (name: string) => `${name} has no position yet, so he stays on the bench.`;
/** For screen readers, with a player in hand. */
export const classicMovingHintWords = (name: string, line: Line | null) =>
  line === null ? staysOnBenchWords(name) : `${name} (${line}) chosen. Pick the player to swap him with. Escape puts him back.`;
/** A man on the pitch, for screen readers: what his block shows, then his position. */
export const classicOnPitchLabel = (shown: string, line: Line | null) => `${shown}, ${line ?? noPositionWords}`;
/** One the player in hand can't come on for, or go off for. */
export const cantSwapLabel = (shown: string, name: string) => `${shown}, can't swap with ${name}`;
/** An empty place the player in hand can take, with the eleven a man short. */
export const bringOnLabel = (name: string) => `Bring on ${name}`;

/** Why a swap was refused, in the strip: "Haaland can't come off for Mbeumo: FWD needs at least 1." */
export function classicRefusalWords(refusal: ClassicRefusal, on: string, off: string | null): string {
  switch (refusal.kind) {
    case "noLine":
      return staysOnBenchWords(on);
    case "tooFew":
      return `${off === null ? `${on} can't come on` : `${off} can't come off for ${on}`}: ${refusal.line} needs at least ${refusal.limit}.`;
    case "tooMany":
      return `${on} can't come on${off === null ? "" : ` for ${off}`}: ${refusal.line} allows at most ${refusal.limit}.`;
  }
}

export const scoringPointsHead = "Points";
/** The panel's scoring, by his position's row (S22.19). */
export const scoresAsHead = (line: Line) => `Scores as ${line}`;
const SCORED: Record<string, string> = {
  [MINUTES_STAT]: "Appearance",
  [GOALS]: matchEventWords.goal,
  [ASSISTS]: matchEventWords.assist,
  [CLEAN_SHEETS]: matchEventWords.cleanSheet,
  [GOALS_CONCEDED]: statNames.goalsConceded,
  [MIDFIELD_STAT]: "Defensive actions",
  [DEFENDER_STAT]: "Defensive actions",
  [SAVES]: "Saves",
  [YELLOW_CARDS]: matchEventWords.yellowCard,
  [RED_CARDS]: matchEventWords.redCard,
  [OWN_GOALS]: matchEventWords.ownGoal,
  [PENALTIES_MISSED]: "Penalty missed",
  [PENALTIES_SAVED]: "Penalty saved",
};
export function scoredWords(stat: string): string {
  if (!Object.hasOwn(SCORED, stat)) throw new Error(`Classic scoring's ${stat} has no words on the player panel`);
  return SCORED[stat]!;
}
export const atMinutesWords = (label: string, minutes: number) => `${label}, ${minutes} min`;
export const perCountWords = (label: string, every: number) => `${label}, per ${every}`;
/** "1, 2 at 60 min": the first band's points for playing at all, then each later one's. */
export const bandsWords = (bands: readonly { atLeast: number; points: number }[]) =>
  bands.map(({ atLeast, points }, index) => (index === 0 ? String(points) : `${points} at ${atLeast} min`)).join(", ");
