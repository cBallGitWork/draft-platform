import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { takeAllOrThrow } from "../shared/cappedRead";
import { MOST_TEAMS } from "../leagues/leagueLimits";
import { gameweekFixtures, isPostponedFixture, seasonFixtures } from "../football/matches/fixtures";
import { finishedSeasonOf } from "../gameweeks/passedDeadlines";
import { readOnce } from "../shared/readOnce";
import type { PlayerCode } from "../football/clubs/players";
import { handSetOf, isAbandoned, MATCH_RECORDS_MOST, matchRecordsOf, statusOf } from "../stats/matchRecordReads";
import { MINUTES_STAT } from "../stats/matchRecords";

// The gameweek's matches as held, for the scorer (teamGameweek.ts) and the screens that read them:
// each match's state, its records and the league's overrides in it, and the predicates on them.
// Plain helpers: no Convex function lives here.

/** One of the gameweek's matches as held: its state, if read at full time, whether it is marked
 *  abandoned, its records, and the league's overrides of men's points in it (#32). */
export interface HeldMatch {
  fixture: Doc<"fixtures">;
  status: Doc<"matchStatsStatus"> | null;
  /** Marked abandoned, or called awarded: it counts as never played (spec/05 S05.6, S05.70). */
  abandoned: boolean;
  records: Map<PlayerCode, Doc<"playerMatchStats">>;
  overrides: Map<PlayerCode, number>;
  /** The men whose minutes the admin set to 0 by hand: they never came on, so auto-subs cover them
   *  in every league (spec/05 Auto-subs, spec/07 S07.17; #4460). */
  noMinutesByHand: ReadonlySet<PlayerCode>;
}

/** The gameweek's fixtures the feed still sends. */
export function heldFixtures(ctx: QueryCtx, gameweek: number): Promise<Doc<"fixtures">[]> {
  return gameweekFixtures(ctx, gameweek, "its points would be cut short");
}

/** A gameweek's matches as the league plays it, by gameweek: those the feed still sends (`heldFixtures`),
 *  or once its season is over its own season's, all dropped since, never a later season's of the
 *  same number (`finishedSeasonOf`, #4348, #4365). */
export type LeagueFixtures = (gameweek: number) => Promise<Doc<"fixtures">[]>;

/** The league's `LeagueFixtures`: a finished season's matches are read once, however many gameweeks ask.
 *  Past a read's cap it throws, its message ending in `why`: what the caller would get wrong. */
export async function leagueFixtures(ctx: QueryCtx, leagueId: Id<"leagues">, why = "its points would be cut short"): Promise<LeagueFixtures> {
  const finished = await finishedSeasonOf(ctx, leagueId);
  if (finished === null) return (gameweek) => gameweekFixtures(ctx, gameweek, why);
  const season = readOnce(() => seasonFixtures(ctx, finished, why));
  return async (gameweek) => (await season(null)).filter((fixture) => fixture.gameweek === gameweek);
}

/** The fixtures' matches, each with its state, its records and the league's overrides in it. */
export async function heldMatches(ctx: QueryCtx, leagueId: Id<"leagues">, fixtures: readonly Doc<"fixtures">[]): Promise<HeldMatch[]> {
  return Promise.all(
    fixtures.map(async (fixture) => {
      const rows = await matchRecordsOf(ctx, fixture.code, "its points");
      return {
        fixture,
        status: await statusOf(ctx, fixture.code),
        abandoned: await isAbandoned(ctx, fixture.code),
        records: new Map(rows.map((row) => [row.playerCode, row])),
        overrides: await overridesIn(ctx, leagueId, fixture.code),
        noMinutesByHand: await noMinutesByHandIn(ctx, fixture.code),
      };
    }),
  );
}

/** The men in the match whose minutes the admin set to 0 by hand (`S07.17`). */
export async function noMinutesByHandIn(ctx: QueryCtx, fixtureCode: number): Promise<Set<PlayerCode>> {
  const figures = await handSetOf(ctx, fixtureCode);
  return new Set(figures.filter((figure) => figure.stat === MINUTES_STAT && figure.value === 0).map((figure) => figure.playerCode));
}

/** The most overrides a league holds in one match: one a man, as many as the records allow. More
 *  throws, never a silent cut. */
export const MATCH_OVERRIDES_MOST = MATCH_RECORDS_MOST;

/** The league's overrides of men's points in the match (#32), as held. Past MATCH_OVERRIDES_MOST it
 *  throws, its message ending in `why`: what the caller would cut short. */
export function overrideRowsIn(ctx: QueryCtx, leagueId: Id<"leagues">, fixtureCode: number, why: string): Promise<Doc<"pointsOverrides">[]> {
  return takeAllOrThrow(
    ctx.db
      .query("pointsOverrides")
      .withIndex("by_leagueId_and_fixtureCode_and_playerCode", (q) => q.eq("leagueId", leagueId).eq("fixtureCode", fixtureCode)),
    MATCH_OVERRIDES_MOST,
    `League ${leagueId} holds more than ${MATCH_OVERRIDES_MOST} overrides in match ${fixtureCode}, so ${why}`,
  );
}

/** The league's overrides of men's points in the match, by player. */
export async function overridesIn(ctx: QueryCtx, leagueId: Id<"leagues">, fixtureCode: number): Promise<Map<PlayerCode, number>> {
  const rows = await overrideRowsIn(ctx, leagueId, fixtureCode, "its points would be cut short");
  return new Map(rows.map((row) => [row.playerCode, row.points]));
}

/** The league's override of one man's points in one match, with its reason, or null with none. */
export function overrideOf(ctx: QueryCtx, leagueId: Id<"leagues">, fixtureCode: number, playerCode: PlayerCode): Promise<Doc<"pointsOverrides"> | null> {
  return ctx.db
    .query("pointsOverrides")
    .withIndex("by_leagueId_and_fixtureCode_and_playerCode", (q) => q.eq("leagueId", leagueId).eq("fixtureCode", fixtureCode).eq("playerCode", playerCode))
    .unique();
}

/** The league's overrides of teams' totals in the gameweek (#903, spec/14 S14.3): each team's
 *  row, by team: one a team at most, so the league's most teams bound them. More throws, never a
 *  silent cut. */
export async function teamOverridesIn(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number): Promise<Map<Id<"teams">, Doc<"teamOverrides">>> {
  const rows = await takeAllOrThrow(
    ctx.db.query("teamOverrides").withIndex("by_leagueId_and_gameweek_and_teamId", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek)),
    MOST_TEAMS,
    `League ${leagueId} holds more than ${MOST_TEAMS} team overrides in gameweek ${gameweek}, so its totals would be cut short`,
  );
  return new Map(rows.map((row) => [row.teamId, row]));
}

/** A match read at full time has a state; one still live has none (liveStats.ts). */
export const isFinished = (match: HeldMatch) => match.status !== null;
/** Postponed and not rearranged into its gameweek (../football/matches/fixtures.ts). */
export const isPostponed = (match: Pick<HeldMatch, "fixture">) => isPostponedFixture(match.fixture);
/** Its corrections window shut: nothing changes its points after (spec/07). */
export const isMatchFinal = (match: Pick<HeldMatch, "status">) => match.status?.state === "locked";
