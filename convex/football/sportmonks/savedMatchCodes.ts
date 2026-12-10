import { v } from "convex/values";
import { internalQuery } from "../../_generated/server";
import { everyFplMatch, linkedOf, MATCHES_MOST } from "./fplLinksSync";

// Every FPL match held with no Sportmonks match linked to it (#3162): what the matches switch waits
// on (Craig, 12 Nov 2026, on #1423: "Wait for every link"), as savedPlayerCodes.ts is for players.
// Until the admin dashboard has a picture with a place for it (#3011), the list runs from the CLI:
// `npx convex run football/sportmonks/savedMatchCodes:unlinkedMatches`.

/** Each match FPL's reads have held, this season's or a past one's, that no Sportmonks match is
 *  linked to, with its clubs and kickoff: those waiting for a date first, then by kickoff. The
 *  Sportmonks match to link it to by hand is on fplLinksSync.ts's `unlinked`, with its candidates. */
export const unlinkedMatches = internalQuery({
  args: {},
  returns: v.array(v.object({ fplCode: v.number(), homeClubCode: v.number(), awayClubCode: v.number(), kickoff: v.union(v.number(), v.null()) })),
  handler: async (ctx) => {
    const linked = new Set((await linkedOf(ctx, "match", MATCHES_MOST, "matches")).map(({ fplCode }) => fplCode));
    const matches = await everyFplMatch(ctx);
    return matches.flatMap(({ code, homeClubCode, awayClubCode, kickoff }) => (linked.has(code) ? [] : [{ fplCode: code, homeClubCode, awayClubCode, kickoff }]));
  },
});
