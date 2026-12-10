import { v } from "convex/values";
import { query } from "../_generated/server";
import { takeShown } from "../shared/cappedRead";
import { callerEmail } from "../shared/leagueAccess";
import { entryKey } from "./entryTexts";
import { holdsAtWordStart, LISTED_FORMATIONS, type HeldDescription } from "./formationEntries";
import { formationEditsOf } from "./guide";
import { GUIDE_SEARCH_MOST } from "./guideLimits";

// The Guide's search box (spec/23 S23.10), by a word in an entry's text. Titles are matched on the
// screen, from the list (guide.ts `list`), which already holds them.

/** The entries whose text holds `term`, for anyone signed in (S23.4): the admin's own by the
 *  search index, best first, its last word matching a word's start ("prov" finds "prov."), then
 *  the formation entries whose text holds it at a word's start, in the list's order. `more` says the admin's own
 *  were cut at GUIDE_SEARCH_MOST. */
export const search = query({
  args: { term: v.string() },
  returns: v.object({ entries: v.array(entryKey), more: v.boolean() }),
  handler: async (ctx, args) => {
    await callerEmail(ctx);
    const term = args.term.trim();
    if (term === "") return { entries: [], more: false };
    const { rows, more } = await takeShown(
      ctx.db.query("guideEntryTexts").withSearchIndex("search_text", (q) => q.search("text", term)),
      GUIDE_SEARCH_MOST,
    );
    const edits = await formationEditsOf(ctx);
    const textOf = ({ kind, name, text }: HeldDescription) => edits.find((row) => row.kind === kind && row.name === name)?.text ?? text;
    const formations = LISTED_FORMATIONS.filter((each) => holdsAtWordStart(textOf(each), term));
    return {
      entries: [...rows.map(({ entryId }) => ({ entryId })), ...formations.map(({ kind, name }) => ({ formation: { kind, name } }))],
      more,
    };
  },
});
