import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { annsScoredGame, GAMEWEEK, GREALISH, holdHullAndEverton, HULL_SCORER, LEAGUE_KICKOFF, scoresLeague, slotOf } from "../../support/convex/gameweekScores.harness";
import { liveRecords } from "../../support/convex/gameweekScoresMatch.harness";
import { matchAs } from "../../support/convex/matchPage.harness";
import { inTenths } from "../../../convex/scoring/values";
import { ANN } from "../../support/convex/leagues.harness";
import { HULL_EVERTON, mergedHullEverton } from "../../support/convex/matchStats.harness";

// "Live points delayed" on the scoreboard (spec/10 `S10.12`): Hull v Everton's live points held as
// last read, as Ann's matchup (her lineup's men play in it) and the match page read them.

test("the matchup and the match page say a match's live points are delayed until its next full read (S10.12)", async () => {
  const league = await scoresLeague();
  await holdHullAndEverton(league);
  await liveRecords(league, mergedHullEverton());
  expect((await annsScoredGame(league, GAMEWEEK)).pointsDelayed).toBe(false);
  expect((await matchAs(league, ANN))!.pointsDelayed).toBe(false);

  await league.t.mutation(internal.stats.liveStats.delayLivePoints, { fixtureCodes: [HULL_EVERTON], readAt: LEAGUE_KICKOFF });
  expect((await annsScoredGame(league, GAMEWEEK)).pointsDelayed).toBe(true);
  expect((await matchAs(league, ANN))!.pointsDelayed).toBe(true);

  await liveRecords(league, mergedHullEverton());
  expect((await annsScoredGame(league, GAMEWEEK)).pointsDelayed).toBe(false);
  expect((await matchAs(league, ANN))!.pointsDelayed).toBe(false);
});

/** The match's records with nothing sent of Hull's scorer, as a read names a man before his stats. */
const scorerUnsent = () => mergedHullEverton().map((record) => (record.playerCode === HULL_SCORER ? { ...record, arrived: false, stats: {} } : record));

test("a man whose record hasn't arrived shows no points, never 0, and his team the points of those whose have (S20.39, S07.10)", async () => {
  const league = await scoresLeague();
  await liveRecords(league, mergedHullEverton());
  const whole = (await annsScoredGame(league, GAMEWEEK)).team;
  const hisPoints = slotOf(whole, HULL_SCORER).points!;
  expect(hisPoints).toBeGreaterThan(0);

  const fresh = await scoresLeague();
  await liveRecords(fresh, scorerUnsent());
  const { team } = await annsScoredGame(fresh, GAMEWEEK);
  expect(slotOf(team, HULL_SCORER).points).toBeNull();
  expect(team).toMatchObject({ points: inTenths(whole.points! - hisPoints), provisional: true });
});

test("points hold when a read brings only part of a match: his stay as last read, everyone else's move, and they are delayed (S20.39, S10.12)", async () => {
  const league = await scoresLeague();
  await liveRecords(league, mergedHullEverton());
  const before = await annsScoredGame(league, GAMEWEEK);

  await liveRecords(league, scorerUnsent().map((record) => (record.playerCode === GREALISH ? { ...record, stats: { ...record.stats, goals_scored: 1 } } : record)));
  const after = await annsScoredGame(league, GAMEWEEK);
  expect(slotOf(after.team, HULL_SCORER).points).toBe(slotOf(before.team, HULL_SCORER).points);
  expect(after.team.points).toBe(before.team.points);
  expect(slotOf(after.opponent, GREALISH).points).toBeGreaterThan(slotOf(before.opponent, GREALISH).points!);
  expect(after.pointsDelayed).toBe(true);
});
