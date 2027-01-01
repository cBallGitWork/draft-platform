import { expect, test, vi } from "vitest";
import { inTenths } from "../../../convex/scoring/values";
import { refusals } from "../../../convex/shared/leagueAccess";
import { unheldPlayerWords } from "../../../convex/football/clubs/players";
import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import {
  ANNS_TEAM,
  annsScoredGame,
  BOBS_TEAM,
  EVERTON_POINTS,
  EVERTON_STARTERS,
  GAMEWEEK,
  HULL_AFTER_SUB,
  HULL_POINTS,
  HULL_KEEPER,
  HULL_SCORER,
  HULL_STARTERS,
  LEAGUE_KICKOFF,
  lineupOf,
  matchupAs,
  nameOf,
  PHILLIPS,
  readTable,
  scoresLeague,
  sideTotal,
  losePlayer,
  slotOf,
  BOBS_FIRST_POINTS,
  EVERTON_BENCH_CENTRE_BACK,
  GREALISH,
  HULL_BENCH_STRIKER,
} from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, liveRecords, lockMatch, scoreRead, storeLeague, WRITTEN_OVER, writeOverAnns } from "../../support/convex/gameweekScoresMatch.harness";
import { holdTypoRule, TYPO_STAT } from "../../support/convex/gameweekScoresFixes.harness";
import { ADMIN, adminCreatesLeague, ANN, BOB, CAT } from "../../support/convex/leagues.harness";
import { HULL, HULL_EVERTON, mergedHullEverton } from "../../support/convex/matchStats.harness";
import { expectRefused, silenceConsoleError } from "../../support/convex/test.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// The matchup (#34; spec/10, The matchup, as a live match): Hull v Everton replayed through one
// head-to-head, Ann fielding Hull and Bob Everton. Each player's status follows his match, points
// move as the records land, the auto-sub comes once the match is over, and the result is final
// once it locks: the table's own numbers (gameweekScores.test.ts pins them).

const RECORDS = mergedHullEverton();
/** An hour into the match, as the clock reads then. */
const LIVE_MINUTE = 60;
/** A club Hull meet again in a double gameweek: FPL's code for Arsenal. */
const ARSENAL = 3;

test("a replayed gameweek plays out on the matchup: yet to play, live with the minute, the auto-sub at full time, final once locked", async () => {
  const league = await scoresLeague();

  // Past the deadline, before kickoff: both lineups show, every man yet to play, nobody on points.
  const before = await annsScoredGame(league, GAMEWEEK);
  expect(lineupOf(before.team).starters.map((slot) => slot.playerCode)).toEqual(HULL_STARTERS.map((starter) => starter.playerCode));
  expect(lineupOf(before.opponent).starters.map((slot) => slot.playerCode)).toEqual(EVERTON_STARTERS.map((starter) => starter.playerCode));
  expect(slotOf(before.team, HULL_SCORER)).toMatchObject({ status: { kind: "yetToPlay", fixtureCode: HULL_EVERTON, kickoff: LEAGUE_KICKOFF }, points: null, counts: true });
  expect(before.team).toMatchObject({ points: 0, provisional: true });

  // An hour in, Hull's goal not yet scored: every man on with the clock's minute, the bench greyed,
  // and no auto-sub while the match is on.
  const beforeTheGoal = RECORDS.map((record) => (record.playerCode === HULL_SCORER ? { ...record, stats: { ...record.stats, goals_scored: 0 } } : record));
  await liveRecords(league, beforeTheGoal);
  await scoreRead(league, "live", LIVE_MINUTE);
  const live = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(live.team, HULL_SCORER).status).toEqual({ kind: "playing", fixtureCode: HULL_EVERTON, state: "live", minute: LIVE_MINUTE });
  expect(live.team).toMatchObject({ points: sideTotal(beforeTheGoal, HULL_STARTERS), provisional: true });
  expect(lineupOf(live.team).bench.every((slot) => !slot.counts)).toBe(true);
  expect(slotOf(live.team, PHILLIPS)).toMatchObject({ counts: true, autoSub: null });

  // Full time: finished, Hull's keeper on for Phillips, who didn't play, and the goal counted.
  await fullTimeRecords(league);
  await scoreRead(league, "fullTime", 90);
  const fullTime = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(fullTime.team, HULL_SCORER).status).toEqual({ kind: "finished", fixtureCode: HULL_EVERTON });
  expect(slotOf(fullTime.team, PHILLIPS)).toMatchObject({ counts: false, autoSub: { kind: "off", playerCode: HULL_KEEPER, playerName: await nameOf(league, HULL_KEEPER) } });
  expect(slotOf(fullTime.team, HULL_KEEPER)).toMatchObject({ counts: true, area: "goalkeeper", autoSub: { kind: "on", playerCode: PHILLIPS, playerName: await nameOf(league, PHILLIPS) } });
  expect(fullTime.team).toMatchObject({ points: HULL_POINTS, provisional: true });

  // Locked: the result is final, Everton's side the winner.
  await lockMatch(league);
  const final = await annsScoredGame(league, GAMEWEEK);
  expect(sideTotal(RECORDS, HULL_AFTER_SUB)).toBe(HULL_POINTS);
  expect(final.team).toMatchObject({ kind: "team", teamId: league.annsTeam, teamName: ANNS_TEAM, points: HULL_POINTS, provisional: false });
  expect(final.opponent).toMatchObject({ kind: "team", teamId: league.bobsTeam, teamName: BOBS_TEAM, points: EVERTON_POINTS, provisional: false });
});

