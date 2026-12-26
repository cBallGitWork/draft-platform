import { expect, test } from "vitest";
import { api } from "../../../../convex/_generated/api";
import { clubResultOf } from "../../../../convex/football/clubs/clubFixtures";
import { FORM_RESULTS } from "../../../../convex/table/standings";
import { refusals } from "../../../../convex/shared/leagueAccess";
import { DAY_MS, HOUR_MS } from "../../../../convex/shared/time";
import { actingAs, addManager, ADMIN, adminCreatesLeague, ANN, OUTSIDER } from "../../../support/convex/leagues.harness";
import { holdRecordedPlStandings, syncRun } from "../../../support/convex/seasonSync.harness";
import { fakeResend, signInDeployment } from "../../../support/convex/signIn.harness";
import { expectRefused, SLOW_TEST } from "../../../support/convex/test.harness";
import { SM, sportmonksSeason } from "../../../support/recorded/sportmonks.payloads";
import { recordedSeason } from "../../../support/recorded/season.payloads";
import { mapSportmonks } from "../../../../convex/football/feed/sportmonks";

// A real club's page (#1936; spec/18, Club pages), the same read for any club the league's
// competitions hold (`S18.11`): its table place, its last five results, its next match as an
// opponent card (`S18.7`), and its matches this season (`S18.9`), one read per club and league.

/** Coventry, 19th after gameweek 8 in the recording, at home to Sunderland, bottom, in gameweek 9. */
const COVENTRY_CODE = 9;
const SUNDERLAND_CODE = 56;

async function setUp() {
  const t = await signInDeployment();
  await syncRun(t, recordedSeason());
  await holdRecordedPlStandings(t);
  // After the sync, which fakes the feeds' fetch: the league's letters go by email.
  fakeResend();
  const leagueId = await adminCreatesLeague(t);
  await addManager(t, leagueId, ANN);
  return { t, leagueId };
}

test("a club's page has its place, its last five results, its next match and its season's matches", SLOW_TEST, async () => {
  const { t, leagueId } = await setUp();
  const page = (await (await actingAs(t, ANN)).query(api.football.clubs.clubPage.ofClub, { leagueId, clubId: COVENTRY_CODE }))!;

  expect(page.club).toMatchObject({ clubId: COVENTRY_CODE, name: "Coventry City" });
  expect(page.position).toBe(19);
  // Three a win and one a draw, over the season so far.
  const results = page.fixtures.map(clubResultOf);
  expect(page.points).toBe(3 * results.filter((result) => result === "won").length + results.filter((result) => result === "drawn").length);
  expect(page.form).toHaveLength(FORM_RESULTS);
  // Every match the club plays, in kickoff order, from its side.
  expect(page.fixtures.length).toBeGreaterThan(30);
  expect(page.fixtures.every(({ opponent }) => opponent.clubId !== COVENTRY_CODE)).toBe(true);
  const played = page.fixtures.filter(({ score }) => score?.state === "fullTime");
  expect(played.map(({ gameweek }) => gameweek)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);

  expect(page.next).toMatchObject({ gameweek: 9, atHome: true, opponent: { clubId: SUNDERLAND_CODE }, opponentPosition: 20 });
  expect(page.next!.opponentForm).toHaveLength(FORM_RESULTS);
});

test("S18.7: a match the admin marked abandoned isn't the club's next until it has a new date", SLOW_TEST, async () => {
  const { t, leagueId } = await setUp();
  const ann = await actingAs(t, ANN);
  const coventry = async () => (await ann.query(api.football.clubs.clubPage.ofClub, { leagueId, clubId: COVENTRY_CODE }))!;
  const { next, fixtures } = await coventry();
  const { fixtureId, kickoff } = next!;
  await t.run((ctx) => ctx.db.insert("abandonedMatches", { fixtureId, by: ADMIN, at: kickoff + HOUR_MS }));

  const abandoned = await coventry();
  expect(abandoned.next).toMatchObject({ gameweek: 10 });
  expect(abandoned.fixtures).toEqual(fixtures);

  await t.run(async (ctx) => {
    const fixture = (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", fixtureId)).unique())!;
    await ctx.db.patch("fixtures", fixture._id, { kickoff: kickoff + DAY_MS });
  });
  expect((await coventry()).next).toMatchObject({ fixtureId, kickoff: kickoff + DAY_MS });
});

// The header's stadium, capacity and manager (#1938), as the Sportmonks read writes them into the
// club's row: Celtic's from the recorded season, put on Coventry's row while the site's clubs still
// come from FPL (#1424).
test("a club's page has its stadium, capacity and manager where its row holds them, and none made up where it doesn't", SLOW_TEST, async () => {
  const { t, leagueId } = await setUp();
  const celtic = mapSportmonks(sportmonksSeason()).clubs.find(({ clubId }) => clubId === SM.celtic)!;
  const ann = await actingAs(t, ANN);
  expect((await ann.query(api.football.clubs.clubPage.ofClub, { leagueId, clubId: COVENTRY_CODE }))!.club).toEqual({ clubId: COVENTRY_CODE, name: "Coventry City", shortName: expect.any(String) });

  await t.run(async (ctx) => {
    const row = (await ctx.db.query("clubs").withIndex("by_clubId", (q) => q.eq("clubId", COVENTRY_CODE)).unique())!;
    await ctx.db.patch(row._id, { stadium: celtic.stadium, capacity: celtic.capacity, manager: celtic.manager });
  });
  expect((await ann.query(api.football.clubs.clubPage.ofClub, { leagueId, clubId: COVENTRY_CODE }))!.club).toMatchObject({ stadium: "Celtic Park", capacity: 60411, manager: "Martin O'Neill" });
});

test("a club the football sync doesn't hold has no page; someone outside the league can't read one", SLOW_TEST, async () => {
  const { t, leagueId } = await setUp();
  expect(await (await actingAs(t, ANN)).query(api.football.clubs.clubPage.ofClub, { leagueId, clubId: 999 })).toBeNull();
  await expectRefused((await actingAs(t, OUTSIDER)).query(api.football.clubs.clubPage.ofClub, { leagueId, clubId: COVENTRY_CODE }), refusals.notInLeague);
});
