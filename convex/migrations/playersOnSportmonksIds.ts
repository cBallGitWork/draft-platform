import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "../_generated/server";
import { linkedMen } from "../football/sportmonks/fplLinksSync";
import {
  PLAYER_CODE_TABLES,
  playerCodesOf,
  rowOnSportmonksIds,
  type PlayerCodeTable,
} from "../football/sportmonks/playerSwitchRows";
import { searchUnlinked } from "../football/sportmonks/savedPlayerCodes";
import { saveSetting, savedSetting } from "../shared/platformSettingRows";

// The players switch (#3158, part of #3018): one player list keyed on Sportmonks' id, every saved
// row, past seasons included, converted to it once (Craig, 12 Nov 2026, on #1423; S20.34). It
// rewrites every row of every place playerSwitchRows.ts lists a page at a time, then turns each
// `players` row's `code` into his Sportmonks id with FPL's kept in `fplCode`, and last sets the
// `playerKey` setting to `sportmonksId`. It starts only once the unlinked search, run afresh, finds
// no unlinked player in saved league data ("Wait for every link", S20.35), and only with a backup
// taken (S20.9: a run that throws part-way leaves some rows on each key, which reverting code
// doesn't undo). A run cut off carries on from the page it reached; run again once done, it does
// nothing. Run it with no match on, so nothing writes an FPL code mid-run, on each deployment:
//   npx convex export --path players-switch-backup.zip
//   npx convex run migrations/playersOnSportmonksIds:switchPlayers '{"exportedTo":"players-switch-backup.zip"}'
// and with `--prod` on both for the live site.

/** Rows rewritten a page, each mutation its own transaction. */
const ROWS_A_PAGE = 100;
/** The last step, after every saved place: the player list itself. */
const PLAYERS = "players";
const STEPS: readonly string[] = [...PLAYER_CODE_TABLES, PLAYERS];

const links = v.array(v.object({ code: v.number(), fplCode: v.number() }));

/** Whether the switch is done, and the run under way if it has started. */
export const switchState = internalQuery({
  args: {},
  returns: v.object({ done: v.boolean(), started: v.boolean() }),
  handler: async (ctx) => ({
    done: (await savedSetting(ctx, "playerKey")) === "sportmonksId",
    started: (await ctx.db.query("playerSwitchRuns").unique()) !== null,
  }),
});

/** Every man linked: his Sportmonks id and FPL's code for him. */
export const linkedPlayers = internalQuery({
  args: {},
  returns: links,
  handler: (ctx) => linkedMen(ctx),
});

/** The run's start, at the first place, its backup noted. */
export const start = internalMutation({
  args: { exportedTo: v.string() },
  returns: v.null(),
  handler: async (ctx, { exportedTo }) => {
    if ((await ctx.db.query("playerSwitchRuns").unique()) !== null)
      throw new Error("The players switch has already started");
    await ctx.db.insert("playerSwitchRuns", {
      exportedTo,
      startedAt: Date.now(),
      table: STEPS[0],
      cursor: null,
    });
    return null;
  },
});

/** One page of the place the run has reached rewritten onto Sportmonks' ids, and the run moved on;
 *  past the last place, the setting turned and the run's row gone. True once the switch is done. */
export const switchPage = internalMutation({
  args: { links },
  returns: v.boolean(),
  handler: async (ctx, { links }) => {
    const run = await ctx.db.query("playerSwitchRuns").unique();
    if (run === null) throw new Error("The players switch hasn't started");
    const sportmonksIds = new Map(
      links.map(({ code, fplCode }) => [fplCode, code]),
    );
    const idOf = (fplCode: number) => {
      const id = sportmonksIds.get(fplCode);
      if (id === undefined)
        throw new Error(
          `FPL player code ${fplCode} in players has no Sportmonks link`,
        );
      return id;
    };
    const table = run.table as PlayerCodeTable | typeof PLAYERS;
    const page = await ctx.db
      .query(table)
      .paginate({ numItems: ROWS_A_PAGE, cursor: run.cursor });
    for (const { _id, _creationTime, ...row } of page.page) {
      if (table === PLAYERS) {
        const { code } = row as { code: number };
        await ctx.db.patch("players", _id as Id<"players">, {
          code: idOf(code),
          fplCode: code,
        });
      } else if (playerCodesOf(table, row).length > 0) {
        await ctx.db.replace(
          table,
          _id as never,
          rowOnSportmonksIds(table, row, sportmonksIds) as never,
        );
      }
    }
    if (!page.isDone) {
      await ctx.db.patch("playerSwitchRuns", run._id, {
        cursor: page.continueCursor,
      });
      return false;
    }
    const next = STEPS[STEPS.indexOf(run.table) + 1];
    if (next !== undefined) {
      await ctx.db.patch("playerSwitchRuns", run._id, {
        table: next,
        cursor: null,
      });
      return false;
    }
    await saveSetting(ctx, "playerKey", "sportmonksId");
    await ctx.db.delete("playerSwitchRuns", run._id);
    return true;
  },
});

/** The switch, start to finish, or on from where a run cut off stopped. `exportedTo` names the
 *  backup taken first, which a start refuses to go without; nothing happens once players are on
 *  Sportmonks' ids. */
export const switchPlayers = internalAction({
  args: { exportedTo: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { exportedTo }) => {
    const state = await ctx.runQuery(
      internal.migrations.playersOnSportmonksIds.switchState,
      {},
    );
    if (state.done) return null;
    if (!state.started) {
      if (exportedTo === undefined || exportedTo.trim() === "") {
        throw new Error(
          "Take a backup first (`npx convex export --path <file>`), then name it as exportedTo",
        );
      }
      await searchUnlinked(ctx, Date.now());
      const unlinked = await ctx.runQuery(
        internal.football.sportmonks.savedPlayerCodes.unlinkedSaved,
        {},
      );
      if (unlinked.length > 0) {
        throw new Error(
          `Wait for every link: ${unlinked.length} players in saved league data have no Sportmonks link (savedPlayerCodes:unlinkedSaved)`,
        );
      }
      await ctx.runMutation(internal.migrations.playersOnSportmonksIds.start, {
        exportedTo,
      });
    }
    const linked = await ctx.runQuery(
      internal.migrations.playersOnSportmonksIds.linkedPlayers,
      {},
    );
    while (
      !(await ctx.runMutation(
        internal.migrations.playersOnSportmonksIds.switchPage,
        { links: linked },
      ))
    ) {
      // Each page its own transaction, so no one mutation reads or writes too much.
    }
    return null;
  },
});
