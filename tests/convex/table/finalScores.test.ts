import { expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { silenceConsoleError, everyJobRuns, pendingJobs } from "../../support/convex/test.harness";
import { fakeClaude } from "../../support/convex/scouts.harness";
import { actingAs, addManagers, COMMISSIONER, CAT, leagueRow } from "../../support/convex/leagues.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import {
  EVERTON_POINTS,
  GAMEWEEK,
  HULL_POINTS,
  HULL_SCORER,
  readTable,
  scoresLeague,
  type ScoresLeague,
} from "../../support/convex/gameweekScores.harness";
import {
  fullTimeRecords,
  holdMovedIn,
  lockMatch,
  lockMovedIn,
  MOVED_IN,
  rearrangeMovedIn,
  storeLeague,
  writeOverAnns,
  WRITTEN_OVER,
} from "../../support/convex/gameweekScoresMatch.harness";
import { holdTypoRule, TYPO_STAT } from "../../support/convex/gameweekScoresFixes.harness";
import { seasonGameweekCount } from "../../../convex/gameweeks/seasonGameweeks";
import { seasonGameweeks } from "../../../convex/gameweeks/usedGameweeks";
import { MATCHUP_POINTS } from "../../../convex/table/standings";

// Storing a gameweek's scores once final (#418): every match in it locked, each team's points are
// stored and read from then on, so the table never scores the whole season on each read. A gameweek
// not yet final is still worked out live; `rescore` stores one again.

const finalRows = ({ t }: ScoresLeague) => t.run((ctx) => ctx.db.query("finalScores").collect());
/** Each stored row's team and points, in team order. */
const stored = async (league: ScoresLeague) => (await finalRows(league)).map(({ gameweek, teamId, points }) => ({ gameweek, teamId, points }));
/** Ann's points in gameweek 6 as the table reads them. */
const annsPoints = async (league: ScoresLeague) =>
  (await readTable(league))!.results.find((each) => each.gameweek === GAMEWEEK)!.teams.find((team) => team.teamId === league.annsTeam);

test("once the match locks, each team's points are stored, and the table reads them from then on", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);

  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await stored(league)).toEqual([
    { gameweek: GAMEWEEK, teamId: league.annsTeam, points: HULL_POINTS },
    { gameweek: GAMEWEEK, teamId: league.bobsTeam, points: EVERTON_POINTS },
  ]);
  await writeOverAnns(league);
  expect(await annsPoints(league)).toMatchObject({ points: WRITTEN_OVER, provisional: false });
  // Stored once: a second ask stores nothing more.
  expect(await storeLeague(league)).toEqual([]);
});

test("a team that held no lineup in a gameweek begun before #637 still scores 0 there, its squad on the bench, stored unmarked (#1040)", async () => {
  const league = await scoresLeague();
  // Bob's squad was made before teams held a first lineup: no row is in force.
  await league.t.run(async (ctx) => {
    const bobs = (await ctx.db.query("lineups").collect()).find((row) => row.teamId === league.bobsTeam)!;
    await ctx.db.delete("lineups", bobs._id);
  });
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);
  expect((await stored(league))[1]).toEqual({ gameweek: GAMEWEEK, teamId: league.bobsTeam, points: 0 });
  const bob = (await readTable(league))!.results.find((each) => each.gameweek === GAMEWEEK)!.teams.find((team) => team.teamId === league.bobsTeam);
  expect(bob).toEqual({ teamId: league.bobsTeam, teamName: expect.any(String), points: 0, provisional: false });
});

test("a starter released after the deadline is in the stored score: it freezes the squad at the deadline (#415)", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await (await actingAs(league.t, COMMISSIONER)).mutation(api.squads.squads.release, { leagueId: league.leagueId, playerCode: HULL_SCORER });
  await lockMatch(league);

  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect((await stored(league)).map(({ points }) => points)).toEqual([HULL_POINTS, EVERTON_POINTS]);
});

test("the lock itself asks every league to store what it made final", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  // Storing it final starts the league's recap (home/recaps.ts), which the clock run on here writes.
  fakeClaude();
  await lockMatch(league);
  await everyJobRuns(league.t);

  expect((await stored(league)).map(({ points }) => points)).toEqual([HULL_POINTS, EVERTON_POINTS]);
});

