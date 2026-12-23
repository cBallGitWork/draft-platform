// What the positions read reads (#22, #1419), in Sportmonks' shape: sportmonks-positions.json. NOT READ
// FROM SPORTMONKS: made on 23 Dec 2026 from the team sheets and squads the Premier League's feed was
// recorded sending on 20 Oct 2026, before its reader went (#3459), each man, club and match keeping
// FPL's number for it as his id, and each label turned into Sportmonks' word for it. Kept:
// - Four of Newcastle's matches in 2025/26 with both sides' formations and line-ups: three 4-3-3s around
//   a 4-5-1, its midfield five in one row as Sportmonks draws it. And one not yet played this season, v Man City, 26 Dec 2026.
// - This season's squads of four clubs: Newcastle's whole, the others cut to the men the sheets name.
// Men who had left the league by the October recording (Trippier, Krafth) are left out.

import type { RawFixture, RawLeague, RawStage, RawTeam } from "../../../convex/football/sportmonks/sportmonksRaw";
import recorded from "./sportmonks-positions.json";

export interface PositionsPayloads {
  /** The league with its seasons, last season's among them. */
  league: RawLeague;
  /** This season's squads, each man with his positions. */
  teams: RawTeam[];
  /** Each season's schedule, by the season's id. */
  schedules: Record<string, RawStage[]>;
  /** The played matches, with their formations and line-ups. */
  matches: RawFixture[];
}

/** The recorded matches by their ids. */
export const SHEET = {
  newcastleOct: 2561994,
  newcastleNov: 2561996,
  newcastleFourFiveOne: 2562013,
  newcastleLateNov: 2562019,
} as const;

/** Newcastle's id. */
export const NEWCASTLE = { code: 4 } as const;

/** Men in the recorded sheets and squads, by their ids. */
export const PLAYER = {
  barnes: 201666, // a winger: three starts wide, one off the bench
  hall: 487838, // "Left Back": two starts at full back, two on the bench
  woltemade: 470313, // four starts up front; no squad lists him, so he has no label
  joelinton: 180974, // four starts in the middle three
  thiaw: 465642, // four starts at centre-back
  steur: 636852, // in Newcastle's squad, on no sheet: a new signing
  kelleher: 200720, // Brentford's keeper: one start, against Newcastle
} as const;

/** Brentford's id. */
export const BRENTFORD_CODE = 94;

/** A fresh copy of the recorded payloads, safe to change for one test. */
export function recordedPositions(): PositionsPayloads {
  return structuredClone(recorded) as unknown as PositionsPayloads;
}
