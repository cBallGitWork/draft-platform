// A league whose squads the commissioner filled by hand, with no draft, for "We're not drafting"
// (S04.54): tradeLeague's, its draft row gone and its squads' fewest players HAND_FILLED_FEWEST.

import { changeEveryRules } from "./leagueRules.harness";
import { tradeLeague } from "./trades.harness";
import { noDraft } from "./waivers.harness";

/** The fewest players a squad holds here: Bob holds two, and Cat, with Rice alone, is short. */
export const HAND_FILLED_FEWEST = 2;

/** tradeLeague's, with no draft and HAND_FILLED_FEWEST players the fewest a squad holds; with
 *  `filled`, every squad short of it made up to it by hand, so the button can be pressed. */
export async function handFilledLeague({ filled = false } = {}) {
  const w = await tradeLeague();
  await noDraft(w.t, w.leagueId);
  await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, squad: { ...rules.squad, size: { ...rules.squad.size!, minimum: HAND_FILLED_FEWEST } } }));
  const fillTheRest = () =>
    w.t.run(async (ctx) => {
      let code = 6000;
      for (const teamId of w.teams) {
        const held = await ctx.db.query("squadPlayers").withIndex("by_teamId", (q) => q.eq("teamId", teamId)).collect();
        for (let count = held.length; count < HAND_FILLED_FEWEST; count++) await ctx.db.insert("squadPlayers", { leagueId: w.leagueId, teamId, playerCode: code++ });
      }
    });
  if (filled) await fillTheRest();
  /** The league's draft row, or null while it has none. */
  const draftRow = () => w.t.run((ctx) => ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", w.leagueId)).unique());
  return { ...w, fillTheRest, draftRow };
}
export type HandFilledLeague = Awaited<ReturnType<typeof handFilledLeague>>;
