// The world test mode's gameweeks are played in (spec/20 S20.46 to S20.48, S20.50): the season simulation's
// clubs and players, this season's first gameweeks still to come, and the same gameweeks last season,
// locked, between other clubs. ANN, BOB, CAT and DAN have a team each in a drafted league.

import { vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS, HOUR_MS, WEEK_MS } from "../../../convex/shared/time";
import { seededRandom } from "../seededDraw";
import { draftStarted } from "./draft.harness";
import { lineupOf, sideTotal } from "./gameweekScores.harness";
import { insertClubs, insertPlayers, insertSeasonGameweeks, TESTS_SEASON, type Club } from "./footballRows.harness";
import { actingAs, addManagers, adminCreatesLeague, ANN, BOB, CAT, COMMISSIONER, DAN, LEAGUE_NAME, TEST_LEAGUE_TEAMS } from "./leagues.harness";
import { asAdmin } from "./positionsSync.harness";
import { LEAGUES_MADE_AT, matchRecords, SEASON_CLUBS, SEASON_PLAYERS, SEASON_START, SQUAD_SHAPE, squadLineOf, type Random, type SeasonFixture, type SquadLine } from "./seasonSimulation.harness";
import { matchupOf } from "./screenReads.harness";
import { fakeResend, signInDeployment } from "./signIn.harness";
import { clockRunsTo, everyRow, type TestConvex } from "./test.harness";

/** The gameweeks this season holds: enough to play a few on from the first. */
export const HELD_GAMEWEEKS = 4;
export const RECORDED_SEASON = TESTS_SEASON - 1;
/** Few enough clubs to play a gameweek in a second or two. */
export const WORLD_CLUBS = SEASON_CLUBS.slice(0, 6);
const playersAt = (clubs: readonly Club[]) => SEASON_PLAYERS.filter(({ clubId }) => clubs.some(({ clubId: code }) => code === clubId));
export const WORLD_PLAYERS = playersAt(WORLD_CLUBS);
/** The clubs a world plays, whose men are its players, and how many gameweeks it holds. */
export interface HeldWorld {
  clubs: Club[];
  gameweeks: number;
}
const SMALL_WORLD: HeldWorld = { clubs: WORLD_CLUBS, gameweeks: HELD_GAMEWEEKS };
const CODES = { seasonNow: 1_000, seasonBefore: 2_000 };
/** The days a gameweek's matches fall on, one after another. */
const MATCH_DAYS = 3;
const kickoffIn = (gameweek: number, match: number) => SEASON_START + (gameweek - 1) * WEEK_MS + (match % MATCH_DAYS) * DAY_MS;
/** Last season's kickoffs fell a year of weeks before. */
const YEAR_OF_WEEKS = 52 * WEEK_MS;
const SEED = 3075;

/** The circle method's `round` of `clubs`, each club once. */
function pairs(clubs: Club[], round: number): [Club, Club][] {
  const [first, ...others] = clubs;
  const turned = [first, ...others.map((_, index) => others[(index + round) % others.length])];
  return turned.slice(0, clubs.length / 2).map((club, index) => [club, turned[turned.length - 1 - index]]);
}
/** A season's matches, its gameweek 1 the circle's round `from`, its kickoffs `back` earlier. */
const season = ({ clubs, gameweeks }: HeldWorld, codes: number, from: number, back: number): SeasonFixture[] =>
  Array.from({ length: gameweeks }, (_, index) => index + 1).flatMap((gameweek) =>
    pairs(clubs, gameweek - 1 + from).map(([home, away], match) => ({
      fixtureId: codes + gameweek * 10 + match, gameweek, homeClubId: home.clubId, awayClubId: away.clubId, kickoff: kickoffIn(gameweek, match) - back,
    })),
  );
/** A world's matches this season, and last season's: a round on from this season's, so no club meets
 *  who it met in the same gameweek last season. */
const seasonsOf = (world: HeldWorld) => ({ now: season(world, CODES.seasonNow, 0, 0), before: season(world, CODES.seasonBefore, 1, YEAR_OF_WEEKS) });
export const { now: seasonNow, before: seasonBefore } = seasonsOf(SMALL_WORLD);
export const matchesOf = (gameweek: number, of = seasonNow) => of.filter((match) => match.gameweek === gameweek);

/** The world with both seasons' matches held as the football sync and a past season's load hold
 *  them, in test mode, but no man's stats of last season's: recordingHeld holds those. */
export async function worldHeld(world: HeldWorld, atConvexLimits = false): Promise<{ t: TestConvex; before: SeasonFixture[] }> {
  const { now, before } = seasonsOf(world);
  const t = await signInDeployment(LEAGUES_MADE_AT, atConvexLimits);
  fakeResend();
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
  await t.run(async (ctx) => {
    await insertClubs(ctx, world.clubs);
    await insertPlayers(ctx, playersAt(world.clubs));
    await insertSeasonGameweeks(ctx, world.gameweeks);
    for (const match of now) await ctx.db.insert("fixtures", { ...match, competition: PREMIER_LEAGUE });
    for (const match of before) await ctx.db.insert("fixtures", { ...match, competition: PREMIER_LEAGUE, droppedAt: LEAGUES_MADE_AT });
  });
  return { t, before };
}

