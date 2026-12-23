import { v } from "convex/values";
import { internal } from "../../_generated/api";
import { internalAction, internalMutation, internalQuery, type ActionCtx, type QueryCtx } from "../../_generated/server";
import { statCorrectionWindowMs } from "../../admin/platformSettings";
import { inPremierLeague } from "../../shared/competitions";
import { LIVE_WINDOW_MS } from "../../shared/dueMatches";
import { logFailure } from "../../shared/errors";
import { currentFixtures } from "../../shared/fixtures";
import { recordHeldFinals } from "../../stats/gameweekFinals";
import { statusOf } from "../../stats/matchStats";
import { getData, sportmonksToken } from "./sportmonks";
import { onPlayerStats, storeMatch } from "./sportmonksLive";
import { calledNeverPlayed } from "./sportmonksMatch";
import { SPORTMONKS, type RawFixture } from "./sportmonksRaw";
import { liveFixturesUrl } from "./sportmonksUrls";

// This season's played matches loaded from Sportmonks by hand (#3446, spec/20 S20.39), after a fresh
// start has emptied the site and the six-hourly read has filled its clubs, players and matches:
//   npx convex run football/sportmonks/sportmonksReload:season '{"competition":8}'
// Each match over and past its correction window, and not locked, is read as late stats read one
// and locked at once, its full time and lock dated from its kickoff and never from the load. A match
// still inside its window is left to late stats, and so is one Sportmonks calls abandoned or
// awarded, whose mark tells the leagues (match/abandonedMatches.ts). Nothing follows from a match: no email or
// letter goes, and no league, total or star moves until the last is in. Then each gameweek now final
// is dated by its last lock, one already dated kept, and season totals, points and stars are worked
// out once.
//
// Each step reads `MATCHES_A_CALL` in one call and schedules the next. What is held says what is
// left, so a run that stopped, whether Sportmonks refused a call, its next step was cancelled on
// Convex's Schedules page or `atMost` was reached, is carried on by running it again, and one run
// twice changes nothing. `'{"competition":8,"atMost":10}'` loads ten and stops, to try it: totals,
// points and stars wait for the run that finishes.

/** Matches read in one call and written in one step. One is about 130 KB before its commentary, so
 *  this keeps a call near 2 MB, where the 50 Sportmonks allows would be over 6. */
export const MATCHES_A_CALL = 10;

/** Loads `competition`'s matches still to load, from the lowest id past `after`, at most `atMost`. */
export const season = internalAction({
  args: { competition: v.number(), after: v.optional(v.number()), atMost: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { competition, after, atMost }) => {
    const token = sportmonksToken();
    if (token === null) throw new Error(`This deployment has no ${SPORTMONKS} token, so no season can be loaded`);
    const most = Math.min(MATCHES_A_CALL, atMost ?? MATCHES_A_CALL);
    const now = Date.now();
    const left = await ctx.runQuery(internal.football.sportmonks.sportmonksReload.toLoad, { competition, now });
    const codes = left.filter((code) => after === undefined || code > after).slice(0, most);
    if (codes.length > 0) await loadMatches(ctx, token, competition, codes, now);
    if (codes.length < most) {
      await ctx.runMutation(internal.football.sportmonks.sportmonksReload.finish, { competition });
    } else if (atMost === undefined || atMost > most) {
      const next = { competition, after: codes.at(-1), ...(atMost !== undefined && { atMost: atMost - most }) };
      await ctx.scheduler.runAfter(0, internal.football.sportmonks.sportmonksReload.season, next);
    }
    return null;
  },
});

/** The matches a load still has to do, by id. */
export const toLoad = internalQuery({
  args: { competition: v.number(), now: v.number() },
  returns: v.array(v.number()),
  handler: (ctx, { competition, now }) => matchesToLoad(ctx, competition, now),
});

/** `competition`'s matches in a gameweek, over and past their correction window by `now`, and not
 *  locked. One held with no matches at all is a mistake in the command, or a load before its
 *  matches were read. */
async function matchesToLoad(ctx: QueryCtx, competition: number, now: number): Promise<number[]> {
  const held = await currentFixtures(ctx, undefined, undefined, competition);
  if (held.length === 0) throw new Error(`Competition ${competition} holds no matches, so none can be loaded`);
  const overBy = now - LIVE_WINDOW_MS - (await statCorrectionWindowMs(ctx));
  const found: number[] = [];
  for (const { code, gameweek, kickoff } of held) {
    if (gameweek === null || kickoff === null || kickoff > overBy) continue;
    if ((await statusOf(ctx, code))?.state !== "locked") found.push(code);
  }
  return found.sort((a, b) => a - b);
}

/** These matches read in one call and each written: one that fails, or isn't whole, is logged and
 *  the rest go on. A call Sportmonks refuses throws, which stops the load where it is. */
async function loadMatches(ctx: ActionCtx, token: string, competition: number, codes: number[], readAt: number): Promise<void> {
  const { data } = await getData<RawFixture[]>(liveFixturesUrl(codes), token);
  for (const fixtureCode of codes) {
    try {
      const raw = data.find(({ id }) => id === fixtureCode);
      const called = raw === undefined || !inPremierLeague({ competition }) ? null : calledNeverPlayed(raw.state_id);
      if (called !== null) throw new Error(`${SPORTMONKS} calls it ${called}, so it is left to late stats`);
      const { score, records } = await storeMatch(ctx, competition, fixtureCode, data, readAt);
      if (records === null || score.state !== "fullTime") throw new Error(`${SPORTMONKS} has it as ${score.state}`);
      const { state } = await onPlayerStats(() =>
        ctx.runMutation(internal.stats.matchStats.upsertMatch, { fixtureCode, competition, readAt, records: records(), loading: true }),
      );
      if (state !== "locked") throw new Error("a man who played has no stats yet, so late stats read it on");
    } catch (error: unknown) {
      logFailure(`match ${fixtureCode} wasn't loaded and locked`, error);
    }
  }
}

/** The load's end: each gameweek now final dated, then, in jobs of their own, season totals with
 *  season points after them, and stars. The gameweeks go first, as which scoring version prices one
 *  hangs on when it went final (S14.39). All are the Premier League's alone (S20.39). Says, in the
 *  log, which matches are still not locked. */
export const finish = internalMutation({
  args: { competition: v.number() },
  returns: v.null(),
  handler: async (ctx, { competition }) => {
    const left = await matchesToLoad(ctx, competition, Date.now());
    console.log(`Season load, competition ${competition}: done, ${left.length === 0 ? "every match locked" : `these not locked: ${left.join(", ")}`}`);
    if (!inPremierLeague({ competition })) return null;
    await recordHeldFinals(ctx);
    await ctx.scheduler.runAfter(0, internal.stats.seasonStats.rebuild, { cursor: null });
    await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshAll, { cursor: null });
    return null;
  },
});
