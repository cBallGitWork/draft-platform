import { beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { heldGameweeksSeason } from "../../../convex/gameweeks/seasonGameweeks";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { JULY } from "../../../convex/shared/time";
import { held, NOTHING_CHANGED, syncRun, syncWith } from "../../support/convex/seasonSync.harness";
import { CLUB_ID, clubIn, matchesOf, notStarted, RECORDED_COUNT, recordedKickoffs, recordedOpening } from "../../support/recorded/season.payloads";
import type { SportmonksPayloads } from "../../../convex/football/feed/sportmonksRaw";
import { actingAs, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { api } from "../../../convex/_generated/api";
import { freshConvex, silenceConsoleError, SLOW_TEST, type TestConvex } from "../../support/convex/test.harness";

// #66: each season's gameweeks are their own rows, last season's kept beside the new one's, and an
// empty schedule in the summer is Sportmonks between seasons, not a failed sync.

const THIS_SEASON_SYNC = Date.parse("2026-10-19T06:00:00Z");
const SUMMER_SYNC = Date.UTC(2027, JULY, 10);
const NEXT_SEASON_SYNC = Date.UTC(2027, JULY, 20);
/** A whole Premier League season's matches. */
const SEASON_MATCHES = 380;
/** What next season's match ids are past this season's, so none is taken for another. */
const NEXT_SEASON_CODES = 1_000_000;

/** The recording as Sportmonks sends it next summer: the same gameweek numbers and matches, a year on. */
function nextSeason() {
  const payloads = recordedOpening();
  payloads.league.currentseason = { id: payloads.league.currentseason!.id, name: "2027/2028" };
  for (const match of matchesOf(payloads)) {
    match.starting_at = match.starting_at!.replace("2026-", "2027-");
    match.starting_at_timestamp = null;
    notStarted(match);
  }
  return payloads;
}

/** Each held gameweek as season, number and deadline, sorted, with whether it is marked. */
async function gameweeks(t: TestConvex) {
  return (await held(t)).rounds
    .map(({ season, number, deadline, droppedAt }) => ({ season, number, deadline, dropped: droppedAt !== undefined }))
    .sort((a, b) => a.season - b.season || a.number - b.number);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(THIS_SEASON_SYNC);
});

test("next season's gameweeks are new rows: last season's are kept with their deadlines, marked as no longer sent", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const lastSeason = await gameweeks(t);

  vi.setSystemTime(NEXT_SEASON_SYNC);
  const outcome = await syncWith(t, nextSeason());

  expect(outcome).toMatchObject({
    ok: true,
    rounds: { received: RECORDED_COUNT.rounds, inserted: RECORDED_COUNT.rounds, updated: 0, marked: RECORDED_COUNT.rounds },
  });
  const now = await gameweeks(t);
  expect(now.filter(({ season }) => season === 2026)).toEqual(lastSeason.map((row) => ({ ...row, dropped: true })));
  expect(now.filter(({ season }) => season === 2027).map(({ dropped }) => dropped)).toEqual(
    Array(RECORDED_COUNT.rounds).fill(false),
  );
});

test("the season's schedule reads only the newest season's gameweeks once last season's are held beside it", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  vi.setSystemTime(NEXT_SEASON_SYNC);
  await syncWith(t, nextSeason());

  const newest = await t.run((ctx) => heldGameweeksSeason(ctx));

  expect(newest).toBe(2027);
  expect((await gameweeks(t)).filter(({ season }) => season === newest)).toHaveLength(RECORDED_COUNT.rounds);
});

/** The whole recorded season as Sportmonks first sends next season's: every match a new one, a year on. */
function nextWholeSeason() {
  const payloads = recordedKickoffs();
  payloads.league.currentseason = { id: payloads.league.currentseason!.id, name: "2027/2028" };
  for (const match of matchesOf(payloads)) {
    match.id += NEXT_SEASON_CODES;
    match.starting_at = match.starting_at!.replace(/^\d{4}/, (year) => String(Number(year) + 1));
    match.starting_at_timestamp = null;
  }
  return payloads;
}

test("the read that first sends a whole new season marks last season's whole season gone at once, and the Football page, table and club page still open (#4757)", async () => {
  const { t, leagueId } = await freshLeague({ managers: [ANN], morning: THIS_SEASON_SYNC });
  await syncWith(t, recordedKickoffs());
  const lastSeason = (await held(t)).fixtures.map(({ fixtureId }) => fixtureId);
  expect(lastSeason).toHaveLength(SEASON_MATCHES);

  vi.setSystemTime(NEXT_SEASON_SYNC);
  const outcome = await syncWith(t, nextWholeSeason());

  expect(outcome).toMatchObject({ ok: true, fixtures: { received: SEASON_MATCHES, inserted: SEASON_MATCHES, marked: SEASON_MATCHES } });
  const fixtures = (await held(t)).fixtures;
  expect(fixtures.filter(({ fixtureId }) => lastSeason.includes(fixtureId)).map(({ droppedAt }) => droppedAt)).toEqual(Array(SEASON_MATCHES).fill(NEXT_SEASON_SYNC));
  expect(fixtures.filter(({ droppedAt }) => droppedAt === undefined)).toHaveLength(SEASON_MATCHES);
  const ann = await actingAs(t, ANN);
  await expect(ann.query(api.football.competitionTable.rounds.firstKickoffs, {})).resolves.toBeTruthy();
  await expect(ann.query(api.football.competitionTable.standings.ofSeason, {})).resolves.toBeTruthy();
  await expect(ann.query(api.football.clubs.clubPage.ofClub, { leagueId, clubId: CLUB_ID.arsenal })).resolves.toBeTruthy();
});

