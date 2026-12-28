import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { GAMEWEEK, homeAt, HULL_POINTS, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { holdMovedIn, WRITTEN_OVER, writeOverAnns } from "../../support/convex/gameweekScoresMatch.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, BOB, COMMISSIONER } from "../../support/convex/leagues.harness";
import { AFTER, recappedLeague, recapOf } from "../../support/convex/recaps.harness";
import { documentsReadBy } from "../../support/convex/test.harness";

// The weekly recap once a score has changed since it was written: written once, never again, with
// a line under it naming that team's matchup (Craig, 6 Nov 2026), and none to name in a league that
// plays total points (#4167).

test("a score changed after it is written leaves the recap as written, with a line naming that team's matchup", async () => {
  const { league } = await recappedLeague();
  const before = await recapOf(league);
  await writeOverAnns(league);

  expect(WRITTEN_OVER).not.toBe(HULL_POINTS);
  expect(before?.hasMatchups).toBe(true);
  expect(await recapOf(league)).toEqual({ ...before, changedTeamId: league.annsTeam });
  expect((await homeAt(league, AFTER))!.recap).toEqual({ ...before, changedTeamId: league.annsTeam });
});

test("S03.1: in a total points league the line has no matchup to link to, on League home and on its page (#4167)", async () => {
  const { league } = await recappedLeague();
  await changeEveryRules(league.t, league.leagueId, (rules) => ({ ...rules, format: "totalPoints" }));
  await writeOverAnns(league);

  const shown = { changedTeamId: league.annsTeam, hasMatchups: false };
  expect(await recapOf(league)).toMatchObject(shown);
  expect((await homeAt(league, AFTER))!.recap).toMatchObject(shown);
});

/** The recap as Bob opens it, and how many documents that reads. */
const recapReads = async ({ t, leagueId }: ScoresLeague) =>
  documentsReadBy(await actingAs(t, BOB), (ctx) => ctx.runQuery(api.home.recaps.ofGameweek, { leagueId, gameweek: GAMEWEEK }));

test("a commissioner's override of a team's total since puts the line under it, and taking it away takes the line away (S14.3)", async () => {
  const { league } = await recappedLeague();
  const before = await recapOf(league);
  const { leagueId, annsTeam: teamId } = league;
  const commissioner = await actingAs(league.t, COMMISSIONER);
  await commissioner.mutation(api.table.teamOverrides.overrideTeam, { leagueId, gameweek: GAMEWEEK, teamId, points: HULL_POINTS + 1, reason: "Scored wrong" });
  expect(await recapOf(league)).toEqual({ ...before, changedTeamId: teamId });

  await commissioner.mutation(api.table.teamOverrides.removeTeamOverride, { leagueId, gameweek: GAMEWEEK, teamId });
  expect(await recapOf(league)).toEqual(before);
});

test("opening it reads the saved totals, never the gameweek's match records; a gameweek reopened since is scored from them", async () => {
  const { league } = await recappedLeague();
  await writeOverAnns(league);
  const records = await league.t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).length);
  const saved = await recapReads(league);
  expect(saved.output?.changedTeamId).toBe(league.annsTeam);
  expect(saved.documents).toBeLessThan(records);

  // A match moved in sets the saved totals aside, the one written over among them.
  await holdMovedIn(league);
  const reopened = await recapReads(league);
  expect(reopened.output?.changedTeamId).toBeNull();
  expect(reopened.documents).toBeGreaterThan(records);
});
