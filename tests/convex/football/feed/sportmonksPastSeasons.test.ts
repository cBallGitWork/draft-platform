// A past season loaded from Sportmonks by hand (#3446; spec/20 S20.40): its clubs, matches and men
// held as dropped, each match read and locked, and its totals and points worked out on today's
// scoring, with nothing of this season's moved. The league is sportmonksLeague.harness.ts's, Ann
// (Hull) against Bob (Everton) in 2026/27; the past matches are Hull v Leeds, a club gone since.

import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import type { TableNames } from "../../../../convex/_generated/dataModel";
import { pickableIn } from "../../../../convex/draft/undrafted";
import { SM_EVENT_TYPE, SM_STATE } from "../../../../convex/football/feed/sportmonksIds";
import type { RawFixture, RawLineup, RawStage } from "../../../../convex/football/feed/sportmonksRaw";
import { MATCHES_A_CALL } from "../../../../convex/football/feed/sportmonksReload";
import { leagueSeasonsUrl, scheduleUrl, SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/feed/sportmonksUrls";
import { seasonGameweekCount } from "../../../../convex/gameweeks/seasonGameweeks";
import { inTenths } from "../../../../convex/scoring/values";
import { positionedIn } from "../../../../convex/positions/playerLines";
import { LIVE_WINDOW_MS } from "../../../../convex/football/feed/dueMatches";
import { currentFixtures, heldFixturesSeason } from "../../../../convex/football/matches/fixtures";
import { currentClubs, playersNamed } from "../../../../convex/football/clubs/players";
import { DAY_MS, HOUR_MS, SECOND_MS } from "../../../../convex/shared/time";
import { STARTER_COUNT } from "../../../../convex/lineup/lineup";
import { pickUpRefusals } from "../../../../convex/waivers/freeAgents";
import { draftStarted } from "../../../support/convex/draft.harness";
import { GAMEWEEK, HULL_SCORER, LEAGUE_KICKOFF } from "../../../support/convex/gameweekScores.harness";
import { insertSetPositions } from "../../../support/convex/footballRows.harness";
import { holdMatchState } from "../../../support/convex/leagueRules.harness";
import { ADMIN, actingAs, ANN } from "../../../support/convex/leagues.harness";
import { EVERTON, HULL, HULL_EVERTON } from "../../../support/convex/matchStats.harness";
import { playersListed } from "../../../support/convex/playersList.harness";
import { KEEPER, placesIn } from "../../../support/convex/pastStarts.harness";
import { withShotStopper } from "../../../support/convex/scoring.example";
import { at, GOALS_AT_9 } from "../../../support/convex/seasonPoints.harness";
import { holdExampleScoring, holdSiteScoring } from "../../../support/convex/siteScoring.harness";
import { fullTimeRead, PREMIER_LEAGUE, sync, syncs, TOKEN } from "../../../support/convex/sportmonks.harness";
import { asHullEverton, readLeague } from "../../../support/convex/sportmonksLeague.harness";
import { BELLOUMI, DEWSBURY_HALL, TZOLAKIS } from "../../../support/convex/teamPoints.harness";
import { everyJobRuns, everyRow, expectRefused, MADE_UP_CODES, silenceConsoleError, silenceConsoleWarn, SLOW_TEST, type TestConvex } from "../../../support/convex/test.harness";
import { pickUpPlayer } from "../../../support/convex/waivers.harness";

const { season: loadSeason } = internal.football.feed.sportmonksReload;
const THIS_SEASON = 2026;
const SEASON_BEFORE = 2025;
const OLD_SEASON = 2021;
/** A week after the league's match, the last played. */
const LOADED_AT = LEAGUE_KICKOFF + 7 * DAY_MS;
const LOCKED_AFTER = LIVE_WINDOW_MS + HOUR_MS;
const LEEDS = { id: MADE_UP_CODES + 1, name: "Leeds United", short_code: "LEE" };
/** In Hull's past matches, and in the league no more. */
const PAST_MAN = MADE_UP_CODES + 2;
const PAST_MATCHES = MATCHES_A_CALL + 2;
/** A past season's last round, past any this season's rows here reach. */
const LAST_ROUND = 45;

const seasonId = (season: number) => 18_000 + season;
/** A past season's matches a day apart back from 1 May, the last round's first in the list. */
const pastMatches = (season: number) =>
  Array.from({ length: PAST_MATCHES }, (_, index) => ({ id: season * 1000 + index, round: LAST_ROUND - index, kickoff: Date.UTC(season + 1, 4, 1, 14) - index * DAY_MS }));
const codesOf = (season: number) => pastMatches(season).map(({ id }) => id);

let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  logged = vi.spyOn(console, "log").mockImplementation(() => {});
});

