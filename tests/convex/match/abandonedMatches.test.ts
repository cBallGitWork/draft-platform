import { expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { abandonRefusals } from "../../../convex/match/abandonedMatches";
import { adminByline, matchWords, overridesWentWords, tookBackWords, unabandonedSubject } from "../../../convex/mail/letterWords";
import { refusals } from "../../../convex/shared/leagueAccess";
import { UNSURE } from "../../../convex/shared/starsShape";
import { GAMEWEEK, HULL_POINTS, HULL_SCORER, nameOf, readTable, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, lockMatch, storedLeague, storeLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { deletes, undoes } from "../../support/convex/leagueDeletion.harness";
import { actingAs, ADMIN, ANN, COMMISSIONER } from "../../support/convex/leagues.harness";
import { insertPlayerRows } from "../../support/convex/footballRows.harness";
import { EVERTON_CLUB, HULL, HULL_CITY, HULL_EVERTON, mergedHullEverton } from "../../support/convex/matchStats.harness";
import { fakeClaude } from "../../support/convex/scouts.harness";
import { signInDeployment } from "../../support/convex/signIn.harness";
import { holdStarsPlayers, MATCHES, refreshEveryone, SCORER, starsRows } from "../../support/convex/stars.harness";
import { clockRunsTo, expectRefused } from "../../support/convex/test.harness";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";

// The admin marks a match abandoned, or takes the mark back (#904; spec/05 S05.6, S05.7, S05.46,
// S05.47): Hull v Everton, locked and stored, Ann fielding Hull and Bob Everton, so every man in
// either lineup played in it.

const MATCH_NAME = matchWords(HULL_CITY.name, EVERTON_CLUB.name);

const marks = async ({ t }: ScoresLeague, by = ADMIN, fixtureCode: number = HULL_EVERTON) => {
  // A final gameweek scored again asks for its recap (home/recaps.ts).
  fakeClaude();
  await (await actingAs(t, by)).mutation(api.match.abandonedMatches.mark, { fixtureCode });
  await clockRunsTo(t, Date.now());
};
const unmarks = async ({ t }: ScoresLeague, by = ADMIN) => {
  await (await actingAs(t, by)).mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });
  await clockRunsTo(t, Date.now());
};
const overridesScorer = async ({ t, leagueId }: ScoresLeague) =>
  (await actingAs(t, COMMISSIONER)).mutation(api.table.pointsOverrides.override, {
    leagueId,
    fixtureCode: HULL_EVERTON,
    playerCode: HULL_SCORER,
    points: 12,
    reason: "A goal the feed missed",
  });

/** Gameweek 6's points, Ann's then Bob's, as the table has them and as stored. */
async function gameweekPoints(league: ScoresLeague) {
  const table = (await readTable(league))!.results.find((each) => each.gameweek === GAMEWEEK)!.teams.map(({ points }) => points);
  const stored = await league.t.run(async (ctx) => (await ctx.db.query("finalScores").collect()).map(({ points }) => points));
  return { table, stored };
}
/** Each team's minutes in the stat race, Ann's then Bob's: a team with no totals held has none. */
const raceMinutes = ({ t, annsTeam, bobsTeam }: ScoresLeague) =>
  t.run(async (ctx) => {
    const totals = await ctx.db.query("teamSeasonStats").collect();
    return [annsTeam, bobsTeam].map((teamId) => totals.find((row) => row.teamId === teamId)?.stats.minutes ?? 0);
  });
const recordsOf = ({ t }: ScoresLeague) => t.run((ctx) => ctx.db.query("playerMatchStats").collect());
const lettersAbout = async ({ t }: ScoresLeague, subject: string) => (await t.run((ctx) => ctx.db.query("letters").collect())).filter((letter) => letter.subject === subject);

