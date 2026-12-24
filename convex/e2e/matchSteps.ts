import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { longestLockWaitMs } from "../admin/platformSettings";
import { scoreOf, writeScore } from "../football/matches/matchScores";
import { matchOver } from "../gameweeks/gameweekEnd";
import { clearMark, isCurrent, lockUnplayed } from "../match/abandonedMatches";
import { playerMatchRecord } from "../schema";
import { MATCH_MINUTES } from "../scouting/per90Figures";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { refuseUnlessE2E } from "../shared/e2eGate";
import { fixtureByCode, matchName } from "../football/matches/fixtures";
import { clubsByCode } from "../football/clubs/players";
import { askToStoreFinalGameweeks } from "../stats/gameweekFinals";
import { abandonedOf, matchRecordsOf, statusOf } from "../stats/matchRecordReads";
import type { PlayerMatchRecord } from "../stats/matchRecords";
import type { CastMatch } from "./recording";

// One match's steps in a gameweek test mode plays or ends (spec/20 S20.46 to S20.48, S20.50), through the
// app's own writers, so what follows a real match follows it. Each may be repeated.

/** A match as its recording has it (recording.ts). */
export const castMatch = v.object({ fixtureCode: v.number(), homeGoals: v.number(), awayGoals: v.number(), records: v.array(playerMatchRecord) });

/** Written as the live tick writes: the real feed's own writes are held off (shared/testGameweeks.ts). */
const asLive = () => ({ competition: PREMIER_LEAGUE, readAt: Date.now() });

/** The match being played, its live score and stats in. */
export const goLive = internalMutation({
  args: { match: castMatch },
  returns: v.null(),
  handler: async (ctx, { match: { records, ...score } }) => {
    refuseUnlessE2E();
    // One already over, abandoned say, has nothing live to show.
    if ((await scoreOf(ctx, score.fixtureCode))?.state === "fullTime") return null;
    await writeScore(ctx, { ...score, ...asLive(), readBy: "live", state: "live", minutes: MATCH_MINUTES });
    if (records.length > 0) await ctx.runMutation(internal.stats.liveStats.upsertLive, { fixtureCode: score.fixtureCode, ...asLive(), minute: MATCH_MINUTES, records, inTestMode: true });
    return null;
  },
});

/** Ends the match, its points final: as `recorded` has it, or for Full time with the score and stats
 *  it has, 0-0 with none. It is over and locked afterwards, or this throws and nothing changed. */
export const endMatch = internalMutation({
  args: { runId: v.id("testGameweeks"), fixtureCode: v.number(), recorded: v.optional(castMatch) },
  returns: v.null(),
  handler: async (ctx, { runId, fixtureCode, recorded }) => {
    refuseUnlessE2E();
    const run = await ctx.db.get("testGameweeks", runId);
    if (run === null || run.fixtureCodes.includes(fixtureCode)) return null;
    const match = await fixtureByCode(ctx, fixtureCode);
    if (match === null || !isCurrent(match)) throw new Error(`Match ${fixtureCode} isn't in a gameweek this season`);
    if (!(await isFinished(ctx, match))) {
      const mark = await abandonedOf(ctx, fixtureCode);
      // Marked, yet not over: it has kicked off again since, so it is played like any other.
      if (mark !== null) await clearMark(ctx, mark, match);
      await finish(ctx, match, recorded);
      if (!(await isFinished(ctx, match))) throw new Error(`${await matchName(clubsByCode(ctx), match)} couldn't be finished, as some of its stats aren't whole`);
    }
    await ctx.db.patch("testGameweeks", runId, { fixtureCodes: [...run.fixtureCodes, fixtureCode], movedAt: Date.now() });
    return null;
  },
});

const isFinished = async (ctx: QueryCtx, match: Doc<"fixtures">) => (await statusOf(ctx, match.code))?.state === "locked" && (await matchOver(ctx, match)) !== null;

async function finish(ctx: MutationCtx, { code: fixtureCode, gameweek }: Doc<"fixtures">, recorded: CastMatch | undefined): Promise<void> {
  const { homeGoals, awayGoals } = recorded ?? (await scoreOf(ctx, fixtureCode)) ?? { homeGoals: null, awayGoals: null };
  await writeScore(ctx, { fixtureCode, ...asLive(), readBy: "live", state: "fullTime", homeGoals: homeGoals ?? 0, awayGoals: awayGoals ?? 0, minutes: MATCH_MINUTES });
  if ((await statusOf(ctx, fixtureCode))?.state === "locked") return;
  const records = recorded?.records ?? (await heldWhole(ctx, fixtureCode));
  const now = Date.now();
  if (records.length === 0) {
    await lockUnplayed(ctx, fixtureCode, now);
    await askToStoreFinalGameweeks(ctx, [gameweek]);
    return;
  }
  await ctx.runMutation(internal.stats.matchStats.upsertMatch, { fixtureCode, ...asLive(), records, inTestMode: true });
  await ctx.runMutation(internal.stats.matchStats.lock, { fixtureCode, now: now + (await longestLockWaitMs(ctx)) });
}

/** The match's records as held, each taken as all there is of him: none is still to come. */
async function heldWhole(ctx: QueryCtx, fixtureCode: number): Promise<PlayerMatchRecord[]> {
  const rows = await matchRecordsOf(ctx, fixtureCode, "its full time");
  return rows.map(({ playerCode, started, played, stats, clubCode, formationPlace }) => ({
    playerCode, fixtureCode, started, played: played ?? false, arrived: true, stats, clubCode, formationPlace,
  }));
}
