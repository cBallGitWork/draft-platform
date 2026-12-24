import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { beginNow, earliestUnfinished, openLeagues } from "../gameweeks/beginNow";
import { nextToBegin, noDeadlineToComeRefusal } from "../gameweeks/setDeadline";
import { heldFixturesSeason } from "../football/matches/fixtures";
import { refuse } from "../shared/leagueAccess";
import { testGameweeksHeld } from "../shared/testGameweeks";
import { MINUTE_MS } from "../shared/time";
import { runMarksBackToNow } from "../waivers/bringRunForward";
import { recordingFor } from "./recording";

// How test mode's two buttons start (spec/20 S20.48, S20.50; #3075, #3084): "Play a gameweek" and
// "Full time". All that can refuse does so before the first write, and the start is one transaction,
// so a gameweek either starts whole or not at all; gameweekRun.ts then plays it out, step by step. A
// run stopped part-way is carried on by pressing again.

/** How long a run may go without finishing a step before it is taken as dead. */
export const STALE_AFTER_MS = 2 * MINUTE_MS;

/** Why neither button can start. */
export const startRefusals = {
  alreadyPlaying: (gameweek: number) => `Gameweek ${gameweek} is already being played. Give it a minute.`,
  stillPlaying: (gameweek: number) => `Gameweek ${gameweek} is still being played. Press Full time first.`,
  resultsMissing: (gameweek: number) => `Gameweek ${gameweek}'s results aren't loaded yet. Load them first.`,
  noneUnderWay: "No gameweek is under way.",
} as const;

type Run = Doc<"testGameweeks">;

/** This season's runs not yet done; refused while one is still going. */
async function unfinishedRuns(ctx: MutationCtx, now: number): Promise<Run[]> {
  const unfinished = [...(await testGameweeksHeld(ctx)).values()].filter(({ state }) => state !== "done");
  const going = unfinished.find(({ state, movedAt }) => state === "playing" && now - movedAt < STALE_AFTER_MS);
  if (going !== undefined) refuse(startRefusals.alreadyPlaying(going.gameweek));
  return unfinished;
}

const schedule = (ctx: MutationCtx, runId: Id<"testGameweeks">) => ctx.scheduler.runAfter(0, internal.e2e.gameweekRun.run, { runId });

/** Carries `run` on as `how` says: a stopped or dead Play may be ended by Full time. */
async function carryOn(ctx: MutationCtx, run: Run, how: Run["how"], now: number): Promise<number> {
  await ctx.db.patch("testGameweeks", run._id, { how, state: "playing", movedAt: now, problem: undefined });
  await schedule(ctx, run._id);
  return run.gameweek;
}

/** Begins the gameweek in every league at `now` and starts its run. */
async function start(ctx: MutationCtx, gameweek: number, how: Pick<Run, "how" | "recordedSeason">, now: number): Promise<number> {
  await beginNow(ctx, gameweek, now);
  const season = await heldFixturesSeason(ctx);
  if (season === null) throw new Error(`Gameweek ${gameweek} has begun with no season held`);
  await schedule(ctx, await ctx.db.insert("testGameweeks", { season, gameweek, ...how, state: "playing", fixtureCodes: [], startedAt: now, movedAt: now }));
  return gameweek;
}

/** Plays the next gameweek from last season's, or carries on the one stopped part-way; returns which. */
export async function startPlay(ctx: MutationCtx, now: number): Promise<number> {
  const stopped = (await unfinishedRuns(ctx, now)).find(({ how }) => how === "recording");
  if (stopped !== undefined) return await carryOn(ctx, stopped, "recording", now);
  const next = await nextToBegin(ctx, now);
  // One begun only in a league with a longer deadline is the next itself, so it may be played.
  const before = await earliestUnfinished(ctx, now);
  if (before !== null && (next === null || before.gameweek < next)) {
    refuse((before.resultsMissing ? startRefusals.resultsMissing : startRefusals.stillPlaying)(before.gameweek));
  }
  if (next === null) return refuse(noDeadlineToComeRefusal);
  const { recordedSeason } = await recordingFor(ctx, next);
  for (const { _id } of await openLeagues(ctx)) await runMarksBackToNow(ctx, _id, now);
  return await start(ctx, next, { how: "recording", recordedSeason }, now);
}

/** Ends the earliest gameweek begun that isn't over, a Play stopped part-way included, or with none
 *  finishes one stopped once its matches were over; returns which. */
export async function startFullTime(ctx: MutationCtx, now: number): Promise<number> {
  const unfinished = await unfinishedRuns(ctx, now);
  const underWay = await earliestUnfinished(ctx, now);
  if (underWay?.resultsMissing) refuse(startRefusals.resultsMissing(underWay.gameweek));
  const held = underWay === null
    ? unfinished[0]
    : (await testGameweeksHeld(ctx)).get(underWay.gameweek);
  if (held !== undefined) return await carryOn(ctx, held, "fullTime", now);
  if (underWay === null) return refuse(startRefusals.noneUnderWay);
  return await start(ctx, underWay.gameweek, { how: "fullTime" }, now);
}
