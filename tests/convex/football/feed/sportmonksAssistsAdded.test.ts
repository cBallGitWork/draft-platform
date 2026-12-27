// What the assist rules' assists add to Sportmonks' own count of a man's (#2811, spec/24): Chelsea
// goals sent with no assister, and the assists his side's stats already carry.

import { describe, expect, test } from "vitest";
import type { AssistMatchRead } from "../../../../convex/football/feed/sportmonksAssistReader";
import { assistsToAdd, blankGoalAssists, settledByStats } from "../../../../convex/football/feed/sportmonksAssists";
import { ASSIST_RULE } from "../../../../convex/football/feed/sportmonksAssistRule";
import { assistMatch, GOAL_ID, HOME, type Man } from "../../../support/convex/sportmonksAssists.harness";

/** Two Chelsea goals sent with no assister, Alysson's saved shot scored on the rebound in each named minute,
 *  the men's assists as his side's stats have them. */
function chelseaGoals(men: Man[], reboundAt: number[]): AssistMatchRead {
  const read = assistMatch(men, ["Chelsea", "Fulham"], { minute: 20, playerId: 10 }, [20, 61].flatMap((minute): [number, string, boolean?][] => [
    ...(reboundAt.includes(minute) ? [[minute, "Attempt saved. Alysson (Chelsea) right footed shot from outside the box is saved."] as [number, string]] : []),
    [minute, "Goal! Chelsea 1, Fulham 0. Nicolas Jackson (Chelsea) right footed shot from very close range.", true],
  ]));
  read.events = [...read.events, { ...read.events[0]!, id: GOAL_ID + 1, minute: 61 }];
  return read;
}
const added = (read: AssistMatchRead) => [...assistsToAdd(read, blankGoalAssists(read))];

describe("what the rules' assists add to Sportmonks' own count of a man's (S24.15, S24.2)", () => {
  test("each ruled goal adds one to its assister, a goal with none adds nothing", () => {
    expect(added(chelseaGoals([[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME]], [20]))).toEqual([[11, 1]]);
    expect(added(chelseaGoals([[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME]], [20, 61]))).toEqual([[11, 2]]);
    expect(added(chelseaGoals([[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME]], []))).toEqual([]);
  });

  test("an assist his stats already carry for the goal is not added again", () => {
    const read = assistMatch([[10, "Erling Haaland", HOME], [11, "Josko Gvardiol", HOME, 1]], ["Manchester City", "Wolves"], { minute: 30, playerId: 10 }, []);
    expect(blankGoalAssists(read)).toMatchObject([{ assisterId: 11, rule: ASSIST_RULE.statsAssist }]);
    expect(added(read)).toEqual([]);
  });

  test("with two goals blank his stats can't say which was his, and his count still isn't added to for that one", () => {
    const men: Man[] = [[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME, 1]];
    expect(blankGoalAssists(chelseaGoals(men, [20]))).toMatchObject([{ assisterId: 11, rule: ASSIST_RULE.rebound }, { assisterId: null }]);
    expect(added(chelseaGoals(men, [20]))).toEqual([]);
    expect(added(chelseaGoals(men, [20, 61]))).toEqual([[11, 1]]);
  });

  describe("a goal his stats settled in an earlier read (S24.2)", () => {
    const men = (palmer: number, alysson = 0): Man[] => [[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME, alysson], [12, "Cole Palmer", HOME, palmer]];
    /** The first read, its 61' goal still to come: Palmer's stats alone carry an assist. */
    const first = chelseaGoals(men(1), [20, 61]);
    first.events = first.events.slice(0, 1);
    const held = blankGoalAssists(first);
    const second = (read: AssistMatchRead) => {
      const rulings = settledByStats(read, blankGoalAssists(read), held);
      return { rulings, added: [...assistsToAdd(read, rulings)] };
    };
    const palmers = { eventId: GOAL_ID, assisterId: 12, rule: ASSIST_RULE.statsAssist, settled: true };

    test("stays his when his side score a second blank goal, so two goals never give three assists", () => {
      expect(held).toEqual([palmers]);
      const { rulings, added } = second(chelseaGoals(men(1), [20, 61]));
      expect(rulings).toEqual([palmers, { eventId: GOAL_ID + 1, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false }]);
      expect(added).toEqual([[11, 1]]);
    });

    test("leaves the second goal to the one man whose stats have an assist left", () => {
      const settled = { ...palmers, eventId: GOAL_ID + 1 };
      expect(second(chelseaGoals(men(2), [20, 61]))).toEqual({ rulings: [palmers, settled], added: [] });
      expect(second(chelseaGoals(men(1, 1), []))).toEqual({ rulings: [palmers, { ...settled, assisterId: 11 }], added: [] });
    });

    test("is ruled again once his stats no longer carry it, or a goal names him for it", () => {
      expect(second(chelseaGoals(men(0), [20])).rulings[0]).toMatchObject({ assisterId: 11, rule: ASSIST_RULE.rebound });
      const named = chelseaGoals(men(1), [20]);
      named.events[1]!.relatedPlayerId = 12;
      expect(second(named)).toEqual({ rulings: [{ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false }], added: [[11, 1]] });
    });
  });

  test("an assist a goal event names is that goal's, so a ruled one adds to it", () => {
    const read = chelseaGoals([[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME, 1]], [61]);
    read.events[0]!.relatedPlayerId = 11;
    expect(added(read)).toEqual([[11, 1]]);
  });
});