/** What the promoted clubs' ids are past every held club's. */
const PROMOTED_CODES = 10_000;

/** `payloads` with two squadless clubs, never Arsenal or Coventry, swapped for two promoted ones in its
 *  clubs and its matches; returns the two gone down. */
function withTwoPromoted(payloads: SportmonksPayloads): number[] {
  const named: number[] = Object.values(CLUB_ID);
  const relegated = payloads.teams.filter(({ id, players }) => !named.includes(id) && (players ?? []).length === 0).slice(0, 2);
  const promoted = new Map(relegated.map(({ id }) => [id, id + PROMOTED_CODES]));
  for (const team of relegated) Object.assign(team, { id: promoted.get(team.id)!, name: `Promoted ${team.id}`, short_code: null });
  for (const side of matchesOf(payloads).flatMap(({ participants }) => participants ?? [])) side.id = promoted.get(side.id) ?? side.id;
  return [...promoted.keys()];
}

test("between seasons, with next season's clubs held and none of its matches, every club that stayed up has its page, last season's results on it, until the matches come and after (#4828; S18.7, S18.9)", SLOW_TEST, async () => {
  const { t, leagueId } = await freshLeague({ managers: [ANN], morning: THIS_SEASON_SYNC });
  await syncWith(t, recordedKickoffs());
  const summer = { ...nextSeason(), schedule: [] };
  const relegated = withTwoPromoted(summer);
  const stayedUp = summer.teams.map(({ id }) => id).filter((code) => code < PROMOTED_CODES);

  vi.setSystemTime(SUMMER_SYNC);
  expect(await syncWith(t, summer)).toMatchObject({ ok: true, betweenSeasons: true });

  const ann = await actingAs(t, ANN);
  const pageOf = (clubId: number) => ann.query(api.football.clubs.clubPage.ofClub, { leagueId, clubId });
  for (const code of stayedUp) {
    const page = (await pageOf(code))!;
    expect(page.fixtures.length).toBeGreaterThan(0);
    for (const gone of relegated) {
      const against = page.fixtures.filter(({ opponent }) => opponent.clubId === gone);
      expect(against.map(({ opponent }) => opponent.name)).toEqual(against.map(() => clubIn(recordedKickoffs(), gone).name));
    }
  }

  vi.setSystemTime(NEXT_SEASON_SYNC);
  const fixturesLoaded = nextWholeSeason();
  withTwoPromoted(fixturesLoaded);
  expect(await syncWith(t, fixturesLoaded)).toMatchObject({ ok: true });
  for (const code of stayedUp) await expect(pageOf(code)).resolves.toBeTruthy();
});

test("an empty fixtures list in the summer is between seasons: the run is ok, and last season's fixtures stay unmarked", async () => {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const fixtures = (await held(t)).fixtures;
  const summer = recordedOpening();
  summer.schedule = [];

  vi.setSystemTime(SUMMER_SYNC);
  const run = await syncRun(t, summer);

  expect(run.outcome).toMatchObject({ ok: true, betweenSeasons: true, fixtures: { received: 0, ...NOTHING_CHANGED } });
  expect((await held(t)).fixtures).toEqual(fixtures);
});

test("an empty fixtures list in January is a failed run on record, and everything held stays as it was", async () => {
  silenceConsoleError();
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  const before = await held(t);

  vi.setSystemTime(Date.UTC(2027, 0, 10));
  expect(await syncWith(t, { ...recordedOpening(), schedule: [] })).toMatchObject({ ok: false, error: expect.stringContaining("sent no matches") });
  expect(await held(t)).toEqual(before);
});

test("a run with fixtures sent names no between seasons", async () => {
  const t = freshConvex();

  expect(await syncWith(t, recordedOpening())).not.toHaveProperty("betweenSeasons");
});

describe("the season just played is last season from then on, priced whole under the scoring as it stands (S20.40, spec/19)", () => {
  const PLAYED = 2026;
  const rebuilds = (t: TestConvex) =>
    t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter(({ name }) => name === "stats/seasonPoints:rebuildPast").map(({ args }) => args[0]));
  /** The recorded season held, one player with totals in it. */
  async function playedSeason() {
    const t = freshConvex();
    await syncWith(t, recordedOpening());
    await t.run((ctx) => ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: PLAYED, playerId: 1, stats: { minutes: 90 } }));
    return t;
  }

  test("as the new season's matches are first held, and not again on the next read", async () => {
    const t = await playedSeason();
    expect(await rebuilds(t)).toEqual([]);
    vi.setSystemTime(NEXT_SEASON_SYNC);
    await syncWith(t, nextSeason());
    expect(await rebuilds(t)).toEqual([{ cursor: null, season: PLAYED }]);
    await syncWith(t, nextSeason());
    expect(await rebuilds(t)).toHaveLength(1);
  });

  test("as every match of it is dropped, before a new one is held", async () => {
    const t = await playedSeason();
    await t.mutation(internal.football.matches.droppedRows.markDropped, {
      table: "fixtures", competition: PREMIER_LEAGUE, sentKeys: [], droppedAt: SUMMER_SYNC, paginationOpts: { numItems: RECORDED_COUNT.fixtures, cursor: null },
    });
    expect(await rebuilds(t)).toEqual([{ cursor: null, season: PLAYED }]);
  });

  test("a read in the season itself prices no past season", async () => {
    const t = await playedSeason();
    await syncWith(t, recordedOpening());
    expect(await rebuilds(t)).toEqual([]);
  });
});
