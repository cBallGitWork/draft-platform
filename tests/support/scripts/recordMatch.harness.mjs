// The match the recorder's tests (tests/scripts/record-match*.test.mjs) run it over: Hull 2-2 Everton
// at full time, in Sportmonks' shape (tests/support/recorded/gw6.payloads.ts).

import { recordedMatch } from "../recorded/gw6.payloads.ts";

const AT_FULL_TIME = recordedMatch();

export const HULL_EVERTON = AT_FULL_TIME.id;

/** When it kicks off: 13:00 UTC on Sun 11 Oct 2026. */
export const KICKOFF = Date.UTC(2026, 9, 11, 13);

/** A made-up token, to see that nothing saves or says it. */
export const TOKEN = "made-up-token";

/** The body Sportmonks answers a read of one match with. */
export const bodyOf = (match) => ({ data: [match] });
