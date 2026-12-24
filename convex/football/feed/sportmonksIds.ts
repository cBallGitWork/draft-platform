// Every code Sportmonks sends that the site reads by its number or word, each named once: match
// states, event types, lineup types, metadata, team stats. Each player stat's number is in
// sportmonksStats.ts, beside the catalogue stat it fills; the addresses are in sportmonksUrls.ts.
// What each read sends, and how to add one: docs/sportmonks.md.
// scripts/record-match.mjs loads this under plain node: import only types.

import type { SideTeamStats } from "../matches/matchTeamStats";

/** How Sportmonks names a match's sides: a participant's `meta.location`, and a score's `participant`. */
export const HOME = "home";
export const AWAY = "away";

/** What Sportmonks calls a match's running score among its `scores`. */
export const CURRENT_SCORE = "CURRENT";

/** What Sportmonks calls a match's halves among its `periods`. */
export const FIRST_HALF = "1st-half";
export const SECOND_HALF = "2nd-half";

/** Sportmonks' match state ids (a fixture's `state_id`), by their v3 names. */
export const SM_STATE = {
  notStarted: 1, // NS
  firstHalf: 2, // INPLAY_1ST_HALF
  halfTime: 3, // HT
  breakBeforeExtraTime: 4, // BREAK
  fullTime: 5, // FT
  extraTime: 6, // INPLAY_ET
  afterExtraTime: 7, // AET
  afterPenalties: 8, // FT_PEN
  penalties: 9, // INPLAY_PENALTIES
  postponed: 10, // POSTPONED
  toBeAnnounced: 13, // TBA
  /** From Sportmonks' v3 state list; no abandoned match has been recorded yet (#904). */
  abandoned: 15, // ABANDONED
  delayed: 16, // DELAYED
  awarded: 17, // AWARDED
  extraTimeBreak: 21, // EXTRA_TIME_BREAK
  secondHalf: 22, // INPLAY_2ND_HALF
  penaltyBreak: 25, // PEN_BREAK
} as const;

/** Sportmonks' event type ids (its `type_id`) the site reads, from its v3 types list. */
export const SM_EVENT_TYPE = {
  var: 10,
  goal: 14,
  ownGoal: 15,
  penaltyGoal: 16,
  missedPenalty: 17,
  substitution: 18,
  yellowCard: 19,
  redCard: 20,
  secondYellow: 21,
  /** A card VAR changed or took back; seen in real reads on 23 Dec 2026. */
  varCard: 1697,
} as const;

/** What a VAR event's `addition` says when it gives a penalty, naming a man of the side given it. */
export const VAR_PENALTY_GIVEN = "Penalty awarded";

/** Clubs whose short name here isn't Sportmonks' `short_code`, by that code: Coventry come as "CVC"
 *  (23 Dec 2026), where everyone writes COV, the name their first colours are held under. */
export const SHORT_NAMES: Readonly<Record<string, string>> = { CVC: "COV" };

/** Sportmonks' lineup types: named to start, or on the bench. */
export const LINEUP_STARTER = 11;
export const LINEUP_BENCH = 12;

/** What Sportmonks calls a match's metadata (its v3 types): each side's formation, and whether its
 *  line-ups are confirmed. Both seen in real reads on 22 Dec 2026. */
export const METADATA = { formation: 159, lineupConfirmed: 572 } as const;

/** Sportmonks' v3 type for each stat it totals for a side; seen in real reads on 22 Dec 2026. */
export const SM_TEAM_STAT = { shots: 42, shotsOnTarget: 86, possession: 45, corners: 34, yellowCards: 84 } as const satisfies Partial<Record<keyof SideTeamStats, number>>;

/** Sportmonks' v3 type for each figure of a club's record in a table (`standings` `details`), as its
 *  docs give them: not yet seen in a real read, so one missing fails the run, naming it. */
export const SM_STANDING = { played: 129, won: 130, drawn: 131, lost: 132, goalsFor: 133, goalsAgainst: 134, goalDifference: 179 } as const;

/** Stats Sportmonks sends as an object and the site doesn't read, left out by name: 172863, a
 *  man's rating split into attacking, passing, defending, duels, possession, goalkeeping and
 *  discipline (first sent in gameweek 13, 2026/27). Any other stat that isn't a number still throws. */
export const UNREAD_OBJECT_STATS: ReadonlySet<number> = new Set([172863]);
