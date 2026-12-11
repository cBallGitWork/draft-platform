import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import { fullTimeRecords } from "../../support/convex/gameweekScoresMatch.harness";
import { annsScoredGame, GAMEWEEK, HULL_SCORER, scoresLeague, slotOf, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { setLines } from "../../support/convex/footballRows.harness";
import { mergedHullEverton } from "../../support/convex/matchStats.harness";

// A classic league's gameweek (spec/22, Scoring): each man scores with classic's own set by the
// row of the line he held at the league's deadline, whatever slot he fills.

const keepDeadline = ({ t, leagueId }: ScoresLeague) => t.mutation(internal.stars.deadlineStars.storeLeague,{ leagueId, gameweek: GAMEWEEK });
const scorersRecord = () => mergedHullEverton().find(({ playerCode }) => playerCode === HULL_SCORER)!.stats;

test("S22.19 Hull's scorer stands in midfield but held AM at the deadline: he scores AM's row of classic's set, not FWD's he was moved to since", async () => {
  const league = await scoresLeague({ classic: true });
  await league.t.run((ctx) => setLines(ctx, new Map([[HULL_SCORER, "AM"]])));
  await keepDeadline(league);
  await league.t.run((ctx) => setLines(ctx, new Map([[HULL_SCORER, "FWD"]])));
  await fullTimeRecords(league);

  const scorer = slotOf((await annsScoredGame(league, GAMEWEEK)).team, HULL_SCORER);
  const asAm = scoreMatch(scorersRecord(), CLASSIC_SCORING, "AM").total;
  expect(scorer.points).toBe(asAm);
  expect(asAm).not.toBe(scoreMatch(scorersRecord(), CLASSIC_SCORING, "FWD").total);
});
