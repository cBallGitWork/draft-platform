import { expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { LEAGUE_AVERAGE } from "../../../convex/table/roundRobin";
import { EVERTON_POINTS, GAMEWEEK, HULL_POINTS, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, holdMovedIn, lockMatch, lockMovedIn, storeLeague, writeOverAnns } from "../../support/convex/gameweekScoresMatch.harness";
import { draftStarted, LIVE_DRAFT_ROUNDS } from "../../support/convex/draft.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, addManagers, ANN, BOB, CAT, COMMISSIONER, TEAM_1, TEAM_2 } from "../../support/convex/leagues.harness";

// Each manager's result by Mail once his gameweek is final (S16.5): in the league's own format, once,
// whatever changes the score after. Ann's Team 1 (24) meets Bob's Team 2 (32) in gameweek 6.

/** The result letters `email` has, with where each links. */
const resultsTo = ({ t }: ScoresLeague, email: string) =>
  t.run(async (ctx) =>
    (await ctx.db.query("letters").withIndex("by_to_and_at", (q) => q.eq("to", email)).collect())
      .filter(({ kind }) => kind === "result")
      .map(({ subject, body, link }) => ({ subject, body, link })),
  );

/** The scores league with gameweek 6 final, not yet stored. */
async function finalLeague(options: Parameters<typeof scoresLeague>[0] = {}) {
  const league = await scoresLeague(options);
  await fullTimeRecords(league);
  await lockMatch(league);
  return league;
}

test("S16.5: once the gameweek is final each manager gets his result, linking to his matchup", async () => {
  const league = await finalLeague();
  expect(await resultsTo(league, ANN)).toEqual([]);
  await storeLeague(league);

  const body = `Gameweek ${GAMEWEEK} is final.`;
  expect(await resultsTo(league, ANN)).toEqual([
    { subject: `You lost ${EVERTON_POINTS}–${HULL_POINTS} to ${TEAM_2}`, body, link: { to: "matchup", teamId: league.annsTeam, gameweek: GAMEWEEK } },
  ]);
  expect(await resultsTo(league, BOB)).toEqual([
    { subject: `You beat ${TEAM_1} ${EVERTON_POINTS}–${HULL_POINTS}`, body, link: { to: "matchup", teamId: league.bobsTeam, gameweek: GAMEWEEK } },
  ]);
});

test("S16.5: the team left over hears how it did against the league's average", async () => { // one-home-ok: pins the exact words a manager reads
  const league = await finalLeague({ catToo: true });
  await storeLeague(league);
  const [{ subject }] = await resultsTo(league, CAT);
  expect(subject).toMatch(/^You lost [\d.]+–0 to the league's average$/);
});

test("S16.5: two games in a gameweek are one letter, a line for each", async () => {
  const league = await finalLeague();
  await league.t.run(async (ctx) => {
    const played = (await ctx.db.query("playedFixtures").collect()).find(({ gameweek }) => gameweek === GAMEWEEK)!;
    await ctx.db.patch("playedFixtures", played._id, { fixtures: [...played.fixtures, { team: league.bobsTeam, opponent: LEAGUE_AVERAGE }] });
  });
  await storeLeague(league);

  const average = (HULL_POINTS + EVERTON_POINTS) / 2;
  const letters = await resultsTo(league, BOB);
  expect(letters).toHaveLength(1);
  expect(letters[0]).toMatchObject({
    subject: `You won 2 in gameweek ${GAMEWEEK}`,
    body: `You beat ${TEAM_1} ${EVERTON_POINTS}–${HULL_POINTS}.\nYou beat the league's average ${EVERTON_POINTS}–${average}.`, // one-home-ok: pins the exact words a manager reads
  });
});

test("S16.5: a total points league's managers hear their points and who had the best score", async () => {
  const league = await finalLeague();
  await changeEveryRules(league.t, league.leagueId, (rules) => ({ ...rules, format: "totalPoints" }));
  await storeLeague(league);

  expect(await resultsTo(league, ANN)).toEqual([
    { subject: `You scored ${HULL_POINTS} in gameweek ${GAMEWEEK}`, body: `${TEAM_2} had the best score, ${EVERTON_POINTS}.`, link: { to: "table" } }, // one-home-ok: pins the exact words a manager reads
  ]);
  expect(await resultsTo(league, BOB)).toEqual([
    { subject: `You scored ${EVERTON_POINTS} in gameweek ${GAMEWEEK}`, body: "Nobody in the league did better.", link: { to: "table" } }, // one-home-ok: pins the exact words a manager reads
  ]);
});

test("S16.5: storing it twice sends one letter, and a score stored again after a change sends none", async () => {
  const league = await finalLeague();
  await storeLeague(league);
  const first = await resultsTo(league, ANN);
  expect(first).toHaveLength(1);

  await storeLeague(league);
  await writeOverAnns(league);
  await league.t.mutation(internal.table.finalScores.rescore, { leagueId: league.leagueId, gameweek: GAMEWEEK });
  // A match moved in reopens it, and it is stored final again once that one locks.
  await holdMovedIn(league);
  await lockMovedIn(league);
  expect(await storeLeague(league)).toEqual([GAMEWEEK]);
  expect(await resultsTo(league, ANN)).toEqual(first);
});

test("S16.5: a gameweek stored before its scores were dropped sends none when it is final again", async () => {
  const league = await finalLeague();
  await storeLeague(league);
  // As a gameweek stored before results went by Mail.
  await league.t.run(async (ctx) => {
    for (const row of await ctx.db.query("letters").collect()) if (row.kind === "result") await ctx.db.delete("letters", row._id);
  });
  await league.t.mutation(internal.table.finalScores.rescore, { leagueId: league.leagueId, gameweek: GAMEWEEK });
  await storeLeague(league);
  expect(await resultsTo(league, ANN)).toEqual([]);
});

test("S16.5: a team with no manager gets none, and nor does one added once the gameweek is stored", async () => {
  const league = await finalLeague();
  await (await actingAs(league.t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId: league.leagueId, teamId: league.bobsTeam });
  await storeLeague(league);
  await addManagers(league.t, league.leagueId, [CAT]);
  await storeLeague(league);

  expect(await resultsTo(league, ANN)).toHaveLength(1);
  for (const email of [BOB, CAT]) expect(await resultsTo(league, email)).toEqual([]);
});

test("S04.53: a gameweek final while the league is still drafting sends no results, and stores none", async () => {
  const league = await finalLeague();
  await draftStarted(league.t, league.leagueId, [league.annsTeam, league.bobsTeam], LIVE_DRAFT_ROUNDS);

  expect(await storeLeague(league)).toEqual([]);
  for (const email of [ANN, BOB]) expect(await resultsTo(league, email)).toEqual([]);
});
