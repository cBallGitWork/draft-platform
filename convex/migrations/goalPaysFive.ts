import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { addVersion, checkScoringSet } from "../scoring/siteScoring";
import { setOf } from "../scoring/siteVersions";
import { GOALS } from "../scoring/statKeys";
import { latestInForce } from "./firstRolesVersion";

// The one-off that makes a goal pay every outfield man the same (spec/14 `S14.50`), where the first
// set paid more the further back he stood. As firstRolesVersion.ts did the roles', it adds a version
// to the site's set as it stands, everything else untouched, taking effect now, so as a fix it never
// reaches a gameweek already begun (siteVersions.ts), with no letter. Run it once on each deployment;
// a second run changes nothing:
//   npx convex run migrations/goalPaysFive:add
//   npx convex run --prod migrations/goalPaysFive:add

const OUTFIELD_GOAL = 5;
const OUTFIELD_GOALS = {
  defence: OUTFIELD_GOAL,
  defensiveMidfield: OUTFIELD_GOAL,
  midfield: OUTFIELD_GOAL,
  attackingMidfield: OUTFIELD_GOAL,
  attack: OUTFIELD_GOAL,
};

/** Adds the version, returning its name and the first gameweek it reaches, or null when every
 *  outfield area's goal pays 5 already. Throws while a patch waits to take effect, and on a set whose
 *  goals aren't one rule priced by area, as the first set's are: the rules editor changes that one. */
export const add = internalMutation({
  args: {},
  returns: v.union(v.null(), v.object({ name: v.string(), fromGameweek: v.number() })),
  handler: async (ctx) => {
    const { history, version } = await latestInForce(ctx, "the goal's new points");
    const set = setOf(version);
    const goal = set.rules.find(({ stat }) => stat === GOALS);
    if (goal?.shape !== "perAction" || !("byArea" in goal.values)) throw new Error("the site's set doesn't price goals by area, so nothing was changed");
    const held = goal.values.byArea;
    if (Object.entries(OUTFIELD_GOALS).every(([area, points]) => held[area as keyof typeof OUTFIELD_GOALS] === points)) return null;
    const priced = { ...goal, values: { byArea: { ...held, ...OUTFIELD_GOALS } } };
    const scoring = { ...set, rules: set.rules.map((rule) => (rule === goal ? priced : rule)) };
    checkScoringSet(scoring);
    const { name, fromGameweek } = await addVersion(ctx, history, { scoring, kind: "fix", takesEffectAt: Date.now() }, null);
    return { name, fromGameweek };
  },
});