const SENT_AS = new Map<unknown, number>([[EVERTON, LEEDS.id], [BELLOUMI, PAST_MAN]]);
const ID_FIELDS = new Set(["id", "participant_id", "team_id", "player_id", "related_player_id"]);
type Change = (raw: RawFixture, id: number) => void;

/** The recorded match at full time as `match`, Hull at home to Leeds, each man sent himself. */
function pastRead({ id, kickoff }: { id: number; kickoff: number }, change: Change): RawFixture {
  const [read] = asHullEverton(fullTimeRead()).data;
  const raw = JSON.parse(JSON.stringify(read), (field, value: unknown) => (ID_FIELDS.has(field) ? (SENT_AS.get(value) ?? value) : value)) as RawFixture;
  Object.assign(raw, { id, starting_at_timestamp: kickoff / SECOND_MS });
  for (const man of raw.lineups!) man.player = { id: man.player_id!, name: `Full Name ${man.player_id}`, display_name: `Name ${man.player_id}`, common_name: null };
  change(raw, id);
  return raw;
}

/** The season's schedule, a match a round, changed by `change` as each match is. */
const scheduleOf = (season: number, change: Change): RawStage[] => [
  {
    id: 1,
    rounds: pastMatches(season).map((match) => {
      const { id, round_id, state_id, starting_at, starting_at_timestamp, participants } = pastRead(match, change);
      const sent = participants!.map((side) => (side.id === LEEDS.id ? { ...side, ...LEEDS } : side));
      return { id: match.round, name: String(match.round), fixtures: [{ id, round_id, state_id, starting_at, starting_at_timestamp, participants: sent }] };
    }),
  },
];

/** Sportmonks with 2021/22 to 2026/27, each past match as `pastRead`; match calls past `answered`
 *  refused. Returns the ids each match call asked for. */
function sending({ change = () => {}, answered = Number.POSITIVE_INFINITY }: { change?: Change; answered?: number } = {}): number[][] {
  const seasons = [2021, 2022, 2023, 2024, 2025, THIS_SEASON].map((year) => ({ id: seasonId(year), name: `${year}/${year + 1}` }));
  const asked: number[][] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url === leagueSeasonsUrl(PREMIER_LEAGUE)) return Response.json({ data: { id: PREMIER_LEAGUE, currentseason: seasons.at(-1), seasons } });
    const scheduled = seasons.find(({ id }) => url === scheduleUrl(id));
    if (scheduled !== undefined) return Response.json({ data: scheduleOf(Number.parseInt(scheduled.name, 10), change) });
    expect(url).toMatch(/[;=]lineups\.player$/);
    const ids = url.match(/multi\/([\d,]+)\?/)![1].split(",").map(Number);
    asked.push(ids);
    if (asked.length > answered) return Response.json({ message: "Too many requests" }, { status: 429 });
    const all = seasons.flatMap(({ name }) => pastMatches(Number.parseInt(name, 10)));
    return Response.json({ data: ids.map((id) => pastRead(all.find((match) => match.id === id)!, change)) });
  }));
  return asked;
}

async function load(t: TestConvex, season: number) {
  await t.action(loadSeason, { competition: PREMIER_LEAGUE, season });
  await everyJobRuns(t);
}

/** The league a week after its match, a goal worth more on today's scoring than it was last season. */
async function playedLeague() {
  const made = await readLeague();
  await made.t.run(async (ctx) => {
    await holdExampleScoring(ctx);
    await holdSiteScoring(ctx, { scoring: GOALS_AT_9, kind: "fix", at: LOADED_AT - DAY_MS });
  });
  vi.setSystemTime(LOADED_AT);
  return made;
}

const rowsOf = <Table extends TableNames>(t: TestConvex, table: Table) => t.run((ctx) => ctx.db.query(table).collect());
const statuses = async (t: TestConvex) => new Map((await rowsOf(t, "matchStatsStatus")).map((row) => [row.fixtureId, row]));
const recordsOf = async (t: TestConvex, code: number) => (await rowsOf(t, "playerMatchStats")).filter(({ playerId }) => playerId === code);
const pastPoints = async (t: TestConvex, code: number, season: number) =>
  (await rowsOf(t, "playerSeasonPoints")).find((row) => row.playerId === code && row.season === season)?.points;
