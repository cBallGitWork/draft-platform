import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { holdText } from "../guide/entryTexts";
import { takeAllOrThrow } from "../shared/cappedRead";
import { GUIDE_ENTRIES_MOST, GUIDE_SECTIONS_MOST } from "../guide/guideLimits";

// The one-off for #2779 (spec/23): an entry's text moves off the entry into its own row, so the
// Guide's list reads titles alone. Running it again does nothing. Run it once on each deployment:
//   npx convex run migrations/guideEntryTexts:moveTexts
//   npx convex run --prod migrations/guideEntryTexts:moveTexts

/** The most entries read in one run: every entry the Guide can hold. */
const ENTRIES_READ_MOST = GUIDE_SECTIONS_MOST * GUIDE_ENTRIES_MOST;

/** Moves each entry's text into its own row; returns how many moved. */
export const moveTexts = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const entries = await takeAllOrThrow(ctx.db.query("guideEntries"), ENTRIES_READ_MOST, `The Guide holds more than ${ENTRIES_READ_MOST} entries.`);
    let moved = 0;
    for (const entry of entries) {
      if (entry.text === undefined) continue;
      await holdText(ctx, entry._id, entry.text);
      await ctx.db.patch("guideEntries", entry._id, { text: undefined });
      moved++;
    }
    return moved;
  },
});
