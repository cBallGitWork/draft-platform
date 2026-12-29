import { expect, test } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import { pointsOverrideRefusals } from "../../../../convex/football/competitionTable/clubPointsOverrides";
import type { ScoreRead } from "../../../../convex/football/matches/scoreReads";
import { refusals } from "../../../../convex/shared/leagueAccess";
import { PREMIER_LEAGUE } from "../../../../convex/shared/competitions";
import { HOUR_MS } from "../../../../convex/shared/time";
import { actingAs } from "../../../support/convex/leagues.harness";
import { holdRecordedPlStandings, syncRun } from "../../../support/convex/seasonSync.harness";
import { HULL } from "../../../support/convex/matchStats.harness";
import { asAdmin } from "../../../support/convex/positionsSync.harness";
import { expectRefused, freshConvex, type TestConvex } from "../../../support/convex/test.harness";
import { recordedSeason } from "../../../support/recorded/season.payloads";
import { clubCodeOfPlTeam, recordedStandings } from "../../../support/recorded/standings.payloads";

// The Premier League table on the section (spec/18, The table): Sportmonks' standings as held
// (`S18.2`), provisional while a match in them is being played and each club's places moved since
// the live gameweek began (`S18.4`), and a club's total the admin set (#898) re-sorting it.

const MANAGER = "manager@example.com";

async function shownTable(t: TestConvex) {
  return (await actingAs(t, MANAGER)).query(api.football.competitionTable.standings.ofSeason, {});
}

/** A row as [position, club code, P, W, D, L, GF, GA, GD, Pts]. */
type Line = [number, number, number, number, number, number, number, number, number, number];
async function lines(t: TestConvex): Promise<Line[]> {
  return (await shownTable(t)).rows.map((row) => [
    row.position,
    row.club.code,
    row.played,
    row.won,
    row.drawn,
    row.lost,
    row.goalsFor,
    row.goalsAgainst,
    row.goalDifference,
    row.points,
  ]);
}

/** The recorded season held, and the Premier League's table at the same moment. */
async function recordedTable() {
  const t = freshConvex();
  await syncRun(t, recordedSeason());
  await holdRecordedPlStandings(t);
  return t;
}

test("S18.2: the Premier League's standings held give the table as it showed them, gameweek 8 all played", async () => {
  const t = await recordedTable();

  const premierLeagues: Line[] = recordedStandings.map(({ team, position, overall }) => [
    position,
    clubCodeOfPlTeam.get(team.id)!,
    overall.played,
    overall.won,
    overall.drawn,
    overall.lost,
    overall.goalsFor,
    overall.goalsAgainst,
    overall.goalsDifference,
    overall.points,
  ]);
  expect(premierLeagues).toHaveLength(20);
  expect(await lines(t)).toEqual(premierLeagues);
  const { provisional, liveGameweek } = await shownTable(t);
  expect({ provisional, liveGameweek }).toEqual({ provisional: false, liveGameweek: null });
});

test("S18.2: before the competition's first standings are read, the table is empty", async () => {
  const t = freshConvex();
  await syncRun(t, recordedSeason());

  expect(await shownTable(t)).toEqual({ rows: [], provisional: false, liveGameweek: null });
});

// Small seasons held by hand: three clubs, and their standings as the live tick leaves them.

const CLUBS = [
  { code: 1, name: "Arsenal", shortName: "ARS" },
  { code: 2, name: "Burnley", shortName: "BUR" },
  { code: 3, name: "Chelsea", shortName: "CHE" },
];

function read(t: TestConvex, readAt: number, score: Omit<ScoreRead, "fixtureCode">, fixtureCode: number) {
  return t.mutation(internal.football.matches.matchScores.upsertScores, { readBy: "live", competition: PREMIER_LEAGUE, readAt, reads: [{ fixtureCode, ...score }] });
}

