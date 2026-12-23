// Ipswich v Nott'm Forest (Premier League fixture 128999), read live from the Premier League's own feed
// on Fri 23 Oct 2026 every 30 s (#37). The site no longer reads that feed (#3459); its full-time
// commentary's words are Opta's, as Sportmonks' are, so they check our patterns as
// commentary.payloads.ts's do. pl-live-match.json also keeps an earlier commentary read, three team stats
// reads and FPL's men, which nothing reads now.

import { menOf, type RecordedLine, type RecordedSheets } from "./commentary.payloads";
import live from "./pl-live-match.json";

/** One read of the commentary, the full-time one unless said, newest line first, a fresh copy.
 *  `withVanished`: at 49 minutes, 42 lines, two of them gone by full time. */
export function recordedLiveCommentary(read: "withVanished" | "final" = "final"): RecordedLine[] {
  return structuredClone(live.commentary[read].commentary.events.content) as RecordedLine[];
}

/** Every man the team sheets name. */
export const recordedLiveMen = () => menOf(live.sheets as unknown as RecordedSheets);
