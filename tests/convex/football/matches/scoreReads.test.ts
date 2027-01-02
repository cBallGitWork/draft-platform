import { expect, test } from "vitest";
import { mapSportmonks } from "../../../../convex/football/feed/sportmonks";
import { SM_STATE } from "../../../../convex/football/feed/sportmonksIds";
import { smScoreRead } from "../../../../convex/football/feed/sportmonksMatch";
import { readEach } from "../../../../convex/football/matches/scoreReads";
import { FIXTURE_ID, matchIn, recordedOpening } from "../../../support/recorded/season.payloads";

// How a read becomes each match's score and clock (#49): the recorded season with a match finished, one
// live and one to come, one problem never stopping the rest.

const { arsenalVCoventry: FINISHED, spursVCoventry: LIVE, ipswichVForest: UPCOMING } = FIXTURE_ID;
const noScore = { homeGoals: null, awayGoals: null, minutes: null };

test("finished, live and upcoming matches give their scores", () => {
  expect(mapSportmonks(recordedOpening()).scores).toEqual({
    reads: [
      { ...noScore, fixtureId: FINISHED, state: "fullTime", homeGoals: 3, awayGoals: 0 },
      { ...noScore, fixtureId: LIVE, state: "live", homeGoals: 2, awayGoals: 1 },
      { ...noScore, fixtureId: UPCOMING, state: "upcoming" },
    ],
    problems: [],
  });
});

test("a finished match sent with no score is a problem, and the other matches are still read", () => {
  const payloads = recordedOpening();
  matchIn(payloads, FINISHED).scores = [];

  const { reads, problems } = mapSportmonks(payloads).scores;

  expect(problems).toEqual([{ fixtureId: FINISHED, problem: `Sportmonks sent no home score for match ${FINISHED} at fullTime` }]);
  expect(reads.map((read) => read.fixtureId)).toEqual([LIVE, UPCOMING]);
});

test("a match in a state the site doesn't know is a problem; a postponed one is upcoming", () => {
  const payloads = recordedOpening();
  const UNKNOWN_STATE = 99;
  const unknown = Object.assign(matchIn(payloads, FINISHED), { state_id: UNKNOWN_STATE });
  const postponed = Object.assign(matchIn(payloads, LIVE), { state_id: SM_STATE.postponed });

  expect(readEach([unknown, postponed], ({ id }) => id, smScoreRead)).toEqual({
    reads: [{ ...noScore, fixtureId: LIVE, state: "upcoming" }],
    problems: [{ fixtureId: FINISHED, problem: `Sportmonks sent state ${UNKNOWN_STATE} for match ${FINISHED}` }],
  });
});
