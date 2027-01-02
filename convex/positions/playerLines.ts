import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import { mutation, type QueryCtx } from "../_generated/server";
import { isClassic } from "../rules/gameMode";
import { latestRules } from "../rules/rulesHistory";
import { line } from "../schema";
import { adminOf } from "../shared/leagueAccess";
import { findRow, heldRow, patchRow, playerPositionsNow } from "./playerPositions";
import { hasPosition, lineFrom, type PlayerLine } from "./lines";
import type { HowPositionsCount } from "./positionSettings";
import { leaguePositions, type LeaguePosition, type Position } from "./positionTables";
import type { Line } from "../shared/lineNames";

// Each player's line in a classic league (spec/22, Lines), worked out from his positions row on
// every read, as his positions are (playerPositions.ts; lines.ts `lineFrom`), the admin's
// override of it (`S22.7`), and whether a player has a position in a league, his line in a classic
// one (`S04.34`).

/** His line now, as `how` judges it; a player no feed has named yet has none unless the admin set one. */
export async function lineNow(ctx: QueryCtx, code: number, how: HowPositionsCount): Promise<PlayerLine> {
  return lineFrom((await findRow(ctx, code)) ?? { starts: [] }, how);
}

/** Whether a player has a position now, by his id, in the league's own terms (lines.ts
 *  `hasPosition`): one with none is hidden from the draft room and can't be picked, by hand or by
 *  auto-pick (`S04.34`). */
export type PositionedNow = (code: number) => Promise<boolean>;

/** Each player's `PositionedNow` in the league, read through `lookup` when the caller has one. */
export async function positionedIn(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  lookup?: Pick<Awaited<ReturnType<typeof playerPositionsNow>>, "positionsOf" | "lineOf">,
): Promise<PositionedNow> {
  const classic = isClassic(await latestRules(ctx, leagueId));
  const { positionsOf, lineOf } = lookup ?? (await playerPositionsNow(ctx, leagueId));
  return async (code) => hasPosition({ positions: await positionsOf(code), line: await lineOf(code) }, classic);
}

/** `positionedIn` for a list that has already worked each player's positions out from a copy of his
 *  positions row (scouting's players list, `S08.36`): one with a position and a line there has one
 *  either way; any other is read again from his own row, which holds the admin's line the copy
 *  leaves out. */
export async function positionedFromRows(ctx: QueryCtx, leagueId: Id<"leagues">, how: HowPositionsCount) {
  const positioned = await positionedIn(ctx, leagueId);
  return async (code: number, row: Parameters<typeof lineFrom>[0], positions: readonly Position[]): Promise<boolean> =>
    (positions.length > 0 && lineFrom(row, how).line !== null) || (await positioned(code));
}

/** Each player's line now as the league prices his card (spec/22 `S22.19`), by his id: null while
 *  he has none, and undefined for everyone in a league that isn't classic. Read through `lookup`
 *  when the caller has one. */
export async function cardLinesIn(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  lookup?: Pick<Awaited<ReturnType<typeof playerPositionsNow>>, "lineOf">,
): Promise<(code: number) => Promise<Line | null | undefined>> {
  if (!isClassic(await latestRules(ctx, leagueId))) return async () => undefined;
  return (lookup ?? (await playerPositionsNow(ctx, leagueId))).lineOf;
}

/** Each player's positions now as the league shows them, by his id (lines.ts `leaguePositions`): what
 *  every screen of a league draws, never what prices or places him. Read through `lookup` when the
 *  caller has one. */
export type LeaguePositionsNow = (code: number) => Promise<LeaguePosition[]>;
export async function leaguePositionsNow(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  lookup?: Pick<Awaited<ReturnType<typeof playerPositionsNow>>, "positionsOf" | "lineOf">,
): Promise<LeaguePositionsNow> {
  const read = lookup ?? (await playerPositionsNow(ctx, leagueId));
  const lineOf = await cardLinesIn(ctx, leagueId, read);
  return async (code) => leaguePositions(await read.positionsOf(code), await lineOf(code));
}

/** Sets the line a player plays in every classic league, whatever his starts say, or with null
 *  hands it back to his starts (`S22.7`). The admin's alone. */
export const setLine = mutation({
  args: { playerId: v.number(), line: v.union(line, v.null()) },
  returns: v.null(),
  handler: async (ctx, { playerId, line: given }) => {
    await adminOf(ctx);
    await patchRow(ctx, await heldRow(ctx, playerId), { line: given ?? undefined });
    await ctx.runMutation(internal.positions.positionWarnings.warnEveryLeagueSoon, {});
    return null;
  },
});
