import { v } from "convex/values";
import { internal } from "../_generated/api";
import { internalAction, internalQuery } from "../_generated/server";
import { sportmonksPositionsOf } from "../football/sportmonks/sportmonksPositions";
import type { Position } from "../positions/positionTables";
import { position } from "../schema";
import { latestSiteScoring } from "../scoring/siteVersions";
import { scoringSetShape, type StoredScoringSet } from "../scoring/scoringSetShape";
import { takeAllOrThrow } from "../shared/cappedRead";
import { pastStarts } from "./balanceLabRun";
import { backtestLines, roleAverages, roleBacktest, type RoleAverage } from "./roleBacktest";

// Running the redrawn roles' backtest (#1446; spec/05 S05.10, S05.33) on the site's latest set,
// from one command, on dev, where the past seasons are (Craig, 7 Nov 2026, on #10: "an internal
// Convex query run on dev with `npx convex run`", no new CI secret):
//   npx convex run balanceLab/roleBacktestRun:run
// It prints every role, and each failing role's bars refitted old against new; it returns the same
// lines, and the averages for tests/support/golden/role-backtest.json, whose test fails a role more
// than 0.25 off its target. A session Craig watches runs it, commits that file and puts any refit
// in a patch (Craig, 17 Nov 2026, on #1446).

/** The most men's positions read whole: every man in this season's and past seasons' squads, in
 *  each competition read for positions, with room. More throws, never a silent cut. */
const POSITIONS_MOST = 5000;

/** Each man whose positions are held, by his Sportmonks id, the key past rows are on (S20.39): the
 *  positions Sportmonks' starts and label give him. */
export const matchedPositions = internalQuery({
  args: {},
  returns: v.array(v.object({ player: v.number(), positions: v.array(position) })),
  handler: async (ctx) => {
    const held = await takeAllOrThrow(ctx.db.query("playerPositions"), POSITIONS_MOST, `More than ${POSITIONS_MOST} men's positions are held`);
    return held.map(({ code, starts, plLabel }) => ({
      player: code,
      positions: sportmonksPositionsOf(starts, plLabel ?? null).positions.map(({ position }) => position),
    }));
  },
});

/** The site's latest scoring set: the one the next patch builds on. */
export const latestSet = internalQuery({ args: {}, returns: scoringSetShape, handler: (ctx) => latestSiteScoring(ctx) });

/** The backtest of the site's latest set over every past season copied. */
export const run = internalAction({
  args: {},
  returns: v.object({
    lines: v.array(v.string()),
    averages: v.array(v.object({ role: v.string(), slot: v.string(), target: v.number(), starts: v.number(), average: v.number() })),
  }),
  handler: async (ctx): Promise<{ lines: string[]; averages: RoleAverage[] }> => {
    const set: StoredScoringSet = await ctx.runQuery(internal.balanceLab.roleBacktestRun.latestSet, {});
    const matched: { player: number; positions: Position[] }[] = await ctx.runQuery(internal.balanceLab.roleBacktestRun.matchedPositions, {});
    const starts = await pastStarts(ctx);
    const backtest = roleBacktest(set, starts, new Map(matched.map(({ player, positions }) => [player, positions])));
    const lines = backtestLines(backtest);
    for (const line of lines) console.log(line);
    return { lines, averages: roleAverages(backtest.roles) };
  },
});