test("a match marked abandoned counts as never played: its records and overrides go, every man in it scores nothing, and the league is told", async () => {
  const league = await storedLeague();
  await overridesScorer(league);
  const scorer = await nameOf(league, HULL_SCORER);

  await marks(league);

  expect(await recordsOf(league)).toEqual([]);
  expect(await league.t.run((ctx) => ctx.db.query("pointsOverrides").collect())).toEqual([]);
  const page = await (await actingAs(league.t, ANN)).query(api.match.matchPage.ofMatch, { leagueId: league.leagueId, fixtureCode: HULL_EVERTON });
  expect(page?.abandoned).toBe(true);
  // Every man fielded played in it, so every slot is empty and the bench can't fill one.
  expect(await gameweekPoints(league)).toEqual({ table: [0, 0], stored: [0, 0] });
  // His season's goal went with the record.
  const season = await league.t.run((ctx) => ctx.db.query("playerSeasonStats").collect());
  expect(season.every((row) => Object.values(row.stats).every((value) => value === 0))).toBe(true);

  const letters = await lettersAbout(league, `${MATCH_NAME} was abandoned`);
  expect(letters.length).toBeGreaterThan(0);
  expect(new Set(letters.map((letter) => letter.leagueId))).toEqual(new Set([league.leagueId]));
  expect(letters[0].kind).toBe("commissioner");
  expect(letters[0].body).toContain(`${adminByline} marked ${MATCH_NAME}, gameweek ${GAMEWEEK}, abandoned.`);
  expect(letters[0].body).toContain(overridesWentWords([scorer]));
});

test("while the mark stands the feeds write nothing for the match", async () => {
  const league = await storedLeague();
  await marks(league);

  await league.t.mutation(internal.stats.matchStats.upsertMatch, { fixtureCode: HULL_EVERTON, competition: PREMIER_LEAGUE, readAt: Date.now(), records: mergedHullEverton() });
  expect(await recordsOf(league)).toEqual([]);
  const due = await league.t.query(internal.stats.matchStatsDue.due, { now: Date.now(), competition: PREMIER_LEAGUE });
  expect(due.matches).toEqual([]);
});

test("taking the mark back has the next read write the match again, the deleted override staying deleted, and tells the league", async () => {
  const league = await storedLeague();
  await overridesScorer(league);
  await marks(league);

  await unmarks(league);
  const due = await league.t.query(internal.stats.matchStatsDue.due, { now: Date.now(), competition: PREMIER_LEAGUE });
  expect(due.matches.map((match) => match.fixtureCode)).toEqual([HULL_EVERTON]);
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);

  expect((await recordsOf(league)).length).toBe(mergedHullEverton().length);
  expect(await league.t.run((ctx) => ctx.db.query("pointsOverrides").collect())).toEqual([]);
  expect((await gameweekPoints(league)).table[0]).toBe(HULL_POINTS);
  const [letter] = await lettersAbout(league, unabandonedSubject(MATCH_NAME));
  expect(letter.body).toContain(tookBackWords(adminByline, MATCH_NAME, GAMEWEEK));
});

test("S05.7 a match marked abandoned after its gameweek was stored comes off the stat race too", async () => {
  const league = await storedLeague();
  await league.t.mutation(internal.stats.teamSeasonStats.storeLeague, { leagueId: league.leagueId });
  expect((await raceMinutes(league)).every((minutes) => minutes > 0)).toBe(true);

  await marks(league);

  expect(await raceMinutes(league)).toEqual([0, 0]);
});

test("S05.46 the mark taken back and the match read again, the stat race counts it, though the gameweek was stored without it", async () => {
  const league = await storedLeague();
  await marks(league);
  expect(await raceMinutes(league)).toEqual([0, 0]);

  await unmarks(league);
  await fullTimeRecords(league);
  await lockMatch(league);
  await clockRunsTo(league.t, Date.now());

  expect((await raceMinutes(league)).every((minutes) => minutes > 0)).toBe(true);
});

test("S05.7 a match marked abandoned comes out of its players' stars, and everyone is ranked again", async () => {
  const t = await signInDeployment();
  await holdStarsPlayers(t);
  await refreshEveryone(t);
  vi.setSystemTime(Date.parse("2026-09-20T12:00:00Z"));

  await (await actingAs(t, ADMIN)).mutation(api.match.abandonedMatches.mark, { fixtureCode: MATCHES[0] });
  await clockRunsTo(t, Date.now());

  const scorer = (await starsRows(t)).get(SCORER.code)!;
  expect(scorer.matches).toBe(MATCHES.length - 1);
  // Two matches are too few to rate.
  expect(new Set(scorer.ratings.map(({ stars }) => stars))).toEqual(new Set([UNSURE]));
});

