// Sportmonks' reads' tests' shared setup (#1391, #1414): a fake Sportmonks answering each URL with
// the recorded Scottish Premiership, and a second competition, the Premier League, made from it,
// the clock at 67 minutes into the recorded live match, the run rows read back, and a recorded
// match as sportmonksPlayerStats reads it.

import { afterEach, beforeEach, expect, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { SEEDED_COMPETITIONS, sides } from "../../../convex/football/feed/sportmonks";
import { blankGoalAssists } from "../../../convex/football/feed/sportmonksAssists";
import { mapSportmonksMatch } from "../../../convex/football/feed/sportmonksMatch";
import { halfTimeReached, type SportmonksMatchRead } from "../../../convex/football/feed/sportmonksPlayerStats";
import { leagueUrl, liveFixturesUrl, liveStandingsUrl, scheduleUrl, seasonTeamsUrl, SPORTMONKS_TOKEN_ENV, standingsUrl } from "../../../convex/football/feed/sportmonksUrls";
import type { RawFixture, RawStanding, SportmonksPayloads } from "../../../convex/football/feed/sportmonksRaw";
import { SM_STATE } from "../../../convex/football/feed/sportmonksIds";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/feed/sportmonksStats";
import { MINUTE_MS } from "../../../convex/shared/time";
import { SM, sportmonksLiveRead, sportmonksLiveStandings, sportmonksSeason, sportmonksStandings } from "../recorded/sportmonks.payloads";
import type { TestConvex } from "./test.harness";

export const TOKEN = "test-token";
export const SEASON_ID = 25598;
export const SCOTTISH = 501;
export const PREMIER_LEAGUE = 8;
/** The Premier League's copy of the Scottish recording: every Sportmonks id moved on by this. */
export const PL_SHIFT = 1_000_000_000;
const OLD_FIRM_KICKOFF = Date.parse("2026-11-08T12:00:00Z");
/** The live read's clock: 67 minutes in. */
export const LIVE_NOW = OLD_FIRM_KICKOFF + 70 * MINUTE_MS;
/** A clock at which a read of full time is believed: past `EARLIEST_FULL_TIME_MS` from kickoff (#4825). */
export const FULL_TIME_NOW = OLD_FIRM_KICKOFF + 110 * MINUTE_MS;
export const WRITES = (n: number) => ({ received: n, inserted: n, updated: 0, marked: 0, unmarked: 0 });
export const REFUSED = "You do not have access to this endpoint.";

/** `raw` as sportmonksPlayerStats reads it, at the state given. */
export function mapperRead(raw: RawFixture, stateId: number = SM_STATE.fullTime): SportmonksMatchRead {
  const match = mapSportmonksMatch(raw);
  const { score, men, events } = match;
  const { home, away } = sides(raw);
  return { score, homeTeamId: home, awayTeamId: away, halfTime: halfTimeReached(stateId), men, events, ruledAssists: blankGoalAssists(match) };
}

/** The recorded Old Firm, at the state given and changed first, as sportmonksPlayerStats reads it. */
export function oldFirmRead(stateId: number = SM_STATE.fullTime, change: (raw: RawFixture) => void = () => {}): SportmonksMatchRead {
  const raw = sportmonksLiveRead().data[0];
  raw.state_id = stateId;
  change(raw);
  return mapperRead(raw, stateId);
}

/** The Scottish recording as a second competition's, the Premier League's, every id moved on by
 *  `PL_SHIFT`: no Premier League read is recorded until the paid plan covers it. */
function premierLeagueSeason(season = sportmonksSeason()): SportmonksPayloads {
  const shift = (id: number) => id + PL_SHIFT;
  season.league.id = PREMIER_LEAGUE;
  if (season.league.currentseason) season.league.currentseason.id = shift(SEASON_ID);
  for (const team of season.teams) {
    team.id = shift(team.id);
    for (const man of team.players ?? []) {
      man.player_id = shift(man.player_id);
      if (man.player) man.player.id = shift(man.player.id);
    }
  }
  for (const round of season.schedule.flatMap((stage) => stage.rounds ?? [])) {
    round.id = shift(round.id);
    for (const match of round.fixtures ?? []) {
      match.id = shift(match.id);
      for (const side of match.participants ?? []) side.id = shift(side.id);
    }
  }
  return season;
}

/** The six-hourly read's bodies for one competition, by URL. */
function seasonBodies(leagueId: number, seasonId: number, season: SportmonksPayloads, standings: RawStanding[]): Record<string, unknown> {
  return {
    [leagueUrl(leagueId)]: { data: season.league },
    [seasonTeamsUrl(seasonId, 1)]: { data: season.teams, pagination: { has_more: false } },
    [scheduleUrl(seasonId)]: { data: season.schedule },
    [standingsUrl(seasonId)]: { data: standings },
  };
}

/** The Scottish table as the Premier League's, its clubs' ids moved on by `PL_SHIFT`. */
const premierLeagueStandings = (standings: RawStanding[]) => standings.map((row) => ({ ...row, participant_id: row.participant_id + PL_SHIFT }));

/** Sportmonks as these payloads, each URL its body, `refuse` answering 403, `premierLeague` its ids
 *  moved on by `PL_SHIFT`; the token asked for in the header. */
export function fakeSportmonks({
  refuse,
  season = sportmonksSeason(),
  premierLeague,
  standings = sportmonksStandings(),
}: { refuse?: string; season?: SportmonksPayloads; premierLeague?: SportmonksPayloads; standings?: RawStanding[] } = {}) {
  const bodies: Record<string, unknown> = {
    ...seasonBodies(SCOTTISH, SEASON_ID, season, standings),
    ...seasonBodies(PREMIER_LEAGUE, SEASON_ID + PL_SHIFT, premierLeagueSeason(premierLeague), premierLeagueStandings(standings)),
    [liveFixturesUrl([SM.oldFirm])]: sportmonksLiveRead(),
    [liveStandingsUrl(SCOTTISH)]: { data: sportmonksLiveStandings() },
    [liveStandingsUrl(PREMIER_LEAGUE)]: { data: premierLeagueStandings(sportmonksLiveStandings()) },
  };
  return vi.fn(async (url: string, init?: RequestInit) => {
    expect((init?.headers as Record<string, string>).Authorization).toBe(TOKEN);
    if (url === refuse) return Response.json({ message: REFUSED }, { status: 403 });
    if (!(url in bodies)) throw new Error(`no fake for ${url}`);
    return Response.json(bodies[url]);
  });
}

/** `fetch` stubbed as `answer`, but for each competition's live table (`liveStandingsUrl`, spec/18
 *  S18.4), answered with `table`, the recorded one unless given: most tests fake only the matches. */
export function stubSportmonks(answer: (url: string, init?: RequestInit) => Response | Promise<Response>, table = sportmonksLiveStandings()) {
  const tables = new Set(SEEDED_COMPETITIONS.map(({ competition }) => liveStandingsUrl(competition)));
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (tables.has(url) ? Response.json({ data: table }) : answer(url, init)));
}