test("a final gameweek's stored scores are its totals, as the table reads them, while its slots are still shown", async () => {
  const league = await scoresLeague({ catToo: true });
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);
  // Written over, so only a read of the stored rows can give it.
  await writeOverAnns(league);

  const game = await annsScoredGame(league, GAMEWEEK);
  const table = await readTable(league);
  const fixtures = table!.gameweeks.find((each) => each.gameweek === GAMEWEEK)!.fixtures;
  expect(game.team).toMatchObject({ points: WRITTEN_OVER, provisional: false });
  expect(fixtures.find((each) => each.teamId === league.annsTeam)!.points).toEqual({ team: game.team.points, opponent: game.opponent.points, provisional: game.team.provisional || game.opponent.provisional });
  expect(lineupOf(game.team).starters).toHaveLength(HULL_STARTERS.length);
  // The league's average counts the stored total too.
  const cats = await matchupAs(league, CAT, { gameweek: GAMEWEEK });
  expect(cats).toMatchObject({ game: { opponent: { kind: "leagueAverage", points: inTenths((WRITTEN_OVER + EVERTON_POINTS) / 3) } } });
});

test("a final gameweek whose matches have changed since it was stored is worked out again, as the table does", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeLeague(league);
  await league.t.run(async (ctx) => {
    for (const row of await ctx.db.query("finalScores").collect()) await ctx.db.patch("finalScores", row._id, { points: WRITTEN_OVER });
    await ctx.db.insert("fixtures", { code: HULL_EVERTON + 1, gameweek: GAMEWEEK, homeClubCode: ARSENAL, awayClubCode: ARSENAL + 1, kickoff: LEAGUE_KICKOFF });
  });
  const game = await annsScoredGame(league, GAMEWEEK);
  expect([game.team.points, game.opponent.points]).toEqual([HULL_POINTS, EVERTON_POINTS]);
});

test("in a double gameweek a man is yet to play while his second match is to come, and no auto-sub comes before it", async () => {
  const league = await scoresLeague();
  const secondKickoff = LEAGUE_KICKOFF + 3 * DAY_MS;
  await league.t.run((ctx) =>
    ctx.db.insert("fixtures", { code: HULL_EVERTON + 1, gameweek: GAMEWEEK, homeClubCode: HULL, awayClubCode: ARSENAL, kickoff: secondKickoff }),
  );
  await fullTimeRecords(league);
  await scoreRead(league, "fullTime", 90);
  const game = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(game.team, HULL_SCORER).status).toEqual({ kind: "yetToPlay", fixtureCode: HULL_EVERTON + 1, kickoff: secondKickoff });
  expect(slotOf(game.team, PHILLIPS)).toMatchObject({ counts: true, autoSub: null });
  // Everton play once, and are done.
  expect(slotOf(game.opponent, EVERTON_STARTERS[0].playerCode).status).toEqual({ kind: "finished", fixtureCode: HULL_EVERTON });
});

