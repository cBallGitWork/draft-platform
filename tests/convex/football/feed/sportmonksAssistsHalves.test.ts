// The assist rules read a goal against its own half's commentary only (#4159, spec/24): the first
// half's added time and the second half's first minutes share a clock, 45+2' and 47' alike.

import { describe, expect, test } from "vitest";
import { ASSIST_RULE } from "../../../../convex/football/feed/sportmonksAssistRule";
import { SM_EVENT_TYPE } from "../../../../convex/football/feed/sportmonksIds";
import { assistMatch, GOAL_ID, HOME, only, type Man } from "../../../support/convex/sportmonksAssists.harness";

describe("a goal reads only its own half's lines, as 45+2' and 47' share a clock", () => {
  const men: Man[] = [[10, "Erling Haaland", HOME], [11, "Phil Foden", HOME], [12, "Jeremy Doku", HOME], [13, "Rodri", HOME]];
  const teams: [string, string] = ["Manchester City", "Wolves"];
  const fodenSaved: [[number, number], string] = [[45, 1], "Attempt saved. Phil Foden (Manchester City) left footed shot from outside the box is saved in the centre of the goal."];
  const dokuBlocked: [number, string] = [47, "Attempt blocked. Jeremy Doku (Manchester City) right footed shot from the left side of the box is blocked."];
  const halfTime: [[number, number] | number, string][] = [
    [[45, 3], "First Half ends, Manchester City 0, Wolves 0."],
    [45, "Second Half begins Manchester City 0, Wolves 0."],
  ];

  test("S24.4: a goal on 45+2' keeps the man whose shot was saved on 45+1' after a second-half shot on 47'", () => {
    const read = assistMatch(men, teams, { minute: 45, extraMinute: 2, playerId: 10 }, [
      fodenSaved,
      [[45, 2], "Goal! Manchester City 1, Wolves 0. Erling Haaland (Manchester City) right footed shot from very close range.", true],
      ...halfTime,
      dokuBlocked,
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
  });

  test("S24.4: a goal on 47' looks past a shot saved on 45+1'", () => {
    const read = assistMatch(men, teams, { minute: 47, playerId: 10 }, [
      fodenSaved,
      ...halfTime,
      [47, "Goal! Manchester City 1, Wolves 0. Erling Haaland (Manchester City) right footed shot from very close range.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.5: a penalty just after the break looks past a penalty won in first-half added time", () => {
    const read = assistMatch(men, teams, { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 47, playerId: 10 }, [
      [[45, 1], "Penalty Manchester City. Phil Foden draws a foul in the penalty area."],
      ...halfTime,
      [47, "Goal! Manchester City 1, Wolves 0. Erling Haaland (Manchester City) converts the penalty with a right footed shot.", true],
    ]);
    expect(only(read).assisterId).toBeNull();
  });

  test("S24.25: a direct free kick just after the break looks past a free kick won in first-half added time", () => {
    const read = assistMatch(men, teams, { minute: 47, playerId: 10 }, [
      [[45, 2], "Rodri (Manchester City) wins a free kick in the attacking half."],
      ...halfTime,
      [47, "Goal! Manchester City 1, Wolves 0. Erling Haaland (Manchester City) right footed shot from outside the box to the top left corner from a direct free kick.", true],
    ]);
    expect(only(read).assisterId).toBeNull();
  });
});