/** Each table's rows as text, in no order, less `_id` and when each was written. */
const rowsHeld = async (t: TestConvex) =>
  Object.fromEntries((Object.entries(await everyRow(t)) as [string, Record<string, unknown>[]][]).map(([table, rows]) => [table, rows.map(({ _creationTime, ...row }) => JSON.stringify(row)).sort()]));
const jobsAsked = async (t: TestConvex) =>
  new Set((await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect())).filter(({ scheduledTime }) => scheduledTime >= LOADED_AT).map(({ name }) => name));

test("S20.40: a past season's matches load ten a call, newest first, locked from their kickoffs, with its clubs and men held as dropped", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  const asked = sending();
  await load(t, SEASON_BEFORE);

  expect(asked).toEqual([codesOf(SEASON_BEFORE).slice(0, MATCHES_A_CALL), codesOf(SEASON_BEFORE).slice(MATCHES_A_CALL)]);
  const states = await statuses(t);
  for (const { id, kickoff } of pastMatches(SEASON_BEFORE)) expect(states.get(id)).toMatchObject({ state: "locked", lockedAt: kickoff + LOCKED_AFTER });
  const records = await rowsOf(t, "playerMatchStats");
  expect(new Set(records.map(({ season, competition }) => `${season} ${competition}`))).toEqual(new Set([`${SEASON_BEFORE} ${PREMIER_LEAGUE}`]));
  const past = { competition: PREMIER_LEAGUE, droppedAt: LOADED_AT };
  expect((await rowsOf(t, "clubs")).find(({ clubId }) => clubId === LEEDS.id)).toMatchObject({ name: "Leeds United", shortName: "LEE", ...past });
  expect((await rowsOf(t, "players")).find(({ playerId }) => playerId === PAST_MAN)).toMatchObject({ name: `Name ${PAST_MAN}`, fullName: `Full Name ${PAST_MAN}`, clubId: HULL, ...past });
  const [newest] = pastMatches(SEASON_BEFORE);
  expect((await rowsOf(t, "fixtures")).find(({ fixtureId }) => fixtureId === newest.id)).toMatchObject({ gameweek: LAST_ROUND, homeClubId: HULL, awayClubId: LEEDS.id, kickoff: newest.kickoff, ...past });
  expect(logged).toHaveBeenLastCalledWith(`Season load, competition ${PREMIER_LEAGUE}, 2025/26: done, every match locked`);
});

test("S20.40: this season's clubs, players, matches and gameweek count don't change, and a man in both keeps his club, his past matches under his old one (S14.20)", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  const now = async () => ({
    rows: await Promise.all((["clubs", "players", "fixtures", "rounds"] as const).map(async (table) => (await rowsOf(t, table)).filter((row) => row.droppedAt === undefined))),
    reads: await t.run(async (ctx) => [await seasonGameweekCount(ctx), await heldFixturesSeason(ctx), await currentFixtures(ctx), await currentClubs(ctx)]),
  });
  const before = await now();
  sending();
  await load(t, SEASON_BEFORE);

  expect(await now()).toEqual(before);
  expect((await rowsOf(t, "players")).find(({ playerId }) => playerId === DEWSBURY_HALL)!.clubId).toBe(EVERTON);
  expect(new Set((await recordsOf(t, DEWSBURY_HALL)).map(({ clubId }) => clubId))).toEqual(new Set([LEEDS.id]));
});