test("in a double gameweek, once both his matches are over, his status opens the later one", async () => {
  const league = await scoresLeague();
  const secondKickoff = LEAGUE_KICKOFF + 3 * DAY_MS;
  await league.t.run((ctx) =>
    ctx.db.insert("fixtures", { code: HULL_EVERTON + 1, gameweek: GAMEWEEK, homeClubCode: HULL, awayClubCode: ARSENAL, kickoff: secondKickoff }),
  );
  await fullTimeRecords(league);
  await scoreRead(league, "fullTime", 90);
  await scoreRead(league, "fullTime", 90, HULL_EVERTON + 1);
  const game = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(game.team, HULL_SCORER).status).toEqual({ kind: "finished", fixtureCode: HULL_EVERTON + 1 });
});

test("each side's total is the same as the table's for the gameweek", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  const table = await readTable(league);
  const game = await annsScoredGame(league, GAMEWEEK);
  expect(table!.gameweeks.find((each) => each.gameweek === GAMEWEEK)!.fixtures[0].points).toEqual({ team: game.team.points, opponent: game.opponent.points, provisional: game.team.provisional || game.opponent.provisional });
});

test("with no team or gameweek named, it opens on the caller's own team in the latest gameweek begun", async () => {
  const league = await scoresLeague();
  vi.setSystemTime(LEAGUE_KICKOFF + HOUR_MS);
  const read = await matchupAs(league, BOB);
  expect(read).toMatchObject({ kind: "headToHead", teamId: league.bobsTeam, gameweek: GAMEWEEK, game: { kind: "scored" } });
  // Bob's own team is on the left.
  expect(read?.kind === "headToHead" && read.game.kind === "scored" && read.game.team).toMatchObject({ teamName: BOBS_TEAM });
});

test("before a gameweek's deadline neither lineup shows, only who meets whom", async () => {
  const league = await scoresLeague();
  const read = await matchupAs(league, ANN, { gameweek: GAMEWEEK + 1 });
  expect(read).toMatchObject({ kind: "headToHead", gameweek: GAMEWEEK + 1, game: { kind: "notBegun", opponent: { kind: "team", teamName: BOBS_TEAM } } });
});

test("S12.27: before a gameweek's deadline the matchup still carries both teams' colours, for its header", async () => {
  const league = await scoresLeague();
  await league.t.run(async (ctx) => {
    await ctx.db.patch(league.annsTeam, { colours: ["red", "white"] });
    await ctx.db.patch(league.bobsTeam, { colours: ["claret", "skyBlue"] });
  });
  const read = await matchupAs(league, ANN, { gameweek: GAMEWEEK + 1 });
  expect(read).toMatchObject({ colours: ["red", "white"], game: { kind: "notBegun", opponent: { teamName: BOBS_TEAM, colours: ["claret", "skyBlue"] } } });
});

test("S12.68: before a gameweek's deadline the opponent carries his team's id, which his name opens", async () => {
  const league = await scoresLeague();
  const read = await matchupAs(league, ANN, { gameweek: GAMEWEEK + 1 });
  expect(read).toMatchObject({ kind: "headToHead", game: { kind: "notBegun", opponent: { kind: "team", teamId: league.bobsTeam, teamName: BOBS_TEAM } } });
});

test("anyone in the league sees another team's matchup once the gameweek has begun", async () => {
  const league = await scoresLeague({ catToo: true });
  const read = await matchupAs(league, CAT, { teamId: league.annsTeam, gameweek: GAMEWEEK });
  expect(read?.kind === "headToHead" && read.game.kind === "scored" && lineupOf(read.game.opponent).starters).toHaveLength(EVERTON_STARTERS.length);
});

test("a side on the lineup it got after the draft shows it and scores from it (#637, #836, #1040)", async () => {
  const league = await scoresLeague({ bobSaves: false });
  await fullTimeRecords(league);
  await lockMatch(league);
  const bob = (await annsScoredGame(league, GAMEWEEK)).opponent;
  expect(bob).toMatchObject({ kind: "team", teamId: league.bobsTeam, teamName: BOBS_TEAM, points: BOBS_FIRST_POINTS, provisional: false });
  // The 4-3-3 his squad fills where the 4-4-2 leaves a slot empty, its bench centre back still there.
  expect(lineupOf(bob).starters).toHaveLength(EVERTON_STARTERS.length);
  expect(lineupOf(bob).starters.map(({ playerCode }) => playerCode)).toContain(GREALISH);
  expect(lineupOf(bob).bench.find(({ playerCode }) => playerCode === EVERTON_BENCH_CENTRE_BACK)).toMatchObject({ counts: false });
});

