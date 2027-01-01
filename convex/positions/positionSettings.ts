import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type QueryCtx } from "../_generated/server";
import { leagueDeadlinesIn, scheduledMatches } from "../gameweeks/leagueDeadlines";
import { latestOf, type ScheduledMatch } from "../gameweeks/deadline";
import { everyLeague } from "../shared/cappedRead";
import { adminOf, refuse } from "../shared/leagueAccess";
import { savedSetting, saveSetting } from "../shared/platformSettingRows";
import { FIRST_THRESHOLDS, type ChangeThresholds } from "./positionChanges";
import { START_WINDOW, type ApproveMode, type PositionInputs } from "./positions";
import { approveMode, changeThresholds } from "../schema";
import { internal } from "../_generated/api";

// How positions from starts count and change, platform-wide (spec/06): the admin's settings, his
// alone to change and saved with every platform setting (#200), and the gameweek boundary changes
// are judged at.

/** Positions from real starts count at once until the admin says otherwise (spec/06 `S06.22`). */
const FIRST_APPROVE_MODE: ApproveMode = "countAtOnce";

/** Why thresholds are refused, as the admin is told it. */
export const thresholdRefusals = {
  flagAfter: "Flag a position after a whole number of starts, 1 or more.",
  removeAfter: "Remove a position after a whole number of starts, more than it takes to flag it.",
  pastWindow: `Remove a position after ${START_WINDOW} starts at most: no more are held.`,
} as const;

/** Whether positions from starts wait for his approval or count at once (spec/06). */
export const setApproveMode = mutation({
  args: { approveMode },
  returns: v.null(),
  handler: async (ctx, { approveMode: mode }) => {
    await adminOf(ctx);
    await saveSetting(ctx, "positionsApproveMode", mode);
    await ctx.runMutation(internal.positions.positionWarnings.warnEveryLeagueSoon, {});
    await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshMoved, { cursor: null });
    return null;
  },
});

/** How many starts in a row elsewhere flag a position from starts, and how many remove it
 *  (spec/06, When positions change). A run can't pass the starts held, so a longer one is refused. */
export const setChangeThresholds = mutation({
  args: changeThresholds.fields,
  returns: v.null(),
  handler: async (ctx, { flagAfter, removeAfter }) => {
    await adminOf(ctx);
    if (!Number.isInteger(flagAfter) || flagAfter < 1) refuse(thresholdRefusals.flagAfter);
    if (!Number.isInteger(removeAfter) || removeAfter <= flagAfter) refuse(thresholdRefusals.removeAfter);
    if (removeAfter > START_WINDOW) refuse(thresholdRefusals.pastWindow);
    await saveSetting(ctx, "positionsFlagAfter", flagAfter);
    await saveSetting(ctx, "positionsRemoveAfter", removeAfter);
    await ctx.runMutation(internal.positions.positionWarnings.warnEveryLeagueSoon, {});
    await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshMoved, { cursor: null });
    return null;
  },
});

/** Everything `positionsOf` reads besides a player's own row. */
export type HowPositionsCount = Pick<PositionInputs, "approveMode" | "thresholds" | "judgedBefore">;

/** Whose deadlines a position change counts from (spec/06, When positions change): one league's
 *  own, or, for what no one league owns (the admin's queue, each player's stars), every league's,
 *  so a change shows there once it counts in any league. */
export type PositionsFor = Id<"leagues"> | typeof EVERY_LEAGUE;
export const EVERY_LEAGUE = "every league";

/** Each request's answers, so a query asking for many teams or players works the cut-off out once
 *  per league, not once per call: a request's ctx lives only as long as it does. */
const answeredIn = new WeakMap<QueryCtx, Map<PositionsFor, Promise<HowPositionsCount>>>();

/** A caller that has read the season's `matches` already hands them in, so they are read once. */
export function howPositionsCount(ctx: QueryCtx, positionsFor: PositionsFor, matches?: ScheduledMatch[]): Promise<HowPositionsCount> {
  let answers = answeredIn.get(ctx);
  if (answers === undefined) answeredIn.set(ctx, (answers = new Map()));
  let answer = answers.get(positionsFor);
  if (answer === undefined) answers.set(positionsFor, (answer = workedOut(ctx, positionsFor, matches)));
  return answer;
}

