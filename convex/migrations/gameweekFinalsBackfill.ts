import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { recordHeldFinals } from "../stats/gameweekFinals";

// The one-off migration for #3362: a scoring fix reaches a gameweek until it first goes final
// (spec/14 S14.39, S14.41), which stats/gameweekFinals.ts now records as each gameweek's last match locks. A
// gameweek already final before then holds no moment, so it would read as under way and take a
// later fix: this records one for each (its `recordHeldFinals`). Running it again does nothing.
// Run it once on each deployment, straight after the deploy:
//   npx convex run migrations/gameweekFinalsBackfill:recordFinalGameweeks
//   npx convex run --prod migrations/gameweekFinalsBackfill:recordFinalGameweeks

/** Records when each final gameweek holding no moment went final; returns how many it recorded. */
export const recordFinalGameweeks = internalMutation({
  args: {},
  returns: v.number(),
  handler: (ctx) => recordHeldFinals(ctx),
});
