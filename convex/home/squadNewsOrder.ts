import type { ChipFlag } from "../shared/playerAvailability";

// Your squad news' order (spec/12 S12.8, S12.61, S12.63), apart from yourGameweek.ts, which reads the
// squad, so League home's preview lists its made-up squad by the same rule.

/** The squad's lines as its news lists them: the out and doubtful first, then those with no game, then
 *  each fit man one booking from a ban; the rest have no news. */
export const inNewsOrder = <Line extends ChipFlag>(lines: readonly Line[]): Line[] => [
  ...lines.filter(({ availability }) => availability !== "available"),
  ...lines.filter(({ noGame }) => noGame),
  ...lines.filter(({ availability, noGame, oneBookingAway }) => availability === "available" && !noGame && oneBookingAway !== null),
];
