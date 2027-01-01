import { expect, test, vi } from "vitest";
import { fullTimeRecords, lockMatch } from "../../support/convex/gameweekScoresMatch.harness";
import { LEAGUE_KICKOFF, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { actingAs, COMMISSIONER } from "../../support/convex/leagues.harness";
import { leagueHomeOf } from "../../support/convex/screenReads.harness";

// League home's table outlines each of a team's form squares while its gameweek may still move, as the
// Table page does (S12.28; #4179): `ofLeague` sends `formLive` for each row. Ann plays Bob in the
// scores league's gameweek 6, its one match Hull v Everton.

/** Each row's form and `formLive`, as the commissioner reads league home. */
const formOf = async ({ t, leagueId }: ScoresLeague) =>
  (await leagueHomeOf(await actingAs(t, COMMISSIONER), leagueId, Date.now())).table.map(({ form, formLive }) => ({ played: form.length, formLive }));

test("S12.28 a team's last result is live on league home while its gameweek may still move, and not once it is final", async () => {
  const league = await scoresLeague();
  vi.setSystemTime(LEAGUE_KICKOFF);
  await fullTimeRecords(league);
  expect(await formOf(league)).toEqual([{ played: 1, formLive: [true] }, { played: 1, formLive: [true] }]);

  await lockMatch(league);
  expect(await formOf(league)).toEqual([{ played: 1, formLive: [false] }, { played: 1, formLive: [false] }]);
});

test("S10.30 the table is live while it counts a gameweek still being played, and not once it is final", async () => {
  const league = await scoresLeague();
  const live = async () => (await leagueHomeOf(await actingAs(league.t, COMMISSIONER), league.leagueId, Date.now())).tableLive;
  vi.setSystemTime(LEAGUE_KICKOFF);
  await fullTimeRecords(league);
  expect(await live()).toBe(true);

  await lockMatch(league);
  expect(await live()).toBe(false);
});
