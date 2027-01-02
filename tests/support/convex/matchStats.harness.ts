// The match stats tests' shared setup: gameweek 6 as recorded (gw6.payloads.ts), served to the late
// stats' and live tick's reads, and Hull v Everton's records as the pure mapper gives them.

import type { Infer } from "convex/values";
import { vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { sides } from "../../../convex/football/feed/sportmonks";
import { liveFixturesUrl, liveStandingsUrl, SPORTMONKS_TOKEN_ENV, teamSheetsUrl } from "../../../convex/football/feed/sportmonksUrls";
import { blankGoalAssists } from "../../../convex/football/feed/sportmonksAssists";
import { mapSportmonksMatch } from "../../../convex/football/feed/sportmonksMatch";
import { halfTimeReached, sportmonksPlayerStats } from "../../../convex/football/feed/sportmonksPlayerStats";
import type { RawFixture } from "../../../convex/football/feed/sportmonksRaw";
import { SM_STATE } from "../../../convex/football/feed/sportmonksIds";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/feed/sportmonksStats";
import type { syncTrigger } from "../../../convex/schema";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { HOUR_MS } from "../../../convex/shared/time";
import { FULL_STATS, MATCH, recordedGw6, type Gw6Payloads } from "../recorded/gw6.payloads";
import { insertClubs, type Club } from "./footballRows.harness";
import { premierLeagueAlone, seasonBodies } from "./seasonSync.harness";
import { TOKEN } from "./sportmonks.harness";
import { fakeFetch, freshConvex, type TestConvex } from "./test.harness";

export const GAMEWEEK = 6;
/** The two sides' ids in the recording. */
export const HULL = 88;
export const EVERTON = 11;
/** Both clubs' rows, as the six-hourly read holds them. */
export const HULL_CITY: Club = { clubId: HULL, name: "Hull City", shortName: "HUL" };
export const EVERTON_CLUB: Club = { clubId: EVERTON, name: "Everton", shortName: "EVE" };

export const HULL_EVERTON = MATCH.hullEverton.code;
/** Hull's second match of a double gameweek, against a club neither team fields. */
export const SECOND_MATCH = 990001;
/** Hull v Everton's kickoff, as recorded, and when the tests first read it at full time. */
export const KICKOFF = Date.parse("2026-10-11T13:00:00Z");
export const FULL_TIME_READ = KICKOFF + 2 * HOUR_MS;

/** Both sides' starters, eleven a side, as Hull v Everton's sheets name them. */
export const BOTH_ELEVENS = 22;

/** Hull v Everton's five team stats at full time, as football/feed/sportmonksTeamStats.ts maps the
 *  recording, were its noughts sent. */
export const HULL_EVERTON_TEAM_STATS = {
  home: { shots: 9, shotsOnTarget: 5, possession: 34.8, corners: 7, yellowCards: 2, redCards: 0 },
  away: { shots: 15, shotsOnTarget: 7, possession: 65.2, corners: 6, yellowCards: 0, redCards: 0 },
};

/** The URL the live tick and late stats read Hull v Everton from. */
export const MATCH_READ = liveFixturesUrl([HULL_EVERTON]);

/** Every read of gameweek 6 as recorded; a URL containing `refuse` answers `REFUSED_STATUS`. */
export function fakeFeeds(payloads: Gw6Payloads, refuse?: string) {
  const bodies = seasonBodies(payloads.season);
  bodies.set(MATCH_READ, { data: [payloads.match] });
  bodies.set(teamSheetsUrl([HULL_EVERTON]), { data: [payloads.match] });
  // No Premier League table is recorded, live or not: an empty one, so the tick stores none (S18.4).
  bodies.set(liveStandingsUrl(PREMIER_LEAGUE), { data: [] });
  return fakeFetch(bodies, (url) => refuse !== undefined && url.includes(refuse));
}

/** A test's Convex, holding Hull v Everton and both clubs as the six-hourly read would, the Premier
 *  League the one competition on. */
export async function withHullEverton() {
  const t = freshConvex();
  await premierLeagueAlone(t);
  await t.run(async (ctx) => {
    await ctx.db.insert("fixtures", {
      fixtureId: HULL_EVERTON,
      competition: PREMIER_LEAGUE,
      gameweek: GAMEWEEK,
      homeClubId: HULL,
      awayClubId: EVERTON,
      kickoff: KICKOFF,
    });
    await insertClubs(ctx, [HULL_CITY, EVERTON_CLUB]);
  });
  return t;
}

/** One late stats run at `time` against `payloads`, started by hand unless `trigger` says the cron,
 *  and the newest run row. */
export async function syncAt(t: TestConvex, time: number, payloads: Gw6Payloads, refuse?: string, trigger: Infer<typeof syncTrigger> = "manual") {
  vi.setSystemTime(time);
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  vi.stubGlobal("fetch", fakeFeeds(payloads, refuse));
  await t.action(internal.football.feed.sportmonksLateStats.run, { trigger });
  const [latest] = await t.query(internal.stats.matchStats.latest, {});
  return latest;
}

/** Hull v Everton's held records, by player code, its status row and its late corrections. */
export async function heldMatch(t: TestConvex) {
  const held = await t.run(async (ctx) => ({
    records: await ctx.db.query("playerMatchStats").collect(),
    status: await ctx.db.query("matchStatsStatus").unique(),
    lateCorrections: await ctx.db.query("lateStatCorrections").collect(),
  }));
  return { ...held, records: new Map(held.records.map((row) => [row.playerId, row] as const)) };
}

/** Hull v Everton's records as the pure mapper gives them from `payloads`. */
export function mergedHullEverton(payloads: Gw6Payloads = recordedGw6()) {
  const { score, men, events, comments, nameById, teamNameById } = mapSportmonksMatch(payloads.match);
  const { home, away } = sides(payloads.match);
  const ruledAssists = blankGoalAssists({ men, events, comments, nameById, teamNameById });
  return sportmonksPlayerStats({ score, homeTeamId: home, awayTeamId: away, halfTime: halfTimeReached(payloads.match.state_id), men, events, ruledAssists });
}

/** One man in Hull v Everton's lineups, to change for a test. */
export function manIn(match: RawFixture, playerId: number) {
  const man = match.lineups!.find(({ player_id }) => player_id === playerId);
  if (man === undefined) throw new Error(`the lineups name no player ${playerId}`);
  return man;
}

/** `payloads` with Sportmonks not yet having sent one man's stats: his list is empty. */
export function withNoStatsOf(payloads: Gw6Payloads, playerId: number): Gw6Payloads {
  return withStatsOf(payloads, playerId, {});
}

/** `payloads` with one man's stats only `stats`, by their catalogue names. */
export function withStatsOf(payloads: Gw6Payloads, playerId: number, stats: Record<string, number>): Gw6Payloads {
  manIn(payloads.match, playerId).details = Object.entries(stats).map(([name, value]) => ({ type_id: SPORTMONKS_STAT_IDS[name], data: { value } }));
  return payloads;
}

/** `payloads` with no man's stats sent yet, his place in the lineups all there is of him. */
export function withNoStats(payloads: Gw6Payloads): Gw6Payloads {
  for (const man of payloads.match.lineups!) man.details = [];
  return payloads;
}

/** `payloads` with Sportmonks calling Hull v Everton still being played. */
export function withHullEvertonLive(payloads: Gw6Payloads): Gw6Payloads {
  payloads.match.state_id = SM_STATE.secondHalf;
  return payloads;
}

/** `payloads` with Belloumi's goal taken off his own stats, as a correction to his record alone would. */
export function withBelloumiGoalRemoved(payloads: Gw6Payloads): Gw6Payloads {
  const man = manIn(payloads.match, FULL_STATS.belloumi.code);
  man.details = man.details!.filter(({ type_id }) => type_id !== SPORTMONKS_STAT_IDS.goals_scored);
  return payloads;
}
