import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { sectionsOf } from "../guide/guide";
import { TACTICS } from "../guide/firstEntryWords";

// The one-off for #2775 (spec/23 S23.7, S23.16): the Guide's Tactics section, which lists an entry
// per formation and classic side. A section titled Tactics the admin already added becomes it;
// otherwise Tactics is added at the foot of the list. Running it again does nothing. Run it once on
// each deployment:
//   npx convex run migrations/guideTactics:addTactics
//   npx convex run --prod migrations/guideTactics:addTactics

/** Makes Tactics the section holding the formation entries; says what it did, and which it is. */
export async function tacticsSection(ctx: MutationCtx) {
  const sections = await sectionsOf(ctx);
  const held = sections.find((section) => section.holdsFormations);
  if (held !== undefined) return { did: "held already" as const, sectionId: held._id };
  const named = sections.find((section) => section.title === TACTICS);
  if (named !== undefined) {
    await ctx.db.patch("guideSections", named._id, { holdsFormations: true });
    return { did: "flagged" as const, sectionId: named._id };
  }
  const sectionId = await ctx.db.insert("guideSections", { title: TACTICS, order: sections.length, holdsFormations: true });
  return { did: "added" as const, sectionId };
}

/** Makes Tactics the section holding the formation entries; returns what it did. */
export const addTactics = internalMutation({
  args: {},
  returns: v.union(v.literal("held already"), v.literal("flagged"), v.literal("added")),
  handler: async (ctx) => (await tacticsSection(ctx)).did,
});
