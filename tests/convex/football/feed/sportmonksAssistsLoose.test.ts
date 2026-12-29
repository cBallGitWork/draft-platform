// The assist rules (#2811, spec/24) read in Sportmonks' loose words, since December 2026: each line
// about a shot or a foul is one it sent this season (read 23 Dec 2026), the men's names as sent; the
// goal's own line is made up.

import { describe, expect, test } from "vitest";
import { blankGoalAssists } from "../../../../convex/football/feed/sportmonksAssists";
import { ASSIST_RULE } from "../../../../convex/football/feed/sportmonksAssistRule";
import { SM_EVENT_TYPE, VAR_PENALTY_GIVEN } from "../../../../convex/football/feed/sportmonksIds";
import type { SportmonksEvent } from "../../../../convex/football/feed/sportmonksMatch";
import { assistMatch, AWAY, GOAL_ID, HOME, only, type Man } from "../../../support/convex/sportmonksAssists.harness";

describe("the same rules read in Sportmonks' loose words", () => {
  const PENALTY = { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 70, playerId: 10 };

  test("S24.5: the man fouled for a penalty gets it, settled, and the line on who gave it away changes nothing", () => {
    const read = assistMatch([[10, "Igor Thiago", HOME], [11, "Kevin Schade", HOME], [20, "Lewis Hall", AWAY]], ["Brentford", "Newcastle United"], PENALTY, [
      [68, "Brentford is awarded a penalty after Kevin Schade is fouled in the penalty area."],
      [68, "Lewis Hall of Newcastle United concedes a penalty after a foul in the penalty area."],
      [70, "Igor Thiago scores from the penalty spot for Brentford.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.penaltyWon, settled: true });
  });

  test("S24.10: the taker who was fouled himself gets none, settled", () => {
    const read = assistMatch([[10, "Bukayo Saka", HOME]], ["Arsenal", "Sunderland"], PENALTY, [
      [68, "Penalty awarded to Arsenal. Bukayo Saka is fouled in the penalty area."],
      [70, "Bukayo Saka scores from the penalty spot for Arsenal.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.takerWonIt, settled: true });
  });

  test("S24.6: a handball penalty gives it to the man whose shot hit the hand", () => {
    const read = assistMatch([[10, "Cole Palmer", HOME], [11, "Pep Chavarría", HOME], [20, "Kenny Tete", AWAY]], ["Chelsea", "Fulham"], PENALTY, [
      [68, "Pep Chavarría's right-footed shot from outside the box is blocked."],
      [68, "Kenny Tete of Fulham concedes a penalty for a handball in the penalty area."],
      [70, "Cole Palmer scores from the penalty spot for Chelsea.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.handball, settled: true });
  });

  test("S24.6, S24.14: a handball at a corner never gives the shot the corner came from it", () => {
    const read = assistMatch([[10, "Cole Palmer", HOME], [11, "Pep Chavarría", HOME], [20, "Kenny Tete", AWAY]], ["Chelsea", "Fulham"], PENALTY, [
      [67, "Pep Chavarría's right-footed shot from outside the box is blocked."],
      [67, "Chelsea win a corner after Kenny Tete concedes."],
      [68, "Kenny Tete of Fulham concedes a penalty for a handball in the penalty area."],
      [70, "Cole Palmer scores from the penalty spot for Chelsea.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.5: the other side's penalty is never this goal's", () => {
    const read = assistMatch([[10, "Igor Thiago", HOME], [20, "Jacob Murphy", AWAY]], ["Brentford", "Newcastle United"], PENALTY, [
      [68, "Penalty awarded to Newcastle United as Jacob Murphy is fouled in the penalty area."],
      [70, "Igor Thiago scores from the penalty spot for Brentford.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.25: a goal sent as a free kick goes to the man who won it, whatever its line says", () => {
    const read = assistMatch([[10, "Declan Rice", HOME], [11, "Christos Tzolis", HOME]], ["Arsenal", "Chelsea"], { minute: 30, playerId: 10, info: "Free Kick" }, [
      [28, "Christos Tzolis from Arsenal wins a free kick in the attacking half."],
      [30, "Declan Rice scores for Arsenal.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.freeKickWon, settled: true });
  });

  test("S24.25, S24.14: a free kick for a handball never goes to the man fouled for an earlier one", () => {
    const read = assistMatch([[10, "Declan Rice", HOME], [11, "Christos Tzolis", HOME], [20, "Moisés Caicedo", AWAY]], ["Arsenal", "Chelsea"], { minute: 30, playerId: 10, info: "Free Kick" }, [
      [28, "Christos Tzolis from Arsenal wins a free kick in the attacking half."],
      [29, "Handball by Moisés Caicedo (Chelsea)."],
      [30, "Declan Rice scores for Arsenal.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  const MEN: Man[] = [[10, "Viktor Gyökeres", HOME], [11, "Kai Havertz", HOME], [12, "Noni Madueke", HOME], [20, "Bart Verbruggen", AWAY]];
  const SAVED = "Attempt saved. Kai Havertz from Arsenal has his right-footed shot from the center of the box saved in the bottom left corner by Bart Verbruggen of Brighton and Hove Albion. The shot was assisted by Viktor Gyökeres with a through ball.";
  const rebound = (goal: number, ...between: string[]) =>
    only(assistMatch(MEN, ["Arsenal", "Brighton & Hove Albion"], { minute: 61, playerId: goal }, [[60, SAVED], ...between.map((text): [number, string] => [60, text]), [61, "A goal for Arsenal.", true]]));

  test("S24.4: a team-mate's saved shot gives him it, the keeper who saved it never", () => {
    expect(rebound(10)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
  });

  test("S24.8: the scorer's own first chance goes to the man who set it up", () => {
    expect(rebound(11)).toEqual({ eventId: GOAL_ID, assisterId: 10, rule: ASSIST_RULE.firstChance, settled: false });
  });

  test("S24.4: a shot a later corner followed is skipped", () => {
    expect(rebound(10, "Arsenal win a corner after Bart Verbruggen concedes.")).toMatchObject({ assisterId: null, rule: ASSIST_RULE.none });
  });

  test("S24.5 S24.6: a penalty whose goal has no line of its own still has its award read, an older season's words too", () => {
    const read = assistMatch([[10, "Bruno Fernandes", HOME], [11, "Amad Diallo", HOME], [20, "Yerson Mosquera", AWAY]], ["Manchester United", "Wolverhampton Wanderers"], PENALTY, [
      [68, "Amad Diallo's left-footed shot from the center of the box is blocked."],
      [68, "Yerson Mosquera of Wolverhampton Wanderers has given away a penalty due to a handball inside the box."],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.handball, settled: true });
  });

  describe("S24.31: the man VAR names on giving a penalty", () => {
    // Isak's for Newcastle v Nottingham Forest, 23 Feb 2025 (read 23 Dec 2026): VAR named Hall three
    // minutes before it, and the commentary no fouled man. The other cases change it.
    const MEN_HERE: Man[] = [[10, "Alexander Isak", HOME], [11, "Lewis Hall", HOME], [20, "Murillo", AWAY]];
    const ruling = (named: Partial<SportmonksEvent>, lines: [number, string, boolean?][] = []) => {
      const read = assistMatch(MEN_HERE, ["Newcastle United", "Nottingham Forest"], PENALTY, [...lines, [70, "Alexander Isak scores from the penalty spot for Newcastle United.", true]]);
      const given = { ...read.events[0], id: GOAL_ID - 1, typeId: SM_EVENT_TYPE.var, minute: 67, playerId: 11, result: null, addition: VAR_PENALTY_GIVEN, ...named };
      return only({ ...read, events: [given, ...read.events] });
    };
    const none = { eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false };

    test("has the assist, still a dubious goal (S24.14)", () => {
      expect(ruling({})).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.varPenalty, settled: false });
    });

    test("has it from five minutes before the goal", () => {
      expect(ruling({ minute: 65 })).toMatchObject({ assisterId: 11, rule: ASSIST_RULE.varPenalty });
    });

    test("gives way to the man the commentary says was fouled", () => {
      expect(ruling({ playerId: 10 }, [[66, "Newcastle United are awarded a penalty after Lewis Hall is fouled in the penalty area."]])).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.penaltyWon, settled: true });
    });

    test.each<[string, Partial<SportmonksEvent>]>([
      ["the taker", { playerId: 10 }],
      ["an opponent", { playerId: 20 }],
      ["nobody", { playerId: null }],
      ["a man in another check", { addition: "Penalty disallowed" }],
      ["a man in a penalty over five minutes before", { minute: 64 }],
      ["a man in a penalty after it", { minute: 75 }],
    ])("isn't %s", (_who, named) => {
      expect(ruling(named)).toEqual(none);
    });
  });

  test("S24.4: a goal line Sportmonks doesn't mark, or sends a minute off, is still the goal's", () => {
    const goalAt = (minute: number) => only(assistMatch(MEN, ["Arsenal", "Brighton & Hove Albion"], { minute: 61, playerId: 10 }, [[minute, SAVED], [minute, "Viktor Gyokeres scores with a header."]]));
    const rebounded = { eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false };
    expect([goalAt(61), goalAt(60), goalAt(62)]).toEqual([rebounded, rebounded, rebounded]);
    expect(goalAt(58)).toMatchObject({ assisterId: null, rule: ASSIST_RULE.none });
  });

  // Naderi's goals for Rangers v St Johnstone, 24 Oct, and v Aberdeen, 24 Nov (read 26 Dec 2026, #4061).
  test("S24.4: of two goal lines in its minute naming no one known, a match's only goal takes the first", () => {
    const lines: [number, string, boolean?][] = [[60, SAVED], [61, "Goal! Arsenal 1, Brighton and Hove Albion 0.", true], [61, "The striker scores for Arsenal!"]];
    const read = assistMatch(MEN, ["Arsenal", "Brighton & Hove Albion"], { minute: 61, playerId: 10 }, lines);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
    const another = { ...read.events[0]!, id: GOAL_ID + 1, minute: 80 };
    const [first] = blankGoalAssists({ ...read, events: [...read.events, another] });
    expect(first).toMatchObject({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none });
  });

  test("S24.3: a goal line that names who set it up gives him it", () => {
    const read = assistMatch(MEN, ["Arsenal", "Brighton & Hove Albion"], { minute: 61, playerId: 10 }, [[61, "Viktor Gyökeres scores for Arsenal. Noni Madueke provided the assist.", true]]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 12, rule: ASSIST_RULE.lastPass, settled: false });
  });
});
