import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalMutation, internalQuery } from "../_generated/server";
import { MATCH_CODE_PLACES, matchCodesOf, rowOnSportmonksMatchIds, sportmonksMatchIds, type MatchCodeTable } from "../football/sportmonks/matchSwitchRows";
import { switchKeys } from "../football/sportmonks/playerSwitchRows";
import { saveSetting, savedSetting } from "../shared/platformSettingRows";

// The matches switch (#3165, part of #3020): the clubs switch's run (clubsOnSportmonksIds.ts) for
// matches. It rewrites every row of every place matchSwitchRows.ts lists a page at a time onto
// Sportmonks' fixture ids, then sets the `matchKey` setting to `sportmonksId` (S20.34). It waits on
// no link: a match none places moves onto a stand-in, never its FPL code, and stays on the admin's
// unlinked list (S20.38). It starts only with a backup taken (S20.9). A run cut off carries on from the page it reached; run again once done, it
// does nothing. Run it with no match on, so nothing writes an FPL fixture code mid-run, on each
// deployment:
//   npx convex export --path matches-switch-backup.zip
//   npx convex run migrations/matchesOnSportmonksIds:switchMatches '{"exportedTo":"matches-switch-backup.zip"}'
// and with `--prod` on both for the live site.

/** Rows rewritten a page, each mutation its own transaction. */
const ROWS_A_PAGE = 100;
const STEPS = Object.keys(MATCH_CODE_PLACES) as MatchCodeTable[];

/** Whether the switch is done, and whether a run has started. */
export const switchState = internalQuery({
  args: {},
  returns: v.object({ done: v.boolean(), started: v.boolean() }),
  handler: async (ctx) => ({
    done: (await savedSetting(ctx, "matchKey")) === "sportmonksId",
    started: (await ctx.db.query("matchSwitchRuns").unique()) !== null,
  }),
});

/** The run's start, at the first place, its backup noted. */
export const start = internalMutation({
  args: { exportedTo: v.string() },
  returns: v.null(),
  handler: async (ctx, { exportedTo }) => {
    if ((await ctx.db.query("matchSwitchRuns").unique()) !== null) throw new Error("The matches switch has already started");
    await ctx.db.insert("matchSwitchRuns", { exportedTo, startedAt: Date.now(), table: STEPS[0]!, cursor: null });
    return null;
  },
});

/** One page of the place the run has reached rewritten onto Sportmonks' fixture ids, and the run
 *  moved on; past the last place, the setting turned and the run's row gone. True once the switch
 *  is done. */
export const switchPage = internalMutation({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    const run = await ctx.db.query("matchSwitchRuns").unique();
    if (run === null) throw new Error("The matches switch hasn't started");
    const sportmonksIds = await sportmonksMatchIds(ctx);
    const table = run.table as MatchCodeTable;
    const page = await ctx.db.query(table).paginate({ numItems: ROWS_A_PAGE, cursor: run.cursor });
    // A match no link places moves onto its stand-in, the same in every place (S20.38).
    const keys = await switchKeys(ctx, "match", page.page.flatMap((row) => matchCodesOf(table, row)), sportmonksIds);
    for (const { _id, _creationTime, ...row } of page.page) {
      const moved = rowOnSportmonksMatchIds(table, row, keys);
      if (JSON.stringify(moved) !== JSON.stringify(row)) await ctx.db.replace(table, _id as never, moved as never);
    }
    if (!page.isDone) {
      await ctx.db.patch("matchSwitchRuns", run._id, { cursor: page.continueCursor });
      return false;
    }
    const next = STEPS[STEPS.indexOf(table) + 1];
    if (next !== undefined) {
      await ctx.db.patch("matchSwitchRuns", run._id, { table: next, cursor: null });
      return false;
    }
    await saveSetting(ctx, "matchKey", "sportmonksId");
    await ctx.db.delete("matchSwitchRuns", run._id);
    return true;
  },
});

/** The switch, start to finish, or on from where a run cut off stopped. `exportedTo` names the
 *  backup taken first, which a start refuses to go without; nothing happens once matches are on
 *  Sportmonks' ids. */
export const switchMatches = internalAction({
  args: { exportedTo: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { exportedTo }) => {
    const state = await ctx.runQuery(internal.migrations.matchesOnSportmonksIds.switchState, {});
    if (state.done) return null;
    if (!state.started) {
      if (exportedTo === undefined || exportedTo.trim() === "") throw new Error("Take a backup first (`npx convex export --path <file>`), then name it as exportedTo");
      await ctx.runMutation(internal.migrations.matchesOnSportmonksIds.start, { exportedTo });
    }
    while (!(await ctx.runMutation(internal.migrations.matchesOnSportmonksIds.switchPage, {}))) {
      // Each page its own transaction, so no one mutation reads or writes too much.
    }
    return null;
  },
});