/** McCowan came on with no `lineups.details` in the recording: give him some. */
export const mcCowanSent = (raw: RawFixture) => {
  raw.lineups!.find((man) => man.player_id === SM.mcCowan)!.details = [{ type_id: SPORTMONKS_STAT_IDS.minutes, data: { value: 22 } }];
};

/** The recorded Old Firm read at full time with every man who played sent, then changed by `change`. */
export function fullTimeRead(change: (raw: RawFixture) => void = () => {}): { data: RawFixture[] } {
  const read = sportmonksLiveRead();
  read.data[0].state_id = SM_STATE.fullTime;
  mcCowanSent(read.data[0]);
  change(read.data[0]);
  return read;
}

/** Each test at `LIVE_NOW`, with the token set. */
export function useSportmonks() {
  beforeEach(() => {
    vi.useFakeTimers({ now: LIVE_NOW });
    vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
}

export const syncs = (t: TestConvex) => t.run((ctx) => ctx.db.query("sportmonksSyncs").collect());
export const ticks = (t: TestConvex) => t.run((ctx) => ctx.db.query("sportmonksLiveTicks").collect());

/** One six-hourly run, by hand, against a fake Sportmonks. */
export async function sync(t: TestConvex, payloads: Parameters<typeof fakeSportmonks>[0] = {}) {
  vi.stubGlobal("fetch", fakeSportmonks(payloads));
  await t.action(internal.football.feed.sportmonksSync.run, { trigger: "manual" });
}

/** Both seeded competitions held, the Premier League turned on as well. */
export function premierLeagueOn(t: TestConvex) {
  return t.run(async (ctx) => {
    for (const competition of SEEDED_COMPETITIONS) await ctx.db.insert("sportmonksCompetitions", { ...competition, on: true });
  });
}
