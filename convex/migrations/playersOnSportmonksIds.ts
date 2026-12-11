import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery } from "../_generated/server";
import { PLAYER_CODE_TABLES, playerCodesOf, rowOnSportmonksIds, type PlayerCodeTable } from "../football/sportmonks/playerSwitchRows";
import { noteUnplaced, standInKeys } from "../football/sportmonks/savedPlayerCodes";
import { keepScoutingPlayer } from "../scouting/scoutingPlayers";
import { saveSetting, savedSetting } from "../shared/platformSettingRows";

// The players switch (#3158, part of #3018): one player list keyed on Sportmonks' id, every saved
// row, past seasons included, converted to it once (Craig, 12 Nov 2026, on #1423; S20.34). It
// rewrites every row of every place playerSwitchRows.ts lists a page at a time, then turns each
// `players` row's `code` into his Sportmonks id with FPL's kept in `fplCode`, and last sets the
// `playerKey` setting to `sportmonksId`. It no longer waits for every link: a man no link places
// moves onto a stand-in key, never his FPL code, his `players` row marked left, and he stays on the
// admin's unlinked list (S20.37). It starts only with a backup taken (S20.9: a run that throws
// part-way leaves some rows on each key, which reverting code doesn't undo). A run cut off carries on from the page it reached; run again once done, it does
// nothing. Run it with no match on, so nothing writes an FPL code mid-run, on each deployment:
//   npx convex export --path players-switch-backup.zip
//   npx convex run migrations/playersOnSportmonksIds:switchPlayers '{"exportedTo":"players-switch-backup.zip"}'
// and with `--prod` on both for the live site.

/** Rows rewritten a page, each mutation its own transaction. */
const ROWS_A_PAGE = 100;
/** The last step, after every saved place: the player list itself. */
const PLAYERS = "players";
const STEPS: readonly string[] = [...PLAYER_CODE_TABLES, PLAYERS];

/** Whether the switch is done, and whether a run has started. */
export const switchState = internalQuery({
  args: {},
  returns: v.object({ done: v.boolean(), started: v.boolean() }),
  handler: async (ctx) => ({
    done: (await savedSetting(ctx, "playerKey")) === "sportmonksId",
    started: (await ctx.db.query("playerSwitchRuns").unique()) !== null,
  }),
});

/** The run's start, at the first place, its backup noted. */
export const start = internalMutation({
  args: { exportedTo: v.string() },
  returns: v.null(),
  handler: async (ctx, { exportedTo }) => {
    if ((await ctx.db.query("playerSwitchRuns").unique()) !== null) throw new Error("The players switch has already started");
    await ctx.db.insert("playerSwitchRuns", { exportedTo, startedAt: Date.now(), table: STEPS[0], cursor: null });
    return null;
  },
});

/** One page of the place the run has reached rewritten onto Sportmonks' ids (`links`, each man's
 *  id and FPL's code), and the run moved on; past the last place, the setting turned and the run's
 *  row gone. True once the switch is done. */
export const switchPage = internalMutation({
  args: { links: v.array(v.object({ code: v.number(), fplCode: v.number() })) },
  returns: v.boolean(),
  handler: async (ctx, { links }) => {
    const run = await ctx.db.query("playerSwitchRuns").unique();
    if (run === null) throw new Error("The players switch hasn't started");
    const sportmonksIds = new Map(links.map(({ code, fplCode }) => [fplCode, code]));
    const table = run.table as PlayerCodeTable | typeof PLAYERS;
    const page = await ctx.db.query(table).paginate({ numItems: ROWS_A_PAGE, cursor: run.cursor });
    // A man no link places moves onto his stand-in, the same one in every place (S20.37).
    const unplaced = new Map<number, string | undefined>();
    for (const row of page.page) noteUnplaced(table, row, sportmonksIds, unplaced);
    const standIns = await standInKeys(ctx, unplaced);
    const keys = new Map([...sportmonksIds, ...standIns]);
    for (const { _id, _creationTime, ...row } of page.page) {
      if (table === PLAYERS) {
        const { code } = row as { code: number };
        const id = sportmonksIds.get(code);
        // He keeps his name, marked left, and no FPL code (S20.37).
        if (id === undefined) {
          const standIn = standIns.get(code);
          if (standIn === undefined) throw new Error(`FPL player code ${code} in players has no Sportmonks link or stand-in`);
          await ctx.db.patch("players", _id as Id<"players">, { code: standIn, left: true });
        } else {
          await ctx.db.patch("players", _id as Id<"players">, { code: id, fplCode: code });
          await keepScoutingPlayer(ctx, id);
        }
      } else if (playerCodesOf(table, row).length > 0) {
        await ctx.db.replace(table, _id as never, rowOnSportmonksIds(table, row, keys) as never);
      }
    }
    if (!page.isDone) {
      await ctx.db.patch("playerSwitchRuns", run._id, { cursor: page.continueCursor });
      return false;
    }
    const next = STEPS[STEPS.indexOf(run.table) + 1];
    if (next !== undefined) {
      await ctx.db.patch("playerSwitchRuns", run._id, { table: next, cursor: null });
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
    const state = await ctx.runQuery(internal.migrations.playersOnSportmonksIds.switchState, {});
    if (state.done) return null;
    if (!state.started) {
      if (exportedTo === undefined || exportedTo.trim() === "") throw new Error("Take a backup first (`npx convex export --path <file>`), then name it as exportedTo");
      await ctx.runMutation(internal.migrations.playersOnSportmonksIds.start, { exportedTo });
    }
    const links = await ctx.runQuery(internal.football.sportmonks.savedPlayerCodes.linkedPlayers, {});
    while (!(await ctx.runMutation(internal.migrations.playersOnSportmonksIds.switchPage, { links }))) {
      // Each page its own transaction, so no one mutation reads or writes too much.
    }
    return null;
  },
});
