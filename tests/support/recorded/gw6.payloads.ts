// Gameweek 6 of 2026/27 in Sportmonks' shape: the season (season.payloads.ts), and
// sportmonks-gw6-match.json, one whole live read of Hull 2-2 Everton at full time, with its team
// sheets' metadata and formations beside it. NOT READ FROM SPORTMONKS: made on 23 Dec 2026 from what
// FPL's and the Premier League's feeds were recorded sending on 20 Oct 2026, before their readers
// went (#3459). So the goals, cards, substitutions, commentary, minutes and counts are the match's own,
// each under Sportmonks' type id for it (sportmonksStats.ts), and every man keeps the number he had
// there as his id. As in Sportmonks' real reads, a nought is left out and an unused man has no stats.
// Every stat Sportmonks sends is there for the six men in `FULL_STATS`; for the rest, only what FPL
// counted. Swap it for a real read once one is recorded.

import type { RawFixture, SportmonksPayloads } from "../../../convex/football/sportmonks/sportmonksRaw";
import read from "./sportmonks-gw6-match.json";
import { matchIn, recordedSeason } from "./season.payloads";

export interface Gw6Payloads {
  season: SportmonksPayloads;
  /** Hull v Everton, as the live tick and late stats read it. */
  match: RawFixture;
}

/** The recorded matches the tests name, by their ids in the recording. */
export const MATCH = {
  arsenalLeeds: { code: 2645245 },
  villaBrentford: { code: 2645246 },
  chelseaBournemouth: { code: 2645247 },
  coventryNewcastle: { code: 2645248 },
  palaceForest: { code: 2645249 },
  hullEverton: { code: 2645250 },
} as const;

/** The men whose every stat is kept, by their ids in the recording. */
export const FULL_STATS = {
  phillips: { code: 167825 }, // Hull's keeper, an unused substitute
  coyle: { code: 193278 }, // Hull's right back
  mcBurnie: { code: 169432 }, // Hull's striker
  belloumi: { code: 540324 }, // Hull, on at 64 minutes
  johnson: { code: 242898 }, // Everton's right winger, off at 66
  grealish: { code: 114283 }, // Everton's left attacking midfielder, off at 86
} as const;

/** Hull v Everton at full time, a fresh copy. */
export function recordedMatch(): RawFixture {
  return structuredClone(read.data[0]) as unknown as RawFixture;
}

/** A fresh copy of the recorded payloads, safe to change for one test. */
export function recordedGw6(): Gw6Payloads {
  return { season: recordedSeason(), match: recordedMatch() };
}

/** `payloads` with Hull v Everton's score and state in the season as they are in its own read. */
export function seasonAsRead(payloads: Gw6Payloads): Gw6Payloads {
  const listed = matchIn(payloads.season, payloads.match.id);
  listed.state_id = payloads.match.state_id;
  listed.scores = structuredClone(payloads.match.scores);
  return payloads;
}