test("S20.40: a man only in a past season is in no draft, free agent pickup, search or Scouting list", SLOW_TEST, async () => {
  const { t, leagueId, annsTeam, bobsTeam } = await playedLeague();
  sending();
  await load(t, SEASON_BEFORE);
  // With a position, so having none isn't what keeps him out.
  await t.run((ctx) => insertSetPositions(ctx, PAST_MAN, ["CM"]));

  const pickable = await t.run(async (ctx) => pickableIn(ctx, leagueId, await positionedIn(ctx, leagueId)));
  expect(pickable.map(({ playerId }) => playerId)).not.toContain(PAST_MAN);
  // The draft over, as it has no rounds, the league's match too, and a waiver run made since, so free
  // agents can be picked up.
  await draftStarted(t, leagueId, [annsTeam, bobsTeam]);
  await holdMatchState(t, HULL_EVERTON, "fullTime");
  await t.run((ctx) => ctx.db.insert("waiverOrders", { leagueId, winners: [], gameweek: GAMEWEEK, ranAt: LOADED_AT, madeAt: LOADED_AT }));
  await expectRefused(pickUpPlayer(t, leagueId, ANN, PAST_MAN), pickUpRefusals.playerGone(`Name ${PAST_MAN}`));
  expect(await t.run((ctx) => playersNamed(ctx, `Full Name ${PAST_MAN}`))).toEqual([]);
  const list = await playersListed(await actingAs(t, ANN), leagueId, {});
  expect(list.players.map(({ playerId }) => playerId)).toContain(HULL_SCORER);
  expect(list.players.map(({ playerId }) => playerId)).not.toContain(PAST_MAN);
});

test("S20.40: past points count every match played, on today's scoring, and are priced again when it changes", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  sending();
  await load(t, SEASON_BEFORE);

  const totals = (await rowsOf(t, "playerSeasonStats")).find((row) => row.playerId === HULL_SCORER)!;
  expect(totals).toMatchObject({ season: SEASON_BEFORE, stats: { goals_scored: 2 * PAST_MATCHES } });
  const under = async (set = GOALS_AT_9) => inTenths((await recordsOf(t, HULL_SCORER)).reduce((sum, { stats }) => sum + at(stats, "CM", set), 0));
  expect((await pastPoints(t, HULL_SCORER, SEASON_BEFORE))!.CM).toBe(await under());
  expect(await pastPoints(t, PAST_MAN, SEASON_BEFORE)).toBeDefined();
  expect((await rowsOf(t, "playerSeasonPoints")).filter(({ season }) => season === THIS_SEASON)).toEqual([]);

  const goalsAt10 = { ...GOALS_AT_9, rules: GOALS_AT_9.rules.map((rule) => (rule.stat === "goals_scored" ? { ...rule, values: { all: 10 } } : rule)) } as typeof GOALS_AT_9;
  await t.run((ctx) => holdSiteScoring(ctx, { scoring: goalsAt10, kind: "fix", number: 2, at: LOADED_AT }));
  await t.mutation(internal.stats.seasonPoints.rebuildEveryPast, {});
  await everyJobRuns(t);
  expect((await pastPoints(t, HULL_SCORER, SEASON_BEFORE))!.CM).toBe(await under(goalsAt10));
  expect(await under(goalsAt10)).toBeGreaterThan(await under());
});

/** Sportmonks' type for a man named to start, and the first id made up for Hull's others. */
const STARTED = 11;
const ELEVEN = MADE_UP_CODES + 10;
/** Hull's eleven against Leeds, a 4-3-3 with the recorded keeper in goal, each of the others on 3 tackles. */
const inFull: Change = (raw) => {
  const started = raw.lineups!.filter(({ team_id, type_id }) => team_id === HULL && type_id === STARTED);
  const [, ...places] = placesIn("4-3-3");
  const fieldOf = ({ line, place }: { line: number; place: number }) => `${line + 1}:${place + 1}`;
  for (const man of started) man.formation_field = fieldOf(man.player_id === TZOLAKIS ? KEEPER : places.at(-1)!);
  for (const [index, at] of places.slice(0, -1).entries()) {
    const id = ELEVEN + index;
    const player = { id, name: `Full Name ${id}`, display_name: `Name ${id}`, common_name: null };
    raw.lineups!.push({ player_id: id, team_id: HULL, type_id: STARTED, formation_field: fieldOf(at), formation_position: null, player, details: [{ type_id: 119, data: { value: 90 } }, { type_id: 78, data: { value: 3 } }] });
  }
};

