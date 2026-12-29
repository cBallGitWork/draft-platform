// A rebound's shot is the goal's only while play runs on to it (#4423, spec/24 `S24.4`): an offside,
// a foul, a handball, a free kick, the other side's shot or another goal between them ends it, in
// Opta's wording and the loose wording, for own goals too. And the scorer's own efforts before the
// goal line are walked back to whoever set up the first of them (`S24.8`).

import { describe, expect, test } from "vitest";
import { ASSIST_RULE } from "../../../../convex/football/feed/sportmonksAssistRule";
import { SM_EVENT_TYPE } from "../../../../convex/football/feed/sportmonksIds";
import { assistMatch, AWAY, GOAL_ID, HOME, only, type Man } from "../../../support/convex/sportmonksAssists.harness";

/** Saka scores, Havertz shoots, Reece James is the other side's man and Dan Burn turns one in. */
const SCORER_ID = 10;
const SHOOTER = 11;
const OWN_GOALER = 21;
const ARSENAL_V_CHELSEA: Man[] = [[SCORER_ID, "Bukayo Saka", HOME], [SHOOTER, "Kai Havertz", HOME], [20, "Reece James", AWAY], [OWN_GOALER, "Dan Burn", AWAY]];
const TEAMS: [string, string] = ["Arsenal", "Chelsea"];
const HAVERTZ_SAVED = "Attempt saved. Kai Havertz (Arsenal) right footed shot from outside the box is saved in the centre of the goal.";
const SAKA_SCORES = "Goal! Arsenal 1, Chelsea 0. Bukayo Saka (Arsenal) right footed shot from very close range.";

/** Havertz's saved shot at 60', `between`, then Saka's goal at 61'. */
const reboundAfter = (between: string) =>
  only(assistMatch(ARSENAL_V_CHELSEA, TEAMS, { minute: 61, playerId: SCORER_ID }, [[60, HAVERTZ_SAVED], [60, between], [61, SAKA_SCORES, true]]));
/** The same, the goal turned in by Burn. */
const ownGoalAfter = (between: string) =>
  only(assistMatch(ARSENAL_V_CHELSEA, TEAMS, { typeId: SM_EVENT_TYPE.ownGoal, minute: 61, playerId: OWN_GOALER, teamId: AWAY }, [[60, HAVERTZ_SAVED], [60, between], [61, "Own Goal by Dan Burn (Chelsea), Arsenal 1, Chelsea 0.", true]]));

const RESTARTS: [string, string, string][] = [
  ["an offside", "Offside, Arsenal. Martin Odegaard tries a through ball, but Bukayo Saka is caught offside.", "Bukayo Saka from Arsenal is caught offside."],
  ["a foul", "Foul by Reece James (Chelsea).", "Reece James from Chelsea commits a foul."],
  ["a handball", "Handball by Reece James (Chelsea).", "Hand ball by Reece James from Chelsea."],
  ["a free kick", "Bukayo Saka (Arsenal) wins a free kick in the attacking half.", "Bukayo Saka from Arsenal earns a free kick."],
  ["the other side's shot", "Attempt missed. Reece James (Chelsea) right footed shot from outside the box is too high.", "Reece James from Chelsea takes a shot, but it is saved."],
  ["another goal", "Goal! Arsenal 0, Chelsea 1. Reece James (Chelsea) right footed shot from outside the box.", "Reece James scores for Chelsea to make it 0-1."],
];

describe("S24.4 smallest: a saved shot is no rebound's once play stops and restarts before the goal", () => {
  test.each(RESTARTS)("%s between, in Opta's words and loose ones, leaves the goal no assist, dubious", (_, opta, looseWords) => {
    for (const between of [opta, looseWords]) {
      expect(reboundAfter(between), between).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
    }
  });

  test.each(RESTARTS)("%s between does the same for an own goal", (_, opta, looseWords) => {
    for (const between of [opta, looseWords]) {
      expect(ownGoalAfter(between), between).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
    }
  });

  test("a second line for the same goal is no other goal: the shooter keeps the rebound (Havertz for Gyökeres, #4501)", () => {
    const men: Man[] = [[SCORER_ID, "Viktor Gyökeres", HOME], [SHOOTER, "Kai Havertz", HOME], [20, "Jan Paul van Hecke", AWAY]];
    const goalOn = (unnamedAt: number) =>
      only(assistMatch(men, ["Arsenal", "Brighton and Hove Albion"], { minute: 61, playerId: SCORER_ID }, [
        [60, HAVERTZ_SAVED],
        [unnamedAt, "Goal! Arsenal 1, Brighton and Hove Albion 0.", true],
        [61, "Viktor Gyökeres scores for Arsenal!", true],
      ]));
    for (const unnamedAt of [61, 60]) {
      expect(goalOn(unnamedAt), `${unnamedAt}'`).toEqual({ eventId: GOAL_ID, assisterId: SHOOTER, rule: ASSIST_RULE.rebound, settled: false });
    }
  });

  test("a line that stops nothing, such as his own side's miss, keeps the shooter's assist", () => {
    expect(reboundAfter("Attempt missed. Kai Havertz (Arsenal) left footed shot from the left side of the box is close, but misses to the left.")).toEqual({
      eventId: GOAL_ID,
      assisterId: SHOOTER,
      rule: ASSIST_RULE.rebound,
      settled: false,
    });
  });
});

describe("S24.8 smallest: the scorer's third go goes back to whoever set up his first", () => {
  const HEADER_SAVED = "Attempt saved. Bukayo Saka (Arsenal) header from the centre of the box is saved in the top centre of the goal. Assisted by Kai Havertz with a cross.";
  const SAKA_BLOCKED = "Attempt blocked. Bukayo Saka (Arsenal) right footed shot from the centre of the box is blocked.";
  const ruledOn = (lines: [number, string][]) => only(assistMatch(ARSENAL_V_CHELSEA, TEAMS, { minute: 61, playerId: SCORER_ID }, [...lines, [61, SAKA_SCORES, true]]));

  test("Havertz's cross for Saka's saved header, then Saka blocked, then Saka scores: Havertz's", () => {
    expect(ruledOn([[60, HEADER_SAVED], [61, SAKA_BLOCKED]])).toEqual({ eventId: GOAL_ID, assisterId: SHOOTER, rule: ASSIST_RULE.firstChance, settled: false });
  });

  test("Havertz's saved shot, then Saka's own two goes, then Saka scores: Havertz's, the first chance his rebound", () => {
    expect(ruledOn([[60, HAVERTZ_SAVED], [60, SAKA_BLOCKED], [61, SAKA_BLOCKED]])).toEqual({ eventId: GOAL_ID, assisterId: SHOOTER, rule: ASSIST_RULE.firstChance, settled: false });
  });

  test("but a restart between his first chance and his next go ends the walk back", () => {
    expect(ruledOn([[60, HEADER_SAVED], [60, "Foul by Reece James (Chelsea)."], [61, SAKA_BLOCKED]])).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.firstChance, settled: false });
  });
});
