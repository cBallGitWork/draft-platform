// What the football layer takes from a feed, whichever feed it is, and how long any read of one waits.

import type { Infer } from "convex/values";
import type { clubRow, fixtureRecord, playerRecord, roundRecord } from "../schema";
import type { ScoreReads } from "./scoreReads";

/** The football layer's one seam: the real Premier League as any feed hands it to the platform.
 *  Sportmonks fills it (sportmonks/sportmonks.ts); another feed replaces it by returning the same. */
export interface Football {
  clubs: Infer<typeof clubRow>[];
  players: Infer<typeof playerRecord>[];
  fixtures: Infer<typeof fixtureRecord>[];
  gameweeks: Infer<typeof roundRecord>[];
  /** The feed sent no fixtures between seasons, so `fixtures` is empty and no held match may be
   *  marked as dropped for it (#66). */
  betweenSeasons: boolean;
  /** Each match's score and clock, or why the feed's read gives none. */
  scores: ScoreReads;
}

/** How long one read of a feed waits: one that never answers would otherwise hold the action until
 *  Convex kills it. */
export const TIMEOUT_MS = 15_000;