test("S20.40 S14.16: the balance lab tests a patch on a loaded season's real starts, and flags the side Sportmonks sent no places for", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  sending({ change: inFull });
  await load(t, SEASON_BEFORE);

  await t.run((ctx) => ctx.db.insert("siteScoringDraft", { scoring: withShotStopper([1, 2, 3]), madeFrom: null, savedAt: LOADED_AT }));
  const report = await (await actingAs(t, ADMIN)).action(api.balanceLab.balanceLabRun.run, { draftSavedAt: LOADED_AT });

  // Hull's eleven in every match, and Leeds' one starter, who has no other to draw a formation with.
  expect(report).toMatchObject({ seasons: [SEASON_BEFORE], starts: STARTER_COUNT * PAST_MATCHES, startsSkipped: PAST_MATCHES, xis: PAST_MATCHES, xisShort: 0 });
  expect(report.roles).toMatchObject([{ role: "shotStopper", slot: "GK", starts: PAST_MATCHES }]);
  expect(report.noPosition).toMatchObject({ count: PAST_MATCHES });
  expect(report.noPosition!.first[0].club).toBe("Leeds United");
});

test("S20.40: his card shows a loaded season as last season, the newest once a later one is loaded", SLOW_TEST, async () => {
  const { t, leagueId } = await playedLeague();
  sending();
  await load(t, OLD_SEASON);
  const lastSeason = async () => (await (await actingAs(t, ANN)).query(api.playerCard.playerCard.card, { leagueId, playerId: HULL_SCORER, now: LOADED_AT }))!.lastSeason;
  expect(await lastSeason()).toMatchObject({ season: OLD_SEASON, played: { appearances: PAST_MATCHES } });
  await load(t, SEASON_BEFORE);
  expect(await lastSeason()).toMatchObject({ season: SEASON_BEFORE, played: { appearances: PAST_MATCHES } });
});

test("no waiver, trade, deadline, letter or league job follows, and stars only from last season", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  sending();
  await load(t, OLD_SEASON);
  const own = ["football/feed/sportmonksReload:season", "stats/seasonStats:rebuild", "stats/seasonPoints:rebuildPast"];
  expect(await jobsAsked(t)).toEqual(new Set(own));

  await load(t, SEASON_BEFORE);
  expect(await jobsAsked(t)).toEqual(new Set([...own, "stars/starsRefresh:refreshAll", "stars/starsRefresh:refreshGone", "stars/starsRefresh:rank"]));
  expect((await rowsOf(t, "letters")).filter(({ at }) => at >= LOADED_AT)).toEqual([]);
  expect((await rowsOf(t, "gameweekStarts")).filter(({ season }) => season < THIS_SEASON)).toEqual([]);
});

test("a second run asks for no match again and changes nothing", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  sending();
  await load(t, SEASON_BEFORE);
  const before = await rowsHeld(t);

  vi.setSystemTime(LOADED_AT + HOUR_MS);
  const asked = sending();
  await load(t, SEASON_BEFORE);
  expect(asked).toEqual([]);
  expect(await rowsHeld(t)).toEqual(before);
});

test("the next six-hourly read leaves every past row as it was", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  sending();
  await load(t, SEASON_BEFORE);
  const past = async () => {
    const [clubs, players, fixtures] = [await rowsOf(t, "clubs"), await rowsOf(t, "players"), await rowsOf(t, "fixtures")];
    return [...clubs, ...players, ...fixtures].filter(({ droppedAt }) => droppedAt === LOADED_AT);
  };
  const before = await past();
  expect(before).toHaveLength(PAST_MATCHES + 2); // With Leeds and the man gone since.

  vi.setSystemTime(LOADED_AT + HOUR_MS);
  await sync(t);
  expect((await syncs(t)).map(({ outcome }) => outcome.ok)).toEqual([true, true]);
  expect(await past()).toEqual(before);
});

test("one season refused half way leaves the others whole, and run again it is carried on from what is held", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  sending();
  await load(t, SEASON_BEFORE);
  silenceConsoleError();
  sending({ answered: 1 });
  await load(t, OLD_SEASON);
  expect((await statuses(t)).size).toBe(PAST_MATCHES + MATCHES_A_CALL);
  expect((await rowsOf(t, "playerSeasonStats")).filter(({ season }) => season === OLD_SEASON)).toEqual([]);

  const asked = sending();
  await load(t, OLD_SEASON);
  expect(asked).toEqual([codesOf(OLD_SEASON).slice(MATCHES_A_CALL)]);
  for (const season of [OLD_SEASON, SEASON_BEFORE]) {
    expect((await rowsOf(t, "playerSeasonStats")).find((row) => row.season === season && row.playerId === HULL_SCORER)?.stats.goals_scored).toBe(2 * PAST_MATCHES);
  }
});

