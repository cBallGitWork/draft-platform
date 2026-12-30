import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { FIRST_RULES } from "../rules/firstRules";
import { heldRules, type LeagueRules } from "../rules/leagueRulesShape";

// The one-off for #4454: the admin's default rules row, which every new league copies, was written
// on a deployment's first league (giveDefaultRules), so a deployment that made one before 5 Nov
// 2026 holds that day's first rules. Its waivers still run Tuesday at 23:00, not Wednesday and
// Thursday at 18:00 (spec/08 S08.22), and it lacks the presets added since (spec/05 S05.38: 3-6-1,
// 2-3-5 and 2-3-2-3). Runs held at any other time were set on purpose and stay; a preset the row
// already has stays as it is, and the missing ones go in after it. Only the defaults change: a
// league already made keeps its own rules, which its commissioner edits. Running it again does
// nothing. Run it once on each deployment:
//   npx convex run migrations/defaultsUpToDate:bringDefaultsUpToDate
//   npx convex run --prod migrations/defaultsUpToDate:bringDefaultsUpToDate

/** The first rules' waiver run before #1198 made it Wednesday and Thursday at 18:00. */
const OLD_RUNS: LeagueRules["waivers"]["runs"] = [{ day: "tuesday", hour: 23, minute: 0 }];

const sameRuns = (runs: LeagueRules["waivers"]["runs"], others: LeagueRules["waivers"]["runs"]) =>
  runs.length === others.length && runs.every((run, i) => run.day === others[i].day && run.hour === others[i].hour && run.minute === others[i].minute);

/** Moves the defaults' waiver runs off the old Tuesday 23:00 and adds the first rules' presets
 *  they lack; returns whether the runs moved and the names of the presets added. */
export const bringDefaultsUpToDate = internalMutation({
  args: {},
  returns: v.object({ runsMoved: v.boolean(), presetsAdded: v.array(v.string()) }),
  handler: async (ctx) => {
    const row = await ctx.db.query("defaultLeagueRules").unique();
    if (row === null) return { runsMoved: false, presetsAdded: [] };
    const rules = heldRules(row.rules);
    const runsMoved = sameRuns(rules.waivers.runs, OLD_RUNS);
    const held = new Set(rules.presets.map(({ name }) => name));
    const added = FIRST_RULES.presets.filter(({ name }) => !held.has(name));
    if (runsMoved || added.length > 0) {
      await ctx.db.patch("defaultLeagueRules", row._id, {
        rules: {
          ...rules,
          waivers: runsMoved ? { ...rules.waivers, runs: FIRST_RULES.waivers.runs.map((run) => ({ ...run })) } : rules.waivers,
          presets: [...rules.presets, ...added],
        },
      });
    }
    return { runsMoved, presetsAdded: added.map(({ name }) => name) };
  },
});
