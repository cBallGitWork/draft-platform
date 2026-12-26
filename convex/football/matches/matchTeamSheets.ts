import { v, type Infer } from "convex/values";
import type { Doc } from "../../_generated/dataModel";
import { internalMutation, type QueryCtx } from "../../_generated/server";
import { teamSheetMan } from "../../schema";
import { logFailure } from "../../shared/errors";
import { playerByCode } from "../clubs/players";

// Each match's held team sheets (#45; spec/10, The match page), one row a match, read before kickoff
// by Sportmonks' live tick (feed/sportmonksTeamSheets.ts). A man the site holds no player for
// is left out.

type TeamSheetMan = Infer<typeof teamSheetMan>;

/** A match's held sheets; null before a read has named anyone. */
export function heldTeamSheetsOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"matchTeamSheets"> | null> {
  return ctx.db
    .query("matchTeamSheets")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** One read's sheets over the match's row. A man not held even so, whom Sportmonks sent
 *  with no name (`holdLineupMen` holds the rest first), is logged and left out until a later read, as
 *  the page names only held men. A read that changes nothing is not written, so a screen reading the row is not
 *  woken each minute. */
export const store = internalMutation({
  args: { fixtureCode: v.number(), men: v.array(teamSheetMan) },
  returns: v.null(),
  handler: async (ctx, { fixtureCode, men: named }) => {
    const men: TeamSheetMan[] = [];
    for (const man of named) {
      if ((await playerByCode(ctx, man.playerCode)) !== null) men.push(man);
      else logFailure(`match ${fixtureCode}'s team sheets`, `player ${man.playerCode} isn't held by the football sync yet`);
    }
    if (men.length === 0) return null;
    const held = await heldTeamSheetsOf(ctx, fixtureCode);
    if (held === null) await ctx.db.insert("matchTeamSheets", { fixtureCode, men });
    else if (!sameMen(held.men, men)) await ctx.db.patch("matchTeamSheets", held._id, { men });
    return null;
  },
});

/** The same men, in the same order, each starting or not as before, in the same place. */
function sameMen(held: TeamSheetMan[], next: TeamSheetMan[]): boolean {
  const samePlace = (a: TeamSheetMan, b: TeamSheetMan) =>
    a.formationPlace?.formation === b.formationPlace?.formation && a.formationPlace?.line === b.formationPlace?.line && a.formationPlace?.place === b.formationPlace?.place;
  return held.length === next.length && held.every((man, index) => man.playerCode === next[index].playerCode && man.started === next[index].started && samePlace(man, next[index]));
}
