// What Sportmonks' live tick does for the leagues once a Premier League match's stats are written
// (#3457): each league's live gameweek scored once a tick (#2007), its live rows cleared after the
// last match, a match it couldn't read marked delayed (spec/10 `S10.12`), and the threshold lines'
// steps on their own feed's row (#522). Ann (Hull) plays Bob (Everton) in gameweek 6's one match,
// the recorded Old Firm sent as Hull v Everton.

import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import type { Id } from "../../../../convex/_generated/dataModel";
import { SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/sportmonks/sportmonks";
import { SM_STATE, type RawFixture } from "../../../../convex/football/sportmonks/sportmonksRaw";
import { MINUTE_MS } from "../../../../convex/shared/time";
import { outcomesOf } from "../../../support/convex/feeds.harness";
import { insertClubs } from "../../../support/convex/footballRows.harness";
import { annsScoredGame, DEADLINE, GAMEWEEK, HULL_SCORER, HULL_STARTERS, HULL_BENCH, LEAGUE_KICKOFF, scoresLeague, type ScoresLeague } from "../../../support/convex/gameweekScores.harness";
import { actingAs, addManagers, ADMIN, adminCreatesLeague, BOB, CAT } from "../../../support/convex/leagues.harness";
import { EVERTON, EVERTON_CLUB, HULL, HULL_CITY, HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { fullTimeRead, mcCowanSent, PREMIER_LEAGUE, premierLeagueOn, SCOTTISH, TOKEN } from "../../../support/convex/sportmonks.harness";
import { BELLOUMI, DEWSBURY_HALL, TZOLAKIS } from "../../../support/convex/teamPoints.harness";
import { elapse, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM, sportmonksLiveRead } from "../../../support/recorded/sportmonks.payloads";

const { tick } = internal.football.sportmonks.sportmonksLive;
/** The recorded read's clock: 67 minutes played. */
const LIVE_READ = LEAGUE_KICKOFF + 82 * MINUTE_MS;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
});

/** The recording's match, clubs and men, and whom each is sent as. */
const SENT_AS = new Map<unknown, number>([
  [SM.oldFirm, HULL_EVERTON],
  [SM.celtic, HULL],
  [SM.rangers, EVERTON],
  [SM.kyogo, HULL_SCORER],
  [SM.schmeichel, TZOLAKIS],
  [SM.mcCowan, BELLOUMI],
  [SM.tavernier, DEWSBURY_HALL],
]);
const ID_FIELDS = new Set(["id", "fixture_id", "participant_id", "team_id", "player_id", "related_player_id"]);
const asHullEverton = (read: { data: RawFixture[] }): { data: RawFixture[] } =>
  JSON.parse(JSON.stringify(read), (field, value: unknown) => (ID_FIELDS.has(field) ? (SENT_AS.get(value) ?? value) : value));

/** The scores league, its match one Sportmonks reads. */
async function readLeague(): Promise<ScoresLeague> {
  const league = await scoresLeague();
  await premierLeagueOn(league.t);
  await matchIs(league.t, { competition: PREMIER_LEAGUE });
  return league;
}
const matchIs = (t: TestConvex, fields: { competition: number }) => t.run(async (ctx) => ctx.db.patch("fixtures", (await ctx.db.query("fixtures").unique())!._id, fields));

/** One live tick at `at`, Sportmonks answering `read` (refusing, with none), and the scoring it asks for. */
async function sportmonksTickAt(t: TestConvex, at: number, read: { data: RawFixture[] } | null) {
  vi.setSystemTime(at);
  const fetch = vi.fn(async () => (read === null ? new Response(null, { status: 503 }) : Response.json(asHullEverton(read))));
  vi.stubGlobal("fetch", fetch);
  await t.action(tick, {});
  await elapse(t, 0);
  return fetch;
}
const live = (change: (raw: RawFixture) => void = () => {}) => {
  const read = sportmonksLiveRead();
  mcCowanSent(read.data[0]);
  change(read.data[0]);
  return read;
};

