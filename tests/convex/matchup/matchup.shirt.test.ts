import { expect, test } from "vitest";
import { annsScoredGame, GAMEWEEK, HULL_SCORER, keepDeadline, matchupAs, scoresLeague, slotOf } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, lockMatch } from "../../support/convex/gameweekScoresMatch.harness";
import { HULL } from "../../support/convex/matchStats.harness";
import { actingAs, ANN } from "../../support/convex/leagues.harness";
import { api } from "../../../convex/_generated/api";
import { WEEK_MS } from "../../../convex/shared/time";
import { keepAway } from "../../../convex/lineup/awayGameweeks";

// Each man's shirt on the matchup's pitch (#1026): his club's colours and the number on it, his
// manager's while the team still holds him (#13), each side's "Auto team" tag (#1207) and its
// manager's display name (S25.12).

/** Ann gives her scorer squad number 10, or `number`. */
const numbersScorer = ({ t, leagueId }: Awaited<ReturnType<typeof scoresLeague>>, number: number | undefined = 10) =>
  t.run(async (ctx) => {
    const row = await ctx.db
      .query("squadPlayers")
      .withIndex("by_leagueId_and_playerId", (q) => q.eq("leagueId", leagueId).eq("playerId", HULL_SCORER))
      .unique();
    await ctx.db.patch("squadPlayers", row!._id, { number });
  });

test("a man wears his club and his manager's number, and a team with a manager isn't on the auto team", async () => {
  const league = await scoresLeague();
  await numbersScorer(league);
  await fullTimeRecords(league);

  const game = await annsScoredGame(league, GAMEWEEK);

  expect(slotOf(game.team, HULL_SCORER)).toMatchObject({ clubId: HULL, number: 10 });
  expect(game.team).toMatchObject({ autoTeam: false });
  expect(game.opponent).toMatchObject({ autoTeam: false });
});

test("S05.68: a man his manager hasn't numbered wears his club's number, and none where it has given him none", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  const numberNow = async () => slotOf((await annsScoredGame(league, GAMEWEEK)).team, HULL_SCORER)?.number;
  expect(await numberNow()).toBeNull();

  await league.t.run(async (ctx) => {
    const player = await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", HULL_SCORER)).unique();
    await ctx.db.patch("players", player!._id, { clubNumber: 9 });
  });
  expect(await numberNow()).toBe(9);
});

/** The number Ann's scorer wears in gameweek 6's matchup. */
const numberWorn = async (league: Awaited<ReturnType<typeof scoresLeague>>) => slotOf((await annsScoredGame(league, GAMEWEEK)).team, HULL_SCORER)?.number;

/** The league's next gameweek begins, so gameweek 6 is one already played. */
const nextBegins = ({ t, leagueId }: Awaited<ReturnType<typeof scoresLeague>>) =>
  t.run(async (ctx) => {
    const played = await ctx.db.query("passedDeadlines").withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId).eq("gameweek", GAMEWEEK)).unique();
    const deadline = played!.deadline + WEEK_MS;
    await ctx.db.insert("passedDeadlines", { leagueId, gameweek: GAMEWEEK + 1, deadline, recordedAt: deadline });
  });

test("S10.27: a man keeps the number he wore that week, whatever he is given since", async () => {
  const league = await scoresLeague();
  await numbersScorer(league);
  await keepDeadline(league);
  await fullTimeRecords(league);
  await nextBegins(league);

  await numbersScorer(league, 77);
  expect(await numberWorn(league)).toBe(10);

  await numbersScorer(league, undefined);
  expect(await numberWorn(league)).toBe(10);
});

test("S10.27: a man with no number that week shows none, though he has one now", async () => {
  const league = await scoresLeague();
  await keepDeadline(league);
  await fullTimeRecords(league);

  await numbersScorer(league);

  expect(await numberWorn(league)).toBeNull();
});

test("S10.27: a gameweek already played whose numbers weren't kept shows none, never today's", async () => {
  const league = await scoresLeague();
  await numbersScorer(league);
  await fullTimeRecords(league);
  expect(await numberWorn(league)).toBe(10);

  await nextBegins(league);

  expect(await numberWorn(league)).toBeNull();
});

test("S10.27: the last gameweek played, once final, shows none it didn't keep", async () => {
  const league = await scoresLeague();
  await numbersScorer(league);
  await fullTimeRecords(league);

  await lockMatch(league);

  expect((await annsScoredGame(league, GAMEWEEK)).team).toMatchObject({ provisional: false });
  expect(await numberWorn(league)).toBeNull();
});

test("S09.18: a side shows on the auto team in a gameweek Away mode set its lineup, as kept at the deadline", async () => {
  const league = await scoresLeague();
  await league.t.run((ctx) => keepAway(ctx, league.leagueId, league.bobsTeam, GAMEWEEK, true));
  await fullTimeRecords(league);

  expect((await annsScoredGame(league, GAMEWEEK)).opponent).toMatchObject({ autoTeam: true });
});

test("S09.18: a gameweek Away mode didn't set shows no auto team, though it is switched on now or was never kept", async () => {
  const league = await scoresLeague();
  await league.t.run((ctx) => ctx.db.patch("teams", league.bobsTeam, { managerEmail: undefined }));
  await league.t.run((ctx) => ctx.db.patch("teams", league.annsTeam, { autoTeam: { by: ANN } }));
  await fullTimeRecords(league);

  const game = await annsScoredGame(league, GAMEWEEK);
  expect(game.team).toMatchObject({ autoTeam: false });
  expect(game.opponent).toMatchObject({ autoTeam: false });
});

// Before the deadline the matchup sends no side at all (matchup.deadline.test.ts), so a team
// switched on now has no lineup to mark until the deadline keeps its gameweek.
test("S09.18: before the deadline a team switched on now has no side on the matchup to mark, so only the kept gameweek marks it", async () => {
  const league = await scoresLeague();
  await league.t.run((ctx) => ctx.db.patch("teams", league.annsTeam, { autoTeam: { by: ANN } }));

  const read = await matchupAs(league, ANN, { teamId: league.annsTeam, gameweek: GAMEWEEK + 1 });
  expect(read?.kind === "headToHead" && read.game.kind).toBe("notBegun");
  expect(read?.kind === "headToHead" && "team" in read.game).toBe(false);
});

test("S25.12: each side carries its manager's display name as he last set it, and none for a team with no manager", async () => {
  const league = await scoresLeague();
  await (await actingAs(league.t, ANN)).mutation(api.signIn.displayName.change, { name: "Gaffer" });
  await league.t.run((ctx) => ctx.db.patch("teams", league.bobsTeam, { managerEmail: undefined }));
  await fullTimeRecords(league);

  const game = await annsScoredGame(league, GAMEWEEK);
  expect([game.team, game.opponent]).toMatchObject([{ managerName: "Gaffer" }, { managerName: null }]);
});