test("while a gameweek is live, each club shows its places moved since it began; between gameweeks, none (S18.4)", async () => {
  const t = freshConvex();
  // Gameweek 3: Arsenal v Burnley being played, then Chelsea v Arsenal. The live tick has held
  // Arsenal 1st, up from 3rd as the gameweek began, Burnley 2nd from 1st, and Chelsea, whose row
  // it kept from gameweek 2, 3rd.
  await t.run(async (ctx) => {
    for (const club of CLUBS) await ctx.db.insert("clubs", club);
    await ctx.db.insert("fixtures", { code: 3, gameweek: 3, homeClubCode: 1, awayClubCode: 2, kickoff: 3 * HOUR_MS });
    await ctx.db.insert("fixtures", { code: 4, gameweek: 3, homeClubCode: 3, awayClubCode: 1, kickoff: 4 * HOUR_MS });
    const standing = { competition: PREMIER_LEAGUE, season: 1969, played: 3, won: 1, drawn: 0, lost: 2, goalsFor: 3, goalsAgainst: 3, goalDifference: 0, points: 3 };
    await ctx.db.insert("clubStandings", { ...standing, clubId: 1, position: 1, provisional: true, gameweekStart: { gameweek: 3, position: 3 } });
    await ctx.db.insert("clubStandings", { ...standing, clubId: 2, position: 2, provisional: true, gameweekStart: { gameweek: 3, position: 1 } });
    await ctx.db.insert("clubStandings", { ...standing, clubId: 3, position: 3, provisional: true, gameweekStart: { gameweek: 2, position: 2 } });
  });
  const before = await shownTable(t);
  expect(before.liveGameweek).toBeNull();
  expect(before.rows.map(({ moved }) => moved)).toEqual([null, null, null]);

  await read(t, 0, { state: "live", homeGoals: 3, awayGoals: 0, minutes: 60 }, 3);
  const live = await shownTable(t);
  expect({ liveGameweek: live.liveGameweek, provisional: live.provisional }).toEqual({ liveGameweek: 3, provisional: true });
  expect(live.rows.map(({ club, position, moved }) => [club.code, position, moved])).toEqual([
    [1, 1, 2],
    [2, 2, -1],
    [3, 3, 0],
  ]);

  // Its first match over, its second still to come: the gameweek stays live.
  await read(t, HOUR_MS, { state: "fullTime", homeGoals: 3, awayGoals: 0, minutes: 90 }, 3);
  expect((await shownTable(t)).liveGameweek).toBe(3);

  await read(t, HOUR_MS, { state: "fullTime", homeGoals: 0, awayGoals: 0, minutes: 90 }, 4);
  const over = await shownTable(t);
  expect(over.liveGameweek).toBeNull();
  expect(over.rows.every(({ moved }) => moved === null)).toBe(true);
});

test("S18.4: with a total set, places moved compare our table as the gameweek began with it now, not Sportmonks' (#4357)", async () => {
  const t = freshConvex();
  // Gameweek 3 being played. As it began Sportmonks had Burnley 1st on 9, Chelsea 2nd on 8, Derby
  // 3rd on 7 and Arsenal 4th on 6; now Derby 1st on 10, Arsenal 2nd on 9, Burnley 3rd on 9 and
  // Chelsea 4th on 8. The admin has set Arsenal's total to 0, so our table has them last throughout.
  await t.run(async (ctx) => {
    for (const club of [...CLUBS, { code: 4, name: "Derby County", shortName: "DER" }]) await ctx.db.insert("clubs", club);
    await ctx.db.insert("fixtures", { code: 3, gameweek: 3, homeClubCode: 1, awayClubCode: 2, kickoff: 3 * HOUR_MS });
    const standing = { competition: PREMIER_LEAGUE, season: 1969, played: 3, won: 1, drawn: 0, lost: 2, goalsFor: 3, goalsAgainst: 3, goalDifference: 0 };
    const held = [
      // [club, place now, points now, place as it began, points as it began]
      [4, 1, 10, 3, 7],
      [1, 2, 9, 4, 6],
      [2, 3, 9, 1, 9],
      [3, 4, 8, 2, 8],
    ];
    for (const [clubId, position, points, startPosition, startPoints] of held) {
      await ctx.db.insert("clubStandings", { ...standing, clubId, position, points, provisional: true, gameweekStart: { gameweek: 3, position: startPosition, points: startPoints } });
    }
    await ctx.db.insert("clubPointsOverrides", { season: 1969, clubCode: 1, points: 0 });
  });
  await read(t, 0, { state: "live", homeGoals: 1, awayGoals: 0, minutes: 60 }, 3);

  // Arsenal, up two on Sportmonks, stay 4th; Derby pass Burnley and Chelsea, who drop one each.
  expect((await shownTable(t)).rows.map(({ club, position, points, moved }) => [club.code, position, points, moved])).toEqual([
    [4, 1, 10, 2],
    [2, 2, 9, -1],
    [3, 3, 8, -1],
    [1, 4, 0, 0],
  ]);
});