test("S10.17: a bench man not on carries the position he is listed at, for his chip, never his area's centre slot (#5056)", async () => {
  const league = await scoresLeague();
  const { team, opponent } = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(opponent, EVERTON_BENCH_CENTRE_BACK)).toMatchObject({ place: null, position: "CB" });
  expect(slotOf(team, HULL_BENCH_STRIKER)).toMatchObject({ place: null, position: "ST" });
});

test("the team left over meets the league's average, every team counted once in it", async () => {
  const league = await scoresLeague({ catToo: true });
  await fullTimeRecords(league);
  await lockMatch(league);
  const read = await matchupAs(league, CAT, { gameweek: GAMEWEEK });
  expect(read).toMatchObject({
    game: { kind: "scored", team: { teamName: teamNumbered(3), lineup: { starters: [], bench: [] }, points: 0 }, opponent: { kind: "leagueAverage", points: inTenths((HULL_POINTS + EVERTON_POINTS) / 3), provisional: false } },
  });
});

test("someone who runs the league but no team, naming none, is told so; a team gone altogether is refused", async () => {
  const league = await scoresLeague();
  expect(await matchupAs(league, ADMIN)).toEqual({ kind: "noTeam" });
  const otherLeague = await adminCreatesLeague(league.t, undefined, "Another league");
  const gone = await league.t.run((ctx) => ctx.db.insert("teams", { leagueId: otherLeague, number: 1, name: "Gone", managerEmail: "x@example.com" }));
  await league.t.run((ctx) => ctx.db.delete("teams", gone));
  await expectRefused(matchupAs(league, ANN, { teamId: gone }), refusals.noTeam);
});

test("S16.1: a matchup address naming a team from another league, reached by Back or a reload, opens the caller's own in the gameweek asked (#4589)", async () => {
  const league = await scoresLeague();
  const otherLeague = await adminCreatesLeague(league.t, undefined, "Another league");
  const otherTeam = await league.t.run((ctx) => ctx.db.insert("teams", { leagueId: otherLeague, number: 1, name: "Elsewhere", managerEmail: "x@example.com" }));
  const own = await matchupAs(league, ANN, { gameweek: GAMEWEEK });
  expect(own).toMatchObject({ teamName: ANNS_TEAM, gameweek: GAMEWEEK });
  expect(await matchupAs(league, ANN, { teamId: otherTeam, gameweek: GAMEWEEK })).toEqual(own);
  expect(await matchupAs(league, ADMIN, { teamId: otherTeam })).toEqual({ kind: "noTeam" });
});

test("a gameweek that can't be scored says why, and logs it", async () => {
  const league = await scoresLeague();
  await holdTypoRule(league);
  const logged = silenceConsoleError();
  expect(await matchupAs(league, ANN, { gameweek: GAMEWEEK })).toMatchObject({ game: { kind: "unscored", reason: expect.stringContaining(`"${TYPO_STAT}"`) } });
  expect(logged).toHaveBeenCalledWith(expect.stringContaining(`can't score ${ANNS_TEAM}'s matchup in gameweek ${GAMEWEEK}`));
});

test("a lineup player the football sync no longer holds is scored as if he didn't play, his name the error saying so (#810)", async () => {
  const league = await scoresLeague();
  await losePlayer(league, HULL_SCORER);
  // Before kickoff: he has no match, so he is subbed at once, as a man with none in a blank gameweek is.
  const game = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(game.team, HULL_SCORER)).toMatchObject({ name: unheldPlayerWords(HULL_SCORER), points: 0, counts: false, autoSub: { kind: "off" } });
});

test("a stored fixture naming a team gone from the league throws, naming it", async () => {
  const league = await scoresLeague();
  await league.t.run((ctx) => ctx.db.delete("teams", league.bobsTeam));
  await expect(matchupAs(league, ANN, { gameweek: GAMEWEEK })).rejects.toThrow(`name team ${league.bobsTeam}, which isn't in the league`);
});

test("a total-points league has no head-to-heads", async () => {
  const league = await scoresLeague();
  await league.t.run(async (ctx) => {
    for (const row of await ctx.db.query("leagueRules").withIndex("by_leagueId_and_fromGameweek", (q) => q.eq("leagueId", league.leagueId)).collect()) {
      await ctx.db.patch("leagueRules", row._id, { rules: { ...row.rules!, format: "totalPoints" } });
    }
  });
  expect(await matchupAs(league, ANN)).toEqual({ kind: "totalPoints" });
});
