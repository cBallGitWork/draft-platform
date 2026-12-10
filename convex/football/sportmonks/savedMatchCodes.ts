import { v } from "convex/values";
import { internalQuery } from "../../_generated/server";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { everyFplMatch, MATCHES_MOST } from "./fplLinksSync";
import { sportmonksMatchIds } from "./matchSwitchRows";

// Every FPL fixture code saved data holds with no Sportmonks match linked to it (#3162, #3164): what
// the matches switch waits on (Craig, 12 Nov 2026, on #1423: "Wait for every link"), as
// savedPlayerCodes.ts is for players. Until the admin dashboard has a picture with a place for it
// (#3011), the list runs from the CLI: `npx convex run football/sportmonks/savedMatchCodes:unlinkedMatches`.

/** Each match FPL's reads have held, this season's or a past one's, and each the admin's own tables
 *  hold besides, that no Sportmonks match is linked to: with its clubs and kickoff where `fixtures`
 *  has it, those waiting for a date first, then by kickoff, then those it lacks. `fixtures` keeps
 *  every match FPL has ever sent (only marked dropped), and every other saved code came from it,
 *  so it and the admin's tables are searched; should a code slip through, the switch throws on it
 *  (matchSwitchRows.ts). The Sportmonks match to link it to by hand is on fplLinksSync.ts's
 *  `unlinked`, with its candidates. */
export const unlinkedMatches = internalQuery({
  args: {},
  returns: v.array(
    v.object({
      fplCode: v.number(),
      homeClubCode: v.union(v.number(), v.null()),
      awayClubCode: v.union(v.number(), v.null()),
      kickoff: v.union(v.number(), v.null()),
    }),
  ),
  handler: async (ctx) => {
    const linked = await sportmonksMatchIds(ctx);
    const matches = await everyFplMatch(ctx);
    const held = new Set(matches.map(({ code }) => code));
    const unheld = new Set<number>();
    for (const table of ["matchMoves", "matchMoveLog", "abandonedMatches"] as const) {
      const rows = await takeAllOrThrow(ctx.db.query(table), MATCHES_MOST, `More than ${MATCHES_MOST} rows of ${table} are held`);
      for (const { fixtureCode } of rows) if (!held.has(fixtureCode)) unheld.add(fixtureCode);
    }
    return [
      ...matches.map(({ code, homeClubCode, awayClubCode, kickoff }) => ({ fplCode: code, homeClubCode, awayClubCode, kickoff })),
      ...[...unheld].sort((a, b) => a - b).map((fplCode) => ({ fplCode, homeClubCode: null, awayClubCode: null, kickoff: null })),
    ].filter(({ fplCode }) => !linked.has(fplCode));
  },
});