// A club's points deduction: the admin sets its total (spec/18, The table: "you hard override the
// total points"; #898), and the table re-sorts by points, clubs level on them in the feed's order
// (Craig, 12 Nov 2026, on #1428: "Re-sort by points").

const setTotal = async (t: TestConvex, clubCode: number, points: number | null) =>
  (await asAdmin(t)).mutation(api.football.competitionTable.clubPointsOverrides.set, { clubCode, points });

// Hull City (HULL) are 10th on 10 points in the recorded table.

/** Each row from 10th down as [position, club code, points]. */
const lowerHalf = async (t: TestConvex) => (await lines(t)).slice(9).map(([position, club, , , , , , , , points]) => [position, club, points]);

test("a total the admin sets stands in place of the club's results' and places it, until he clears it", async () => {
  const t = await recordedTable();
  const asHeld = await lowerHalf(t);

  // Down to 7, level with Manchester United and Crystal Palace, and above them as the feed had it.
  await setTotal(t, HULL, 7);
  expect(await lowerHalf(t)).toEqual([
    [10, 11, 10],
    [11, 40, 10],
    [12, 91, 9],
    [13, 6, 9],
    [14, 54, 8],
    [15, HULL, 7],
    [16, 1, 7],
    [17, 31, 7],
    [18, 17, 6],
    [19, 9, 6],
    [20, 56, 5],
  ]);
  // Its record stays the feed's: only the total is set.
  expect((await lines(t)).find(([, club]) => club === HULL)).toEqual([15, HULL, 8, 2, 4, 2, 9, 8, 1, 7]);

  await setTotal(t, HULL, null);
  expect(await lowerHalf(t)).toEqual(asHeld);
});

test("a total is refused for a club not in the league now, or one that isn't whole, and from anyone but the admin", async () => {
  const t = await recordedTable();

  await expectRefused(setTotal(t, 99_999, 4), pointsOverrideRefusals.notCurrent);
  await expectRefused(setTotal(t, HULL, 4.5), pointsOverrideRefusals.notWhole);
  await expectRefused((await actingAs(t, MANAGER)).mutation(api.football.competitionTable.clubPointsOverrides.set, { clubCode: HULL, points: 4 }), refusals.notAdmin);
});

const clubPoints = async (t: TestConvex) => (await asAdmin(t)).query(api.football.competitionTable.standings.clubPoints, {});

test("S18.12: the admin reads each club's points, Sportmonks' and the total he set, which stays put whatever its results", async () => {
  const t = await recordedTable();
  await setTotal(t, HULL, 7);

  const held = await clubPoints(t);
  expect(held).toHaveLength(20);
  expect(held.find(({ clubCode }) => clubCode === HULL)).toEqual({ clubCode: HULL, sportmonks: 10, setTo: 7 });
  expect(held.filter(({ setTo }) => setTo !== null)).toHaveLength(1);

  // The feed's next read leaves his total as it was.
  await holdRecordedPlStandings(t);
  expect((await clubPoints(t)).find(({ clubCode }) => clubCode === HULL)?.setTo).toBe(7);

  await setTotal(t, HULL, null);
  expect((await clubPoints(t)).find(({ clubCode }) => clubCode === HULL)?.setTo).toBeNull();
});

test("S18.12: clubs' points are none before the table's first read, and only the admin's", async () => {
  const t = freshConvex();
  expect(await clubPoints(t)).toEqual([]);
  await expectRefused((await actingAs(t, MANAGER)).query(api.football.competitionTable.standings.clubPoints, {}), refusals.notAdmin);
});

test("with no season's matches held, a total is refused", async () => {
  await expectRefused(setTotal(freshConvex(), 2, 4), pointsOverrideRefusals.noSeason);
});

test("someone signed out is refused the table", async () => {
  const t = freshConvex();

  await expectRefused(t.query(api.football.competitionTable.standings.ofSeason, {}), refusals.signedOut);
});
