// The assist rules on the recorded Old Firm (#2819, spec/24): the live read asks for Sportmonks'
// text commentary, and its blank goals take the rules' assists.

import { describe, expect, test } from "vitest";
import { blankGoalAssists } from "../../../../convex/football/feed/sportmonksAssists";
import { ASSIST_RULE } from "../../../../convex/football/feed/sportmonksAssistRule";
import { mapSportmonksMatch } from "../../../../convex/football/feed/sportmonksMatch";
import { liveFixturesUrl } from "../../../../convex/football/feed/sportmonksUrls";
import { SM, sportmonksLiveRead } from "../../../support/recorded/sportmonks.payloads";

describe("the live read carries Sportmonks' text commentary (S24.2)", () => {
  test("its URL asks for comments, which the assist rules read (#2819)", () => {
    expect(liveFixturesUrl([SM.oldFirm])).toContain(";comments");
  });

  test("the recorded Old Firm's comments come through in order, its goal lines marked", () => {
    const { comments } = mapSportmonksMatch(sportmonksLiveRead().data[0]!);
    expect(comments.length).toBeGreaterThan(0);
    expect(comments.filter((comment) => comment.isGoal).map((comment) => comment.minute)).toEqual([12, 45, 55]);
  });

  test("the recorded Old Firm's blank goals take the rules' assists: McCowan's saved shot, Kyogo's rebound; Tavernier's penalty won himself", () => {
    const ruled = blankGoalAssists(mapSportmonksMatch(sportmonksLiveRead().data[0]!));
    expect(ruled.find((one) => one.eventId === 502)).toEqual({ eventId: 502, assisterId: SM.mcCowan, rule: ASSIST_RULE.rebound, settled: false });
    expect(ruled.find((one) => one.eventId === 504)).toEqual({ eventId: 504, assisterId: null, rule: ASSIST_RULE.takerWonIt, settled: true });
  });
});
