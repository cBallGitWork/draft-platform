import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type QueryCtx } from "../_generated/server";
import { hasBegun } from "../gameweekScorer/gameweekScores";
import { openLeagues } from "../gameweeks/beginNow";
import { testGameweekHow } from "../schema";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { datedCodes, gameweekFixtures } from "../football/matches/fixtures";
import { logFailure } from "../shared/errors";
import { teamsOf } from "../shared/leagueAccess";
import { castMatch } from "./matchSteps";
import { recordingFor } from "./recording";

// A gameweek played or ended in test mode, step by step (spec/20 S20.48, S20.50), once
// startGameweek.ts has begun it: the deadline's lineups in every league, the live scores, full time
// in every match, the final table and the bids. Each step is a transaction of its own and may be
// repeated, so a run stopped part-way is carried on from where it was. One league's fault is logged
// and the league named; the others carry on.

const leagueStep = { runId: v.id("testGameweeks"), leagueId: v.id("leagues") };

async function runOf(ctx: QueryCtx, runId: Id<"testGameweeks">): Promise<Doc<"testGameweeks">> {
  const run = await ctx.db.get("testGameweeks", runId);
  if (run === null) throw new Error(`Test gameweek ${runId} is gone`);
  return run;
}

/** What a run plays, and in which leagues: every open one with a team. */
const toPlayShape = v.object({
  gameweek: v.number(),
  how: testGameweekHow,
  anyEnded: v.boolean(),
  /** The leagues left behind before it stopped, by name, where a step that failed isn't taken again. */
  alreadyLeft: v.array(v.string()),
  leagues: v.array(v.object({ leagueId: v.id("leagues"), name: v.string() })),
  matches: v.array(v.object({ fixtureCode: v.number(), recorded: v.optional(castMatch) })),
});
type ToPlay = Infer<typeof toPlayShape>;

export const toPlay = internalQuery({
  args: { runId: v.id("testGameweeks") },
  returns: toPlayShape,
  handler: async (ctx, { runId }): Promise<ToPlay> => {
    refuseUnlessE2E();
    const { gameweek, how, fixtureCodes, leaguesLeft = [] } = await runOf(ctx, runId);
    const leagues: ToPlay["leagues"] = [];
    for (const { _id: leagueId, name } of await openLeagues(ctx)) if ((await teamsOf(ctx, leagueId)).length > 0) leagues.push({ leagueId, name });
    const matches =
      how === "recording"
        ? (await recordingFor(ctx, gameweek)).matches.map((recorded) => ({ fixtureCode: recorded.fixtureCode, recorded }))
        : datedCodes(await gameweekFixtures(ctx, gameweek, "some wouldn't end")).map((fixtureCode) => ({ fixtureCode }));
    const anyEnded = fixtureCodes.length > 0;
    return { gameweek, how, anyEnded, alreadyLeft: anyEnded ? leaguesLeft : [], leagues, matches };
  },
});