test("S20.40: a season to 2023/24 has its cards from the events, a card for no player named; from 2024/25 they are his own stats'", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  const warned = silenceConsoleWarn();
  const card = (id: number, type_id: number, player_id: number | null) =>
    ({ id, type_id, player_id, participant_id: HULL, related_player_id: null, result: null, info: null, addition: null, minute: 80, extra_minute: null });
  const change: Change = (raw) => {
    raw.events!.push(card(1, SM_EVENT_TYPE.yellowCard, PAST_MAN), card(2, SM_EVENT_TYPE.secondYellow, PAST_MAN), card(3, SM_EVENT_TYPE.yellowCard, HULL_SCORER), card(4, SM_EVENT_TYPE.yellowCard, null));
  };
  sending({ change });
  for (const season of [2023, 2024]) await load(t, season);

  const statsIn = async (code: number, season: number) => (await recordsOf(t, code)).find((record) => record.season === season)!.stats;
  expect(await statsIn(PAST_MAN, 2023)).toMatchObject({ yellow_cards: 1, second_yellow: 1 });
  expect(await statsIn(HULL_SCORER, 2023)).toMatchObject({ yellow_cards: 1 });
  expect(await statsIn(HULL_SCORER, 2023)).not.toHaveProperty("red_cards");
  expect(await statsIn(HULL_SCORER, 2024)).not.toHaveProperty("yellow_cards");
  const said = warned.mock.calls.flat().filter((line) => String(line).includes("cards for no player"));
  expect(said).toHaveLength(PAST_MATCHES);
  expect(said).toContain(`match ${codesOf(2023)[0]}: 1 cards for no player in its lineups, so in nobody's stats: events 4`);
});

test("a stat a past season never sends is left out of a man's match and his totals, never 0", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  sending();
  await load(t, OLD_SEASON);
  const [record] = await recordsOf(t, HULL_SCORER);
  const totals = (await rowsOf(t, "playerSeasonStats")).find(({ playerId }) => playerId === HULL_SCORER)!;
  for (const stats of [record.stats, totals.stats]) for (const never of ["ball_recovery", "recoveries", "expected_goals"]) expect(stats).not.toHaveProperty(never);
});

test("S07.16: a match never played is left out and one with a man's stats missing loads, his worked out; a man sent with no more than a name is held under it", SLOW_TEST, async () => {
  const { t } = await playedLeague();
  const failures = silenceConsoleError();
  const warned = silenceConsoleWarn();
  const [awarded, unsent, plain] = codesOf(SEASON_BEFORE);
  const manIn = (raw: RawFixture, code: number): RawLineup => raw.lineups!.find((man) => man.player_id === code)!;
  sending({
    change: (raw, id) => {
      if (id === awarded) raw.state_id = SM_STATE.awarded;
      if (id === unsent) manIn(raw, HULL_SCORER).details = [];
      if (id === unsent || id === plain) Object.assign(manIn(raw, PAST_MAN), { player: null, player_name: "Mohamed Belloumi" });
    },
  });
  await load(t, SEASON_BEFORE);

  expect(warned.mock.calls.flat()).toContain(`Past season: matches never played, left out: ${awarded}`);
  expect((await rowsOf(t, "fixtures")).map(({ fixtureId }) => fixtureId)).not.toContain(awarded);
  expect(failures.mock.calls.flat().find((line) => String(line).startsWith(`match ${unsent} wasn't loaded and locked`))).toBeUndefined();
  expect([...(await statuses(t)).values()].filter(({ state }) => state === "locked")).toHaveLength(PAST_MATCHES - 1);
  expect((await recordsOf(t, HULL_SCORER)).find(({ fixtureId }) => fixtureId === unsent)).toMatchObject({ arrived: false, workedOut: expect.arrayContaining(["minutes"]) });
  expect((await rowsOf(t, "players")).find(({ playerId }) => playerId === PAST_MAN)).toMatchObject({ name: "Mohamed Belloumi", fullName: "Mohamed Belloumi" });
  expect(await rowsOf(t, "abandonedMatches")).toEqual([]);
});

test("the season being played, and one Sportmonks doesn't list, are refused before anything is written", async () => {
  const { t } = await playedLeague();
  sending();
  const before = await rowsHeld(t);
  await expect(load(t, THIS_SEASON)).rejects.toThrow("2026/27 isn't a past season");
  await expect(load(t, 2019)).rejects.toThrow("Sportmonks sent no 2019/20 season");
  expect(await rowsHeld(t)).toEqual(before);
});
