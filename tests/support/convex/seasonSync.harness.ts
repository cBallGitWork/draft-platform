// The six-hourly read's tests' shared setup on the Premier League: Sportmonks faked with the recorded
// season (season.payloads.ts), one run against it, and what it left held.

import type { Infer } from "convex/values";
import { vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { leagueUrl, scheduleUrl, seasonTeamsUrl, SPORTMONKS_TOKEN_ENV, standingsUrl } from "../../../convex/football/sportmonks/sportmonksUrls";
import type { RawFixture, SportmonksPayloads } from "../../../convex/football/sportmonks/sportmonksRaw";
import type { syncTrigger } from "../../../convex/schema";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { heldFixturesSeason } from "../../../convex/shared/fixtures";
import { BATCH_SIZE } from "../../../convex/shared/syncRuns";
import { matchesOf, recordedOpening } from "../recorded/season.payloads";
import { clubCodeOfPlTeam, recordedStandings } from "../recorded/standings.payloads";
import { TOKEN } from "./sportmonks.harness";
import { fakeFetch, type TestConvex } from "./test.harness";

/** The recorded season's reads' URLs: the league, its clubs with squads, its schedule and its table. */
const SEASON_ID = recordedOpening().league.currentseason!.id;
export const LEAGUE_READ = leagueUrl(PREMIER_LEAGUE);
export const TEAMS_READ = seasonTeamsUrl(SEASON_ID, 1);
export const SCHEDULE_READ = scheduleUrl(SEASON_ID);
const STANDINGS_READ = standingsUrl(SEASON_ID);

/** Each URL a six-hourly read asks for, with its body in `payloads`. */
export function seasonBodies(payloads: SportmonksPayloads): Map<string, unknown> {
  return new Map<string, unknown>([
    [LEAGUE_READ, { data: payloads.league }],
    [TEAMS_READ, { data: payloads.teams, pagination: { has_more: false } }],
    [SCHEDULE_READ, { data: payloads.schedule }],
    // No Premier League table is recorded: an empty one, so the run stores none.
    [STANDINGS_READ, { data: [] }],
  ]);
}

/** Sportmonks answering with `payloads`; the `refuse` URL answers `REFUSED_STATUS`. */
export const fakeSeason = (payloads: SportmonksPayloads, refuse?: string) => fakeFetch(seasonBodies(payloads), (url) => url === refuse);

/** The Premier League the one competition read, and Sportmonks' token set for the test. */
export async function premierLeagueAlone(t: TestConvex) {
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  await t.run(async (ctx) => {
    if ((await ctx.db.query("sportmonksCompetitions").first()) !== null) return;
    await ctx.db.insert("sportmonksCompetitions", { name: "Premier League", competition: PREMIER_LEAGUE, on: true, positionsRead: true });
  });
}

/** One six-hourly run against the feeds as stubbed, and the run row it recorded. */
export async function seasonRun(t: TestConvex, trigger: Infer<typeof syncTrigger>) {
  await premierLeagueAlone(t);
  await t.action(internal.football.sportmonks.sportmonksSync.run, { trigger });
  return (await t.run((ctx) => ctx.db.query("sportmonksSyncs").order("desc").first()))!;
}

/** One run against `payloads`, started by hand unless `trigger` says the cron, and its run row. */
export async function syncRun(t: TestConvex, payloads: SportmonksPayloads, refuse?: string, trigger: Infer<typeof syncTrigger> = "manual") {
  vi.stubGlobal("fetch", fakeSeason(payloads, refuse));
  return await seasonRun(t, trigger);
}

/** The Premier League's recorded table at the recorded season's moment (standings.payloads.ts) held
 *  as the six-hourly read would hold Sportmonks' (spec/18 S18.2), each club by its id, for the season
 *  of the matches held. */
export async function holdRecordedPlStandings(t: TestConvex) {
  const season = (await t.run(heldFixturesSeason))!;
  const rows = recordedStandings.map(({ team, position, overall }) => ({
    clubId: clubCodeOfPlTeam.get(team.id)!,
    position,
    played: overall.played,
    won: overall.won,
    drawn: overall.drawn,
    lost: overall.lost,
    goalsFor: overall.goalsFor,
    goalsAgainst: overall.goalsAgainst,
    goalDifference: overall.goalsDifference,
    points: overall.points,
  }));
  await t.mutation(internal.football.sportmonks.sportmonksStandings.writeStandings, { competition: PREMIER_LEAGUE, season, rows });
}

/** One run against `payloads`, and the outcome on its run row. */
export async function syncWith(t: TestConvex, payloads: SportmonksPayloads, refuse?: string) {
  return (await syncRun(t, payloads, refuse)).outcome;
}

/** Every held row of the football tables, system fields and all. */
export function held(t: TestConvex) {
  return t.run(async (ctx) => ({
    clubs: await ctx.db.query("clubs").collect(),
    players: await ctx.db.query("players").collect(),
    fixtures: await ctx.db.query("fixtures").collect(),
    rounds: await ctx.db.query("rounds").collect(),
  }));
}

/** How many rows each football table holds. */
export async function heldCounts(t: TestConvex) {
  const rows = await held(t);
  return { clubs: rows.clubs.length, players: rows.players.length, fixtures: rows.fixtures.length, rounds: rows.rounds.length };
}

/** A table's share of a sync that wrote nothing: no row new, changed, marked or unmarked. */
export const NOTHING_CHANGED = { inserted: 0, updated: 0, marked: 0, unmarked: 0 };

/** Changes `payloads` so its first match is sent with no home club, which refuses the payload as
 *  changed; returns the failure the sync records. */
export function losesItsHomeClub(payloads: SportmonksPayloads): string {
  const match = matchesOf(payloads)[0];
  match.participants = match.participants!.filter(({ meta }) => meta?.location !== "home");
  return `Sportmonks sent match ${match.id} with no home or away club`;
}

/** The club in a match's `location`, to change for a test. */
export const sideOf = (match: RawFixture, location: "home" | "away") => match.participants!.find(({ meta }) => meta?.location === location)!;

/** The opening cut with one club's squad swapped for more than two batches' worth of men, ids 1
 *  upward, and every other club's empty. */
export function crowdedSeason(): { payloads: SportmonksPayloads; count: number } {
  const payloads = recordedOpening();
  const count = BATCH_SIZE * 2 + 50;
  const [crowded, ...others] = payloads.teams;
  for (const { players } of others) players!.length = 0;
  crowded.players = Array.from({ length: count }, (_, index) => ({ player_id: index + 1, player: { id: index + 1, name: `Player ${index + 1}` } }));
  return { payloads, count };
}