test("inside the corrections window nothing is stored, and the table works the points out live", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);

  expect(await storeLeague(league)).toEqual([]);
  expect(await finalRows(league)).toEqual([]);
  expect(await annsPoints(league)).toMatchObject({ points: HULL_POINTS, provisional: true });
});

test("a gameweek with no match held is never final, so a match moved into it later still counts", async () => {
  const league = await scoresLeague();
  await league.t.run(async (ctx) => {
    for (const row of await ctx.db.query("fixtures").collect()) await ctx.db.delete("fixtures", row._id);
  });

  expect(await storeLeague(league)).toEqual([]);
  expect(await annsPoints(league)).toMatchObject({ points: 0, provisional: false });
});

test("a team added after a gameweek was stored is worked out alone and stored beside the rest, which stay as stored", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);
  await writeOverAnns(league);
  const [catsTeam] = await addManagers(league.t, league.leagueId, [CAT]);

  expect(await annsPoints(league)).toMatchObject({ points: WRITTEN_OVER, provisional: false });
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await stored(league)).toEqual([
    { gameweek: GAMEWEEK, teamId: league.annsTeam, points: WRITTEN_OVER },
    { gameweek: GAMEWEEK, teamId: league.bobsTeam, points: EVERTON_POINTS },
    { gameweek: GAMEWEEK, teamId: catsTeam, points: 0 },
  ]);
});

const storedCodes = async (league: ScoresLeague) => (await finalRows(league)).map((row) => row.fixtureCodes.toSorted());

test("a match moved into a stored gameweek reopens it: worked out live, then stored afresh once that match locks", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);
  await writeOverAnns(league);
  await holdMovedIn(league);

  expect(await annsPoints(league)).toMatchObject({ points: HULL_POINTS });
  // Not final while the moved match hasn't locked, so nothing is stored over the old rows yet.
  expect(await storeLeague(league)).toEqual([]);

  await lockMovedIn(league);
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect((await stored(league)).map(({ points }) => points)).toEqual([HULL_POINTS, EVERTON_POINTS]);
  expect(await storedCodes(league)).toEqual([[HULL_EVERTON, MOVED_IN].toSorted(), [HULL_EVERTON, MOVED_IN].toSorted()]);
});

test("a postponed match with no new date never holds its gameweek open: final once the rest lock, reopened if rearranged into it (#2040)", async () => {
  const league = await scoresLeague();
  await holdMovedIn(league, null);
  await fullTimeRecords(league);
  await lockMatch(league);

  expect(await annsPoints(league)).toMatchObject({ points: HULL_POINTS, provisional: false });
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await storedCodes(league)).toEqual([[HULL_EVERTON], [HULL_EVERTON]]);

  // Given a date inside the gameweek, it counts: not final, so worked out live, until it locks.
  await writeOverAnns(league);
  await rearrangeMovedIn(league);
  expect(await annsPoints(league)).toMatchObject({ points: HULL_POINTS });
  expect(await storeLeague(league)).toEqual([]);
  await lockMovedIn(league);
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await storedCodes(league)).toEqual([[HULL_EVERTON, MOVED_IN].toSorted(), [HULL_EVERTON, MOVED_IN].toSorted()]);
});

test("S07.14: a reopened gameweek's saved total is replaced, and the table shows the new one as final", async () => {
  const league = await scoresLeague();
  await holdMovedIn(league, null);
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);
  // The saved total differs from what the matches now work out to.
  await writeOverAnns(league);
  expect(await annsPoints(league)).toMatchObject({ points: WRITTEN_OVER, provisional: false });

  await rearrangeMovedIn(league);
  await lockMovedIn(league);
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect((await stored(league)).map(({ points }) => points)).toEqual([HULL_POINTS, EVERTON_POINTS]);
  expect(await annsPoints(league)).toMatchObject({ points: HULL_POINTS, provisional: false });
});

test("the last dated match's lock asks every league to store, a postponed one left out (#2040)", async () => {
  const league = await scoresLeague();
  await holdMovedIn(league, null);
  await fullTimeRecords(league);
  fakeClaude();
  await lockMatch(league);
  await everyJobRuns(league.t);

  expect((await stored(league)).map(({ points }) => points)).toEqual([HULL_POINTS, EVERTON_POINTS]);
});