test("S05.56 a league whose squads hold a man of either club on neither team sheet, and none on them, gets no letter, on the mark or on taking it back", async () => {
  const league = await storedLeague();
  const { t, leagueId, annsTeam } = league;
  const unpicked = 990_001;
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("squadPlayers").collect()) await ctx.db.delete("squadPlayers", row._id);
    await insertPlayerRows(ctx, [{ code: unpicked, name: "Unpicked", fullName: "Hull's Unpicked", clubCode: HULL, positions: ["ST"] }]);
    await ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerCode: unpicked });
  });

  await marks(league);
  expect(await lettersAbout(league, `${MATCH_NAME} was abandoned`)).toEqual([]);
  await unmarks(league);
  expect(await lettersAbout(league, unabandonedSubject(MATCH_NAME))).toEqual([]);
});

test("S05.56 a match abandoned while live writes to a league whose squad holds a man on its live prints", async () => {
  const league = await storedLeague();
  const { t, leagueId, annsTeam } = league;
  const printed = 990_002;
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("squadPlayers").collect()) await ctx.db.delete("squadPlayers", row._id);
    await insertPlayerRows(ctx, [{ code: printed, name: "Printed", fullName: "Hull's Printed", clubCode: HULL, positions: ["ST"] }]);
    await ctx.db.insert("squadPlayers", { leagueId, teamId: annsTeam, playerCode: printed });
    await ctx.db.insert("liveMatchPrints", { fixtureCode: HULL_EVERTON, prints: [{ playerCode: printed, print: 1 }] });
  });

  await marks(league);
  const leaguesTold = async (subject: string) => new Set((await lettersAbout(league, subject)).map((letter) => letter.leagueId));
  expect(await leaguesTold(`${MATCH_NAME} was abandoned`)).toEqual(new Set([leagueId]));
  await unmarks(league);
  expect(await leaguesTold(unabandonedSubject(MATCH_NAME))).toEqual(new Set([leagueId]));
});

test("S05.56 a mark made before marks kept their team sheet sends no letter when taken back, though the league's squads hold men who played", async () => {
  const league = await storedLeague();
  await marks(league);
  // A mark from before #2483 has no team sheet on its row.
  await league.t.run(async (ctx) => {
    const held = (await ctx.db.query("abandonedMatches").first())!;
    await ctx.db.patch("abandonedMatches", held._id, { teamSheet: undefined });
  });

  await unmarks(league);
  expect(await lettersAbout(league, unabandonedSubject(MATCH_NAME))).toEqual([]);
});

test("a league being deleted, which its managers can't see, gets no letter, and its points are right once the deletion is undone", async () => {
  const league = await storedLeague();
  await deletes(league.t, COMMISSIONER, league.leagueId);
  await marks(league);
  expect(await lettersAbout(league, `${MATCH_NAME} was abandoned`)).toEqual([]);

  await undoes(league.t, COMMISSIONER, league.leagueId);
  await clockRunsTo(league.t, Date.now());
  expect(await gameweekPoints(league)).toEqual({ table: [0, 0], stored: [0, 0] });
});

test("only the admin marks a match, once, and only one that has kicked off", async () => {
  const league = await storedLeague();
  await expectRefused(marks(league, COMMISSIONER), refusals.notAdmin);
  await expectRefused(unmarks(league), abandonRefusals.notMarked);
  await expectRefused(marks(league, ADMIN, 424_242), abandonRefusals.noMatch);
  await league.t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { code: 424_243, gameweek: GAMEWEEK + 1, homeClubCode: HULL_CITY.code, awayClubCode: EVERTON_CLUB.code, kickoff: Date.now() + 60_000 });
  });
  await expectRefused(marks(league, ADMIN, 424_243), abandonRefusals.notKickedOff);

  await marks(league);
  await expectRefused(marks(league), abandonRefusals.alreadyMarked);
});