const liveRows = (t: TestConvex) => t.run((ctx) => ctx.db.query("liveScores").collect());
const statusOfMatch = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("matchStatsStatus").unique())?.state ?? null);
const delayedFrom = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("livePointsDelays").unique())?.delayedFrom ?? null);
const pointsOf = async (t: TestConvex, teamId: Id<"teams">) => {
  const row = (await liveRows(t)).find(({ teamIds }) => teamIds.includes(teamId));
  if (row?.teams.kind !== "scored") throw new Error(`the team's live row isn't scored: ${JSON.stringify(row)}`);
  return row.teams.scores.find((score) => score.teamId === teamId)!.points;
};

/** A second league begun in the gameweek, Bob fielding Hull there. */
async function secondLeague({ t }: ScoresLeague) {
  const leagueId = await adminCreatesLeague(t, 2, "Second league");
  const [bobsHull, catsTeam] = await addManagers(t, leagueId, [BOB, CAT]);
  await t.run(async (ctx) => {
    for (const playerCode of [...HULL_STARTERS.map((starter) => starter.playerCode), ...HULL_BENCH]) await ctx.db.insert("squadPlayers", { leagueId, teamId: bobsHull, playerCode });
    await ctx.db.insert("lineups", { leagueId, teamId: bobsHull, fromGameweek: GAMEWEEK, starters: HULL_STARTERS, bench: HULL_BENCH });
    await ctx.db.insert("passedDeadlines", { leagueId, gameweek: GAMEWEEK, deadline: DEADLINE, recordedAt: DEADLINE });
    await ctx.db.insert("playedFixtures", { leagueId, gameweek: GAMEWEEK, fixtures: [{ team: bobsHull, opponent: catsTeam }], byes: [], storedAt: DEADLINE });
  });
  return { leagueId, bobsHull };
}

test("S20.39: each tick scores every league's live gameweek once, and a goal between ticks moves both", async () => {
  const league = await readLeague();
  const { t, annsTeam } = league;
  const { leagueId, bobsHull } = await secondLeague(league);
  // Gelhardt's second goal is yet to come.
  const oneGoal = live((raw) => {
    raw.events = raw.events!.filter(({ id }) => id !== 504 && id !== 506);
    raw.lineups!.find((man) => man.player_id === SM.kyogo)!.details!.find((detail) => detail.type_id === 52)!.data!.value = 1;
  });
  await sportmonksTickAt(t, LIVE_READ, oneGoal);
  expect((await liveRows(t)).map((row) => [row.leagueId, row.gameweek])).toEqual([[league.leagueId, GAMEWEEK], [leagueId, GAMEWEEK]]);
  const before = await pointsOf(t, annsTeam);
  expect(await pointsOf(t, bobsHull)).toBe(before);

  await sportmonksTickAt(t, LIVE_READ + MINUTE_MS, live());
  expect(await pointsOf(t, annsTeam)).toBeGreaterThan(before);
  expect(await pointsOf(t, bobsHull)).toBe(await pointsOf(t, annsTeam));
  const asked = await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter(({ name }) => name === "table/liveScores:scoreLeague"));
  expect(asked).toHaveLength(2 * 2);
});

test("S07.10, S07.13: full time with a man's stats missing is read again, completes, and the next tick clears the live rows", async () => {
  const { t } = await readLeague();
  await sportmonksTickAt(t, LIVE_READ, live());
  const fullTime = LIVE_READ + 30 * MINUTE_MS;
  await sportmonksTickAt(t, fullTime, fullTimeRead((raw) => void (raw.lineups!.find((man) => man.player_id === SM.kyogo)!.details = [])));
  expect(await statusOfMatch(t)).toBe("provisional");
  expect(await delayedFrom(t)).toBe(fullTime);

  await sportmonksTickAt(t, fullTime + MINUTE_MS, fullTimeRead());
  expect(await statusOfMatch(t)).toBe("complete");
  expect(await delayedFrom(t)).toBeNull();
  expect(await liveRows(t)).toHaveLength(1);

  expect(await sportmonksTickAt(t, fullTime + 2 * MINUTE_MS, fullTimeRead())).not.toHaveBeenCalled();
  expect(await liveRows(t)).toEqual([]);
});

