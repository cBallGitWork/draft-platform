import { v } from "convex/values";
import { internalMutation } from "../_generated/server";
import { DEFAULT_DEADLINE_RULE } from "../gameweeks/deadline";
import { recordPassedDeadlines } from "../gameweeks/deadlineRecorder";
import { everyLeague, takeAllOrThrow } from "../shared/cappedRead";
import { RULES_CHANGES_MOST } from "../rules/rulesHistory";

// The one-off migration for #1412: leagues made with the old default deadline, FPL's 90 minutes
// before the first kickoff, move to the platform's 15 (spec/03 S03.3, spec/05 S05.20), and so does
// the admin's default rules row, which every new league copies. A deadline already passed stays
// where it fell (S05.25): every league's passed deadlines are recorded first, as the football sync
// records them, and a recorded deadline is the deadline whatever the rule now says (deadline.ts).
// Every rules row holding 90 moves, past ones included, as a passed gameweek reads its recorded
// deadline, never its rule; a row holding any other time is a commissioner's and stays. It saves
// that it ran, so running it again does nothing and a 90 picked since stays (#4082). Run it once
// on each deployment:
//   npx convex run migrations/deadlineDefaultBackfill:moveDeadlinesToDefault
//   npx convex run --prod migrations/deadlineDefaultBackfill:moveDeadlinesToDefault

/** The old default: FPL's own timing, which leagues were made with before #1412. */
const OLD_DEFAULT_MINUTES = 90;
/** Its row in oneOffsRun once it has run. */
const RUN_NAME = "deadlineDefaultBackfill";

/** Whether rules, or a row's changes (#1617), hold the old default; changes leaving the deadline as it was don't. */
const holdsOldDefault = (rules: { deadline?: { minutesBeforeFirstKickoff: number } }) =>
  rules.deadline?.minutesBeforeFirstKickoff === OLD_DEFAULT_MINUTES;

/** Records every league's passed deadlines, then moves each rules row, and the admin's default
 *  rules, holding 90 minutes to the default; returns how many rules rows it moved and whether the
 *  defaults moved. */
export const moveDeadlinesToDefault = internalMutation({
  args: {},
  returns: v.object({ rowsMoved: v.number(), defaultsMoved: v.boolean() }),
  handler: async (ctx) => {
    const ran = await ctx.db.query("oneOffsRun").withIndex("by_name", (q) => q.eq("name", RUN_NAME)).unique();
    if (ran !== null) return { rowsMoved: 0, defaultsMoved: false };
    await recordPassedDeadlines(ctx);
    const deadline = { ...DEFAULT_DEADLINE_RULE };
    const leagues = await everyLeague(ctx, "so some would keep FPL's deadline");
    let rowsMoved = 0;
    for (const league of leagues) {
      const rows = await takeAllOrThrow(
        ctx.db.query("leagueRules").withIndex("by_leagueId_and_fromGameweek", (q) => q.eq("leagueId", league._id)),
        RULES_CHANGES_MOST,
        `League ${league._id} holds more than ${RULES_CHANGES_MOST} rules rows, so some would keep FPL's deadline`,
      );
      for (const row of rows) {
        if (row.rules !== undefined && holdsOldDefault(row.rules)) await ctx.db.patch("leagueRules", row._id, { rules: { ...row.rules, deadline } });
        else if (row.changes !== undefined && holdsOldDefault(row.changes)) await ctx.db.patch("leagueRules", row._id, { changes: { ...row.changes, deadline } });
        else continue;
        rowsMoved += 1;
      }
    }
    const defaults = await ctx.db.query("defaultLeagueRules").unique();
    const defaultsMoved = defaults !== null && holdsOldDefault(defaults.rules);
    if (defaultsMoved) await ctx.db.patch("defaultLeagueRules", defaults._id, { rules: { ...defaults.rules, deadline } });
    await ctx.db.insert("oneOffsRun", { name: RUN_NAME });
    return { rowsMoved, defaultsMoved };
  },
});
