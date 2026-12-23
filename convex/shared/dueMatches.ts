// The matches a feed read is due for, shared by the stats and football layers so neither imports
// the other's modules to name them.

import { v, type Infer } from "convex/values";
import { HOUR_MS } from "./time";

/** The longest a match is polled after kickoff: 105 minutes of play and half-time, stoppage time,
 *  a delayed kickoff and the minutes after full time while records still arrive. One not
 *  called full time by then is abandoned or its state is stuck, and is left to late stats
 *  (football/sportmonks/sportmonksLateStats.ts). The live tick (football/sportmonks/sportmonksLive.ts)
 *  reads it. Claude's choice, as long as `scripts/record-match.mjs` records for. */
export const LIVE_WINDOW_MS = 4 * HOUR_MS;

/** A match to read, and the gameweek its live stats come under. */
export const dueMatch = v.object({ fixtureCode: v.number(), gameweek: v.number() });
export type DueMatch = Infer<typeof dueMatch>;
