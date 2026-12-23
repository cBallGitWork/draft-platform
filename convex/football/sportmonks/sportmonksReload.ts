import { v } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc } from "../../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type ActionCtx, type QueryCtx } from "../../_generated/server";
import { statCorrectionWindowMs } from "../../admin/platformSettings";
import { inPremierLeague } from "../../shared/competitions";
import { LIVE_WINDOW_MS } from "../../shared/dueMatches";
import { logFailure } from "../../shared/errors";
import { byKickoffOrder, currentFixtures, fixtureByCode, heldFixturesSeason, seasonFixtures } from "../../shared/fixtures";
import { seasonName } from "../../shared/time";
import { recordHeldFinals } from "../../stats/gameweekFinals";
import { statusOf } from "../../stats/matchRecordReads";
import { getData, sportmonksToken } from "./sportmonks";
import { onPlayerStats, storeMatch } from "./sportmonksLive";
import { calledNeverPlayed } from "./sportmonksMatch";
import { holdMen, openPastSeason } from "./sportmonksPastSeasons";
import { SPORTMONKS, type RawFixture } from "./sportmonksRaw";
import { liveFixturesUrl, pastFixturesUrl } from "./sportmonksUrls";

// A season's played matches loaded from Sportmonks by hand (#3446), after a fresh start has emptied
// the site and the six-hourly read has filled its clubs, players and matches: this season's (S20.39),
// then each past one, newest first (S20.40):
//   npx convex run football/sportmonks/sportmonksReload:season '{"competition":8}'
//   npx convex run football/sportmonks/sportmonksReload:season '{"competition":8,"season":2025}'
// Each match over and past its correction window, and not locked, is read as late stats read one
// and locked at once, its full time and lock dated from its kickoff and never from the load. A match
// still inside its window is left to late stats, and so is one Sportmonks calls abandoned or
// awarded, whose mark tells the leagues (match/abandonedMatches.ts). Nothing follows from a match:
// no email or letter goes, and no league, total or star moves until the last is in. Then each
// gameweek now final is dated by its last lock, one already dated kept, and season totals, points
// and stars are worked out once.
//
// A past season's first step holds its clubs and matches, and each match's men are held with it, all
// as dropped (sportmonksPastSeasons.ts). Its matches go newest first, so a man no longer in the league
// is held under his last club. It ends with that season's totals and points, and with stars too where
// it is last season, which they count until this one fills in (S05.67).
//
// Each step reads `MATCHES_A_CALL` in one call and schedules the next. What is held says what is
// left, so a run that stopped, whether Sportmonks refused a call, its next step was cancelled on
// Convex's Schedules page or `atMost` was reached, is carried on by running it again, and one run
// twice changes nothing. `'{"competition":8,"atMost":10}'` loads ten and stops, to try it: totals,
// points and stars wait for the run that finishes.

/** Matches read in one call and written in one step. One is about 130 KB before its commentary, so
 *  this keeps a call near 2 MB, where the 50 Sportmonks allows would be over 6. */
export const MATCHES_A_CALL = 10;

/** Which season a load is of: this one, or the past one `season` names by the year it starts. */
const loadOf = { competition: v.number(), season: v.optional(v.number()) };
type LoadOf = { competition: number; season?: number };

/** Loads `competition`'s matches still to load, from the one past `after` in the load's order, at
 *  most `atMost`. */
export const season = internalAction({
  args: { ...loadOf, after: v.optional(v.number()), atMost: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { after, atMost, ...load }) => {
    const token = sportmonksToken();
    if (token === null) throw new Error(`This deployment has no ${SPORTMONKS} token, so no season can be loaded`);
    const most = Math.min(MATCHES_A_CALL, atMost ?? MATCHES_A_CALL);
    const now = Date.now();
    if (load.season !== undefined && after === undefined) await openPastSeason(ctx, token, load.competition, load.season, now);
    const left = await ctx.runQuery(internal.football.sportmonks.sportmonksReload.toLoad, { ...load, now, after });
    const codes = left.slice(0, most);
    if (codes.length > 0) await loadMatches(ctx, token, load, codes, now);
    if (codes.length < most) {
      await ctx.runMutation(internal.football.sportmonks.sportmonksReload.finish, load);
    } else if (atMost === undefined || atMost > most) {
      const next = { ...load, after: codes.at(-1), ...(atMost !== undefined && { atMost: atMost - most }) };
      await ctx.scheduler.runAfter(0, internal.football.sportmonks.sportmonksReload.season, next);
    }
    return null;
  },
});