test.each([
  ["Sportmonks answers nothing", null],
  ["the match is left out", { data: [] }],
  ["its goals can't be worked out", live((raw) => void (raw.events!.find(({ id }) => id === 502)!.result = null))],
])("S10.12: a tick where %s keeps the points as last read, delayed, until the next good read", async (_, badRead) => {
  silenceConsoleError();
  const league = await readLeague();
  const { t, annsTeam } = league;
  await sportmonksTickAt(t, LIVE_READ, live());
  const points = await pointsOf(t, annsTeam);
  expect((await annsScoredGame(league, GAMEWEEK)).pointsDelayed).toBe(false);

  await sportmonksTickAt(t, LIVE_READ + MINUTE_MS, badRead);
  await sportmonksTickAt(t, LIVE_READ + 2 * MINUTE_MS, badRead);
  expect(await delayedFrom(t)).toBe(LIVE_READ + MINUTE_MS);
  expect((await annsScoredGame(league, GAMEWEEK)).pointsDelayed).toBe(true);
  expect(await pointsOf(t, annsTeam)).toBe(points);

  await sportmonksTickAt(t, LIVE_READ + 3 * MINUTE_MS, live());
  expect((await annsScoredGame(league, GAMEWEEK)).pointsDelayed).toBe(false);
});

test("a live read stores the threshold steps it shows, on the threshold lines' own row; one that read no match leaves none", async () => {
  silenceConsoleError();
  const { t } = await readLeague();
  await sportmonksTickAt(t, LIVE_READ, live());
  const steps = await t.run((ctx) => ctx.db.query("thresholdStepReads").collect());
  expect(steps).toMatchObject([{ fixtureCode: HULL_EVERTON, minute: 67 }]);
  expect(steps[0].steps.map(({ playerCode, stat, to }) => ({ playerCode, stat, to }))).toContainEqual({ playerCode: HULL_SCORER, stat: "minutes", to: 67 });
  const read = { ok: true, matches: [{ fixtureCode: HULL_EVERTON, ok: true }] };
  expect(await outcomesOf(t, "thresholdSteps")).toEqual([read]);

  await sportmonksTickAt(t, LIVE_READ + MINUTE_MS, null);
  expect(await outcomesOf(t, "thresholdSteps")).toEqual([read]);
});

test("S20.39: a Scottish match alone scores no league and has no threshold row, and clears the rows the last Premier League match left", async () => {
  const { t } = await readLeague();
  await sportmonksTickAt(t, LIVE_READ, live());
  expect(await liveRows(t)).toHaveLength(1);
  await matchIs(t, { competition: SCOTTISH });
  await sportmonksTickAt(t, LIVE_READ + MINUTE_MS, live());
  expect(await liveRows(t)).toEqual([]);
  expect(await outcomesOf(t, "thresholdSteps")).toHaveLength(1);

  const asks = () => t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter(({ name }) => name === "table/liveScores:scoreLeague").length);
  const before = await asks();
  await sportmonksTickAt(t, LIVE_READ + 2 * MINUTE_MS, live());
  expect(await asks()).toBe(before);
});

test("S05.7: a match the admin marks abandoned mid-play is read until Sportmonks says it is over, its score ending as not played", async () => {
  const { t } = await readLeague();
  await sportmonksTickAt(t, LIVE_READ, live());
  await t.run((ctx) => insertClubs(ctx, [HULL_CITY, EVERTON_CLUB]));
  // The mark makes the gameweek final, which asks for its recap, and Claude isn't set up here.
  silenceConsoleError();
  await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
  await elapse(t, 0);
  const score = () => t.run(async (ctx) => (await ctx.db.query("matchScores").unique())!);
  const records = () => t.run((ctx) => ctx.db.query("playerMatchStats").collect());

  // Still being played by Sportmonks' account: read on, and none of its stats written.
  expect(await sportmonksTickAt(t, LIVE_READ + MINUTE_MS, live())).toHaveBeenCalled();
  expect(await score()).toMatchObject({ state: "live" });
  expect(await records()).toEqual([]);

  await sportmonksTickAt(t, LIVE_READ + 2 * MINUTE_MS, live((raw) => void (raw.state_id = SM_STATE.abandoned)));
  expect(await score()).toMatchObject({ state: "upcoming", homeGoals: null, awayGoals: null });
  expect(await records()).toEqual([]);
  expect(await statusOfMatch(t)).toBe("locked");

  expect(await sportmonksTickAt(t, LIVE_READ + 3 * MINUTE_MS, live())).not.toHaveBeenCalled();
});