/** What every man did in last season's `matches`, locked, as a past season's load holds it. */
export async function recordingHeld(t: TestConvex, random: Random, matches: SeasonFixture[]): Promise<void> {
  for (const match of matches) {
    const at = match.kickoff + 3 * HOUR_MS;
    await t.run(async (ctx) => {
      await ctx.db.insert("matchStatsStatus", { fixtureId: match.fixtureId, competition: PREMIER_LEAGUE, state: "locked", fullTimeAt: at, completeAt: at, lockedAt: at, lastReadAt: at });
      for (const record of matchRecords(random, match)) {
        await ctx.db.insert("playerMatchStats", { ...record, state: "locked", competition: PREMIER_LEAGUE, season: RECORDED_SEASON, clubId: clubOfPlayer(record.playerId) });
      }
    });
  }
}

/** The small world with last season's stats held whole. */
export async function twoSeasons(atConvexLimits = false): Promise<TestConvex> {
  const { t, before } = await worldHeld(SMALL_WORLD, atConvexLimits);
  await recordingHeld(t, seededRandom(SEED), before);
  return t;
}
export const clubOfPlayer = (playerId: number) => SEASON_PLAYERS.find(({ playerId: code }) => code === playerId)!.clubId;

export interface DraftedLeague {
  leagueId: Id<"leagues">;
  teams: Id<"teams">[];
  squads: number[][];
}

/** The men who can be drafted for one of SQUAD_SHAPE's lines. */
export const menOf = (line: SquadLine) => WORLD_PLAYERS.filter((player) => squadLineOf(player) === line).map(({ playerId }) => playerId);

/** The squad dealt to the league's `team`th team: SQUAD_SHAPE, no man in two. */
const squadDealt = (team: number): number[] =>
  (Object.entries(SQUAD_SHAPE) as [SquadLine, number][]).flatMap(([line, each]) =>
    menOf(line).filter((_, index) => index % TEST_LEAGUE_TEAMS === team).slice(0, each),
  );

/** A league called `name` whose draft is over: each manager's squad dealt, his first lineup picked. */
export async function draftedLeague(t: TestConvex, name = LEAGUE_NAME): Promise<DraftedLeague> {
  const managers = [ANN, BOB, CAT, DAN];
  const leagueId = await adminCreatesLeague(t, managers.length, name);
  const teams = await addManagers(t, leagueId, managers);
  const squads = teams.map((_, team) => squadDealt(team));
  const commissioner = await actingAs(t, COMMISSIONER);
  for (const [team, squad] of squads.entries()) {
    for (const playerId of squad) await commissioner.mutation(api.squads.squads.assign, { leagueId, playerId, teamId: teams[team] });
  }
  await draftStarted(t, leagueId, teams);
  // A league scores a gameweek whose deadline falls after it was made.
  await clockRunsTo(t, Date.now() + HOUR_MS);
  return { leagueId, teams, squads };
}

/** Everything a press starts runs, the clock standing still. */
export const runsOut = (t: TestConvex) => clockRunsTo(t, Date.now());
export const pressPlay = async (t: TestConvex) => (await asAdmin(t)).mutation(api.admin.testGameweek.play, {});
export const pressFullTime = async (t: TestConvex) => (await asAdmin(t)).mutation(api.admin.testGameweek.fullTime, {});
export const latestRun = async (t: TestConvex) => (await asAdmin(t)).query(api.admin.testGameweek.latest, {});

/** The jobs that failed, by name. */
export const failedJobs = (t: TestConvex) =>
  t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter(({ state }) => state.kind === "failed").map(({ name }) => name));

/** The codes of the men the team holds. */
export const squadHeld = (t: TestConvex, teamId: Id<"teams">) =>
  t.run(async (ctx) => (await ctx.db.query("squadPlayers").withIndex("by_teamId", (q) => q.eq("teamId", teamId)).collect()).map(({ playerId }) => playerId));

/** The league's stored points in the gameweek, by team. */
export const storedScores = async (t: TestConvex, leagueId: Id<"leagues">, gameweek: number) => {
  const { finalScores } = (await everyRow(t)) as { finalScores: { leagueId: string; gameweek: number; teamId: Id<"teams">; points: number }[] };
  return new Map(finalScores.filter((row) => row.leagueId === leagueId && row.gameweek === gameweek).map(({ teamId, points }) => [teamId, points]));
};

/** What a man did in last season's gameweek, as his record then has it; undefined if it has none. */
export async function recordedStats(t: TestConvex, gameweek: number) {
  const codes = new Set(matchesOf(gameweek, seasonBefore).map(({ fixtureId }) => fixtureId));
  const rows = await t.run((ctx) => ctx.db.query("playerMatchStats").collect());
  return new Map(rows.filter(({ fixtureId }) => codes.has(fixtureId)).map((row) => [row.playerId, row]));
}

/** The gameweek's total worked out here for the team `email` manages: the men its matchup counts,
 *  auto-subs in, each priced where he stands on what he did last season. */
export async function totalFromRecording(t: TestConvex, { leagueId }: Pick<DraftedLeague, "leagueId">, email: string, gameweek: number): Promise<number> {
  const read = await matchupOf(await actingAs(t, email), leagueId, Date.now(), { gameweek });
  if (read?.kind !== "headToHead" || read.game.kind !== "scored") throw new Error(`No scored matchup: ${JSON.stringify(read)}`);
  const { starters, bench } = lineupOf(read.game.team);
  const counting = [...starters, ...bench].flatMap(({ counts, playerId, area, place }) => (counts && place !== null ? [{ playerId, area, lane: place.lane }] : []));
  return sideTotal([...(await recordedStats(t, gameweek)).values()], counting);
}
