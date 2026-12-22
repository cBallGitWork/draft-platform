// Sportmonks' reads' tests' shared setup (#1391, #1414): a fake Sportmonks answering each URL with
// the recorded Scottish Premiership, and a second competition, the Premier League, made from it,
// the clock at 67 minutes into the recorded live match, and the run rows read back.

import { afterEach, beforeEach, expect, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { mapFpl } from "../../../convex/football/fpl/fpl";
import { leagueUrl, liveFixturesUrl, mapSportmonks, scheduleUrl, SEEDED_COMPETITIONS, seasonTeamsUrl, SPORTMONKS_TOKEN_ENV } from "../../../convex/football/sportmonks/sportmonks";
import { SM_STATE, type RawFixture, type SportmonksPayloads } from "../../../convex/football/sportmonks/sportmonksRaw";
import { MINUTE_MS } from "../../../convex/shared/time";
import { CLUB_CODE, recordedFpl } from "../recorded/fpl.payloads";
import { SM, SM_PL, sportmonksLiveRead, sportmonksPremierLeague, sportmonksSeason } from "../recorded/sportmonks.payloads";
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
export const WRITES = (n: number) => ({ received: n, inserted: n, updated: 0, marked: 0, unmarked: 0 });
export const REFUSED = "You do not have access to this endpoint.";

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
function seasonBodies(leagueId: number, seasonId: number, season: SportmonksPayloads): Record<string, unknown> {
  return {
    [leagueUrl(leagueId)]: { data: season.league },
    [seasonTeamsUrl(seasonId, 1)]: { data: season.teams, pagination: { has_more: false } },
    [scheduleUrl(seasonId)]: { data: season.schedule },
  };
}

/** Sportmonks as these payloads, each URL its body, `refuse` answering 403, `premierLeague` its ids
 *  moved on by `PL_SHIFT`; the token asked for in the header. */
export function fakeSportmonks({ refuse, season = sportmonksSeason(), premierLeague }: { refuse?: string; season?: SportmonksPayloads; premierLeague?: SportmonksPayloads } = {}) {
  const bodies: Record<string, unknown> = {
    ...seasonBodies(SCOTTISH, SEASON_ID, season),
    ...seasonBodies(PREMIER_LEAGUE, SEASON_ID + PL_SHIFT, premierLeagueSeason(premierLeague)),
    [liveFixturesUrl([SM.oldFirm])]: sportmonksLiveRead(),
  };
  return vi.fn(async (url: string, init?: RequestInit) => {
    expect((init?.headers as Record<string, string>).Authorization).toBe(TOKEN);
    if (url === refuse) return Response.json({ message: REFUSED }, { status: 403 });
    if (!(url in bodies)) throw new Error(`no fake for ${url}`);
    return Response.json(bodies[url]);
  });
}

/** McCowan came on with no `lineups.details` in the recording: give him some. */
export const mcCowanSent = (raw: RawFixture) => {
  raw.lineups!.find((man) => man.player_id === SM.mcCowan)!.details = [{ type_id: 119, data: { value: 22 } }];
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
  await t.action(internal.football.sportmonks.sportmonksSync.run, { trigger: "manual" });
}

/** Both seeded competitions held, the Premier League turned on as well. */
export function premierLeagueOn(t: TestConvex) {
  return t.run(async (ctx) => {
    for (const competition of SEEDED_COMPETITIONS) await ctx.db.insert("sportmonksCompetitions", { ...competition, on: true });
  });
}

/** Both feeds' recorded Premier League rows held in the site's tables, ready for the link run
 *  (#1421): FPL's, from before rows named a competition, and Sportmonks'
 *  (sportmonks-pl-season.json), its club ids moved on by `PL_SHIFT`, as three of them are FPL's codes
 *  for other clubs. Only a fresh start clears that on a deployment (S20.39). */
export async function bothFeedsHeld(t: TestConvex) {
  await premierLeagueOn(t);
  const { bootstrap, fixtures } = recordedFpl();
  const fpl = mapFpl(bootstrap, fixtures);
  const sportmonks = mapSportmonks(sportmonksPremierLeague());
  const competition = PREMIER_LEAGUE;
  await t.run(async (ctx) => {
    for (const club of fpl.clubs) await ctx.db.insert("clubs", club);
    for (const man of fpl.players) await ctx.db.insert("players", man);
    for (const match of fpl.fixtures) await ctx.db.insert("fixtures", match);
    for (const club of sportmonks.clubs) await ctx.db.insert("clubs", { ...club, code: club.code + PL_SHIFT, competition });
    for (const man of sportmonks.players) await ctx.db.insert("players", { ...man, clubCode: man.clubCode + PL_SHIFT, competition });
    for (const match of sportmonks.fixtures) await ctx.db.insert("fixtures", { ...onShiftedClubs(match), competition });
  });
}

const onShiftedClubs = <Match extends { homeClubCode: number; awayClubCode: number }>(match: Match): Match => ({
  ...match,
  homeClubCode: match.homeClubCode + PL_SHIFT,
  awayClubCode: match.awayClubCode + PL_SHIFT,
});

/** Last season's Arsenal v Man City, which neither feed sends now (#3162): FPL's as `fplCode` and,
 *  where given, Sportmonks' as `sportmonksCode`, kicking off `sportmonksMoved` later than FPL's. */
export async function pastMatchesHeld(t: TestConvex, { fplCode, sportmonksCode, sportmonksMoved = 0 }: { fplCode: number; sportmonksCode?: number; sportmonksMoved?: number }) {
  const kickoff = Date.parse("2025-12-06T15:00:00Z");
  const droppedAt = Date.parse("2026-07-01T00:00:00Z");
  await t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { code: fplCode, gameweek: 15, homeClubCode: CLUB_CODE.arsenal, awayClubCode: CLUB_CODE.manCity, kickoff, droppedAt });
    if (sportmonksCode === undefined) return;
    const sportmonks = { code: sportmonksCode, gameweek: 15, homeClubCode: SM_PL.arsenal, awayClubCode: SM_PL.manCity, kickoff: kickoff + sportmonksMoved };
    await ctx.db.insert("fixtures", { ...onShiftedClubs(sportmonks), competition: PREMIER_LEAGUE, droppedAt });
  });
}