/** The matches a load still has to do past `after`, in its order. */
export const toLoad = internalQuery({
  args: { ...loadOf, now: v.number(), after: v.optional(v.number()) },
  returns: v.array(v.number()),
  handler: (ctx, { now, after, ...load }) => matchesToLoad(ctx, load, now, after),
});

type Match = Pick<Doc<"fixtures">, "code" | "kickoff">;
/** This season's matches by id, whatever kickoff the six-hourly read moves meanwhile. */
const byId = (one: Match, other: Match) => one.code - other.code;
/** A past season's newest first, matches kicking off together by id. */
const newestFirst = (one: Match, other: Match) => byKickoffOrder(other, one) || byId(one, other);

/** The load's matches in a gameweek, over and past their correction window by `now`, and not
 *  locked, past `after` in its order. One held with no matches at all is a mistake in the command, or
 *  a load before its matches were read. */
async function matchesToLoad(ctx: QueryCtx, { competition, season: past }: LoadOf, now: number, after?: number): Promise<number[]> {
  const held =
    past === undefined ? await currentFixtures(ctx, undefined, undefined, competition) : await seasonFixtures(ctx, past, "the load would leave some out", competition);
  if (held.length === 0) throw new Error(`Competition ${competition} holds no matches, so none can be loaded`);
  const inOrder = past === undefined ? byId : newestFirst;
  const last = after === undefined ? null : await fixtureByCode(ctx, after, competition);
  const overBy = now - LIVE_WINDOW_MS - (await statCorrectionWindowMs(ctx));
  const found: number[] = [];
  for (const match of held.toSorted(inOrder)) {
    if (last !== null && inOrder(match, last) <= 0) continue;
    if (match.gameweek === null || match.kickoff === null || match.kickoff > overBy) continue;
    if ((await statusOf(ctx, match.code))?.state !== "locked") found.push(match.code);
  }
  return found;
}

/** These matches read in one call and each written: one that fails, or isn't whole, is logged and
 *  the rest go on. A call Sportmonks refuses throws, which stops the load where it is. */
async function loadMatches(ctx: ActionCtx, token: string, { competition, season: past }: LoadOf, codes: number[], readAt: number): Promise<void> {
  const { data } = await getData<RawFixture[]>(past === undefined ? liveFixturesUrl(codes) : pastFixturesUrl(codes), token);
  for (const fixtureCode of codes) {
    try {
      const raw = data.find(({ id }) => id === fixtureCode);
      const called = raw === undefined || !inPremierLeague({ competition }) ? null : calledNeverPlayed(raw.state_id);
      if (called !== null) throw new Error(`${SPORTMONKS} calls it ${called}${past === undefined ? ", so it is left to late stats" : ""}`);
      if (raw !== undefined && past !== undefined) await holdMen(ctx, competition, raw, readAt);
      const { score, records } = await storeMatch(ctx, competition, fixtureCode, data, readAt);
      if (records === null || score.state !== "fullTime") throw new Error(`${SPORTMONKS} has it as ${score.state}`);
      const { state } = await onPlayerStats(() =>
        ctx.runMutation(internal.stats.matchStats.upsertMatch, { fixtureCode, competition, readAt, records: records(), loading: true }),
      );
      if (state !== "locked") throw new Error(`a man who played has no stats yet${past === undefined ? ", so late stats read it on" : ": run the load again to ask once more"}`);
    } catch (error: unknown) {
      logFailure(`match ${fixtureCode} wasn't loaded and locked`, error);
    }
  }
}

/** The load's end: each gameweek now final dated, then, in jobs of their own, season totals with
 *  season points after them, and stars. The gameweeks go first, as which scoring version prices one
 *  hangs on when it went final (S14.39). A past season dates none, and moves stars only where it is
 *  last season. All are the Premier League's alone (S20.39). Says, in the log, which matches are
 *  still not locked. */
export const finish = internalMutation({
  args: loadOf,
  returns: v.null(),
  handler: async (ctx, load) => {
    const { competition, season: past } = load;
    const left = await matchesToLoad(ctx, load, Date.now());
    const named = past === undefined ? "" : `, ${seasonName(past)}`;
    console.log(`Season load, competition ${competition}${named}: done, ${left.length === 0 ? "every match locked" : `these not locked: ${left.join(", ")}`}`);
    if (!inPremierLeague({ competition })) return null;
    if (past === undefined) await recordHeldFinals(ctx);
    await ctx.scheduler.runAfter(0, internal.stats.seasonStats.rebuild, { cursor: null, ...(past !== undefined && { season: past }) });
    const held = await heldFixturesSeason(ctx);
    const starsCount = past === undefined || (held !== null && past === held - 1);
    if (starsCount) await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshAll, { cursor: null });
    return null;
  },
});