async function workedOut(ctx: QueryCtx, positionsFor: PositionsFor, matches?: ScheduledMatch[]): Promise<HowPositionsCount> {
  const [mode, thresholds, leaving] = await Promise.all([savedSetting(ctx, "positionsApproveMode"), thresholdsNow(ctx), leavingRow(ctx)]);
  return {
    approveMode: mode ?? leaving?.approveMode ?? FIRST_APPROVE_MODE,
    thresholds,
    judgedBefore: await judgedBefore(ctx, positionsFor, matches),
  };
}

/** The admin's thresholds now (`setChangeThresholds`), without the rest `howPositionsCount` works out. */
export async function thresholdsNow(ctx: QueryCtx): Promise<ChangeThresholds> {
  const [flagAfter, removeAfter, leaving] = await Promise.all([savedSetting(ctx, "positionsFlagAfter"), savedSetting(ctx, "positionsRemoveAfter"), leavingRow(ctx)]);
  return {
    flagAfter: flagAfter ?? leaving?.flagAfter ?? FIRST_THRESHOLDS.flagAfter,
    removeAfter: removeAfter ?? leaving?.removeAfter ?? FIRST_THRESHOLDS.removeAfter,
  };
}

/** Positions change only between gameweeks (spec/06): the starts judged are those before the last
 *  of the league's own deadlines the newest good positions sync ran after, so a sync within a
 *  gameweek moves nothing. Never FPL's deadline: "we never use fpl deadline, thats their game"
 *  (Craig, 1 Nov 2026; #895), so a player's positions can differ between leagues until each has
 *  passed its deadline. The sync's time stands in for the clock, which a query can't read. Null,
 *  judging every start, before any sync or the league's first deadline (docs/positions.md, When
 *  positions change). For every league, the latest any of them has passed. */
async function judgedBefore(ctx: QueryCtx, positionsFor: PositionsFor, heldMatches?: ScheduledMatch[]): Promise<number | null> {
  const newestSync = await newestGoodSync(ctx);
  if (newestSync === null) return null;
  const leagueIds = positionsFor === EVERY_LEAGUE ? await everyLeagueId(ctx) : [positionsFor];
  const matches = heldMatches ?? (await scheduledMatches(ctx));
  const passed: number[] = [];
  for (const leagueId of leagueIds) {
    for (const deadline of (await leagueDeadlinesIn(ctx, leagueId, matches)).values()) {
      if (deadline !== null && deadline <= newestSync.ranAt) passed.push(deadline);
    }
  }
  return latestOf(passed);
}

async function everyLeagueId(ctx: QueryCtx): Promise<Id<"leagues">[]> {
  const leagues = await everyLeague(ctx, "so a position change could be judged at the wrong deadline");
  return leagues.map(({ _id }) => _id);
}

/** How many of the newest positions syncs are looked through for one that read its starts: run
 *  daily, a thousand failing in a row is years of a feed nobody fixed. Past it this throws rather than judge every start as if none had run (#214). */
export const SYNCS_SEARCHED_MOST = 1000;

/** The newest sync that read its starts, whichever competition's: it stands in for the clock alone.
 *  A failed one read nothing, so it moves no boundary. Reads newest first and stops at the first good one, so it usually reads a single row. */
async function newestGoodSync(ctx: QueryCtx): Promise<Doc<"sportmonksPositionsSyncs"> | null> {
  let read = 0;
  for await (const sync of ctx.db.query("sportmonksPositionsSyncs").order("desc")) {
    if (sync.outcome.ok) return sync;
    read += 1;
    if (read === SYNCS_SEARCHED_MOST) throw new Error(`None of the newest ${SYNCS_SEARCHED_MOST} positions syncs read its starts`);
  }
  return null;
}

/** The settings' old one-row table, leaving (#200): a setting not yet saved in `platformSettings`
 *  is read from it, so nothing the admin set is lost before positionSettingsMove.ts runs. */
export function leavingRow(ctx: QueryCtx) {
  return ctx.db.query("positionSettings").unique();
}
