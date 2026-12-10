import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { holdText } from "../guide/entryTexts";
import { FIRST_GUIDE, TACTICS } from "../guide/firstEntryWords";
import { entriesOf, guideRefusals, sectionsOf } from "../guide/guide";
import { GUIDE_ENTRIES_MOST, GUIDE_SECTIONS_MOST } from "../guide/guideLimits";
import { refuse } from "../shared/leagueAccess";
import { tacticsSection } from "./guideTactics";

// The one-off for #2748 (spec/23 S23.5, S23.12): loads Claude's first draft of the Guide
// (guide/firstEntryWords.ts) as its starting entries. A section is found by its title, or added at the
// foot; Tactics is the section holding the formation entries, made so if it isn't yet. An entry
// whose title its section already holds is left as it is, so the admin's edits win and running it
// again does nothing. Run it once on each deployment, after migrations/guideTactics:
//   npx convex run migrations/guideFirstEntries:addFirstEntries
//   npx convex run --prod migrations/guideFirstEntries:addFirstEntries

/** Adds each drafted entry its section doesn't hold yet; returns how many it added. */
export const addFirstEntries = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    let added = 0;
    for (const { section, entries } of FIRST_GUIDE) {
      const sectionId = section === TACTICS ? (await tacticsSection(ctx)).sectionId : await sectionTitled(section);
      const held = await entriesOf(ctx, sectionId);
      let order = held.length;
      for (const entry of entries) {
        if (held.some((row) => row.title === entry.title)) continue;
        if (order >= GUIDE_ENTRIES_MOST) refuse(guideRefusals.sectionFull);
        await holdText(ctx, await ctx.db.insert("guideEntries", { sectionId, title: entry.title, order: order++ }), entry.text);
        added++;
      }
    }
    return added;

    async function sectionTitled(title: string) {
      const sections = await sectionsOf(ctx);
      const named = sections.find((row) => row.title === title);
      if (named !== undefined) return named._id;
      if (sections.length >= GUIDE_SECTIONS_MOST) refuse(guideRefusals.sectionsFull);
      return ctx.db.insert("guideSections", { title, order: sections.length });
    }
  },
});