test("a match moved out of a stored gameweek reopens it, and it is stored afresh from the matches left", async () => {
  const league = await scoresLeague();
  await holdMovedIn(league);
  await lockMovedIn(league);
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);
  await writeOverAnns(league);
  await league.t.run(async (ctx) => {
    const moved = (await ctx.db.query("fixtures").collect()).find((fixture) => fixture.code === MOVED_IN)!;
    await ctx.db.patch("fixtures", moved._id, { gameweek: GAMEWEEK + 1 });
  });

  expect(await annsPoints(league)).toMatchObject({ points: HULL_POINTS, provisional: false });
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await storedCodes(league)).toEqual([[HULL_EVERTON], [HULL_EVERTON]]);
});

test("rows of one gameweek that disagree on its matches count as none, and it is stored afresh", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);
  await writeOverAnns(league);
  await league.t.run(async (ctx) => {
    const bobs = (await ctx.db.query("finalScores").collect()).find((row) => row.teamId === league.bobsTeam)!;
    await ctx.db.patch("finalScores", bobs._id, { fixtureCodes: [MOVED_IN] });
  });

  expect(await annsPoints(league)).toMatchObject({ points: HULL_POINTS });
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await storedCodes(league)).toEqual([[HULL_EVERTON], [HULL_EVERTON]]);
});

test("rescore drops a gameweek's stored points and stores them again from the records", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);
  await writeOverAnns(league);

  expect(await league.t.mutation(internal.table.finalScores.rescore, { leagueId: league.leagueId, gameweek: GAMEWEEK })).toBe(true);
  expect((await stored(league)).map(({ points }) => points)).toEqual([HULL_POINTS, EVERTON_POINTS]);
  expect(await annsPoints(league)).toMatchObject({ points: HULL_POINTS, provisional: false });
});

test("a gameweek that can't be scored is stored for nobody, logged, and named on the table (#287)", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await holdTypoRule(league);
  const logged = silenceConsoleError();

  expect(await storeLeague(league)).toEqual([]);
  expect(await finalRows(league)).toEqual([]);
  expect(logged).toHaveBeenCalledWith(expect.stringContaining(`can't score gameweek ${GAMEWEEK}`));
  expect((await readTable(league))!.unscored).toEqual([{ gameweek: GAMEWEEK, reason: expect.stringContaining(`"${TYPO_STAT}"`) }]);
});

test("S15.15: a gameweek that can't be scored emails the admin which league, which gameweek and why", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await holdTypoRule(league);
  silenceConsoleError();

  await storeLeague(league);
  const [email, ...more] = await pendingJobs(league.t, internal.admin.leagueJobEmails.send);
  expect(more).toEqual([]);
  expect(email.args[0]).toMatchObject({
    job: "gameweekScoring",
    leagueName: (await leagueRow(league.t, league.leagueId))!.name,
    failure: expect.stringMatching(new RegExp(`^Gameweek ${GAMEWEEK}: .*"${TYPO_STAT}"`)),
  });
});

test("S09.5, S09.11: once a month's last gameweek is stored final, its Manager of the Month is stored and Mailed once (#2677)", async () => {
  const league = await scoresLeague();
  // Gameweek 6 the league's last, so its month is over once it is final.
  const count = await league.t.run((ctx) => seasonGameweekCount(ctx));
  await league.t.run((ctx) => ctx.db.patch("leagues", league.leagueId, { unusedGameweeks: seasonGameweeks(count).filter((gameweek) => gameweek > GAMEWEEK) }));
  await fullTimeRecords(league);
  await lockMatch(league);
  const awards = () => league.t.run((ctx) => ctx.db.query("awards").collect());
  const awardLetters = async () =>
    (await league.t.run((ctx) => ctx.db.query("letters").collect())).filter((letter) => letter.subject.includes("Manager of the Month"));

  await storeLeague(league);
  // Everton's 32 beat Hull's 24: head-to-head, Bob's award is a win's table points (S09.11).
  expect(await awards()).toEqual([expect.objectContaining({ teamId: league.bobsTeam, points: MATCHUP_POINTS.win })]);
  const told = await awardLetters();
  expect(told.length).toBeGreaterThan(0);
  expect(told.every((letter) => letter.body.includes(`table points`) && letter.body.includes(`with ${MATCHUP_POINTS.win}.`))).toBe(true);

  // Stored again, it is awarded and Mailed no more.
  await league.t.mutation(internal.table.finalScores.rescore, { leagueId: league.leagueId, gameweek: GAMEWEEK });
  expect(await awards()).toHaveLength(1);
  expect(await awardLetters()).toHaveLength(told.length);
});