/** Plays the run out. Anything that stops it is kept on its row, for the panel to say. */
export const run = internalAction({
  args: { runId: v.id("testGameweeks") },
  returns: v.null(),
  handler: async (ctx, { runId }) => {
    refuseUnlessE2E();
    try {
      const { gameweek, how, anyEnded, alreadyLeft, leagues, matches } = await ctx.runQuery(internal.e2e.gameweekRun.toPlay, { runId });
      const left = new Set(alreadyLeft);
      const moved = () => ctx.runMutation(internal.e2e.gameweekRun.moved, { runId, leaguesLeft: [...left] });
      const inEachLeague = async (what: string, step: (leagueId: Id<"leagues">) => Promise<unknown>) => {
        for (const { leagueId, name } of leagues) {
          try {
            // A step says false where it could tell the league wasn't settled.
            if ((await step(leagueId)) === false) throw new Error("it didn't settle");
          } catch (error: unknown) {
            logFailure(`${name}'s ${what} in gameweek ${gameweek}, in test mode, failed`, error);
            left.add(name);
          }
          await moved();
        }
      };
      const scoreLive = (gameweeks: number[]) =>
        inEachLeague("live scores", (leagueId) => ctx.runMutation(internal.table.liveScores.scoreLeague, { leagueId, gameweeks }));

      if (!anyEnded) {
        await inEachLeague("deadline", (leagueId) => ctx.runMutation(internal.e2e.gameweekRun.keepDeadline, { runId, leagueId }));
        if (how === "recording") {
          for (const { recorded } of matches) if (recorded !== undefined) await ctx.runMutation(internal.e2e.matchSteps.goLive, { match: recorded });
          await moved();
          await scoreLive([gameweek]);
        }
      }
      // Gone before full time, so no rescore asked for since can bring a live row back.
      await scoreLive([]);
      for (const match of matches) await ctx.runMutation(internal.e2e.matchSteps.endMatch, { runId, ...match });
      await inEachLeague("final scores", (leagueId) => ctx.runMutation(internal.e2e.gameweekRun.storeScores, { runId, leagueId }));
      if (how === "recording") {
        await inEachLeague("bids", async (leagueId) => {
          const ready = await ctx.runMutation(internal.waivers.bringRunForward.readyForRun, { leagueId });
          if (ready === null) return true;
          await ctx.runAction(internal.waivers.waiverRunRetries.runWithRetries, { leagueId, ...ready });
          return await ctx.runQuery(internal.waivers.bringRunForward.madeSince, { leagueId, at: ready.at });
        });
      }
      await ctx.runMutation(internal.e2e.gameweekRun.finish, { runId, leaguesLeft: [...left] });
    } catch (error: unknown) {
      await ctx.runMutation(internal.e2e.gameweekRun.stop, { runId, problem: logFailure("A gameweek in test mode stopped part-way", error) });
    }
    return null;
  },
});

/** The league's lineups at the deadline this run recorded for it: the auto team's set, then every
 *  bench kept with its stars, as the recorder asks at a deadline of its own. Once only: nothing for
 *  a deadline recorded before the run, or with its stars kept already. */
export const keepDeadline = internalMutation({
  args: leagueStep,
  returns: v.null(),
  handler: async (ctx, { runId, leagueId }) => {
    refuseUnlessE2E();
    const { gameweek, startedAt } = await runOf(ctx, runId);
    const passed = await ctx.db
      .query("passedDeadlines")
      .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek))
      .unique();
    const kept = await ctx.db
      .query("deadlineStars")
      .withIndex("by_leagueId_and_gameweek_and_teamId", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek))
      .first();
    if (passed?.recordedAt !== startedAt || kept !== null) return null;
    await ctx.runMutation(internal.lineup.autoTeam.atDeadline, { leagueId, gameweek });
    await ctx.runMutation(internal.stars.deadlineStars.storeLeague, { leagueId, gameweek });
    return null;
  },
});

/** The league's final scores stored; whether they are, in a league that scores the gameweek. */
export const storeScores = internalMutation({
  args: leagueStep,
  returns: v.boolean(),
  handler: async (ctx, { runId, leagueId }): Promise<boolean> => {
    refuseUnlessE2E();
    const { gameweek } = await runOf(ctx, runId);
    await ctx.runMutation(internal.table.finalScores.storeLeague, { leagueId });
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null || !(await hasBegun(ctx, league, gameweek))) return true;
    const stored = await ctx.db
      .query("finalScores")
      .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek))
      .first();
    return stored !== null;
  },
});

/** A step has finished, so the run is still going, but for the `leaguesLeft` so far, by name. */
export const moved = internalMutation({
  args: { runId: v.id("testGameweeks"), leaguesLeft: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { runId, leaguesLeft }) => {
    refuseUnlessE2E();
    await ctx.db.patch("testGameweeks", runId, { movedAt: Date.now(), leaguesLeft });
    return null;
  },
});

/** The run is done, but for the `leaguesLeft`, by name. */
export const finish = internalMutation({
  args: { runId: v.id("testGameweeks"), leaguesLeft: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { runId, leaguesLeft }) => {
    refuseUnlessE2E();
    await ctx.db.patch("testGameweeks", runId, { state: "done", movedAt: Date.now(), problem: undefined, leaguesLeft });
    return null;
  },
});

/** The run stopped part-way: pressing again carries it on. */
export const stop = internalMutation({
  args: { runId: v.id("testGameweeks"), problem: v.string() },
  returns: v.null(),
  handler: async (ctx, { runId, problem }) => {
    refuseUnlessE2E();
    await ctx.db.patch("testGameweeks", runId, { state: "stopped", movedAt: Date.now(), problem });
    return null;
  },
});
