// The assist rules for a goal Sportmonks sends with no assister (#2811, spec/24), one example a rule,
// each from the back-test of 28 Nov 2026 where one fits: the goal and the commentary lines around it
// as Sportmonks' `comments` words them (Opta's lines), and what the rules give.

import { describe, expect, test } from "vitest";
import { blankGoalAssists } from "../../../../convex/football/feed/sportmonksAssists";
import { ASSIST_RULE } from "../../../../convex/football/feed/sportmonksAssistRule";
import { SM_EVENT_TYPE } from "../../../../convex/football/feed/sportmonksIds";
import { assistMatch, AWAY, GOAL_ID, HOME, only } from "../../../support/convex/sportmonksAssists.harness";

describe("spec/24's assist rules, one example each", () => {
  test("S24.2: a goal with an official assist keeps it, and the rules leave it alone", () => {
    const read = assistMatch([[10, "Kyogo Furuhashi", HOME], [11, "Luke McCowan", HOME]], ["Celtic", "Rangers"], { minute: 12, playerId: 10, relatedPlayerId: 11 }, [
      [12, "Goal! Celtic 1, Rangers 0. Kyogo Furuhashi (Celtic) right footed shot from the centre of the box.", true],
    ]);
    expect(blankGoalAssists(read)).toEqual([]);
  });

  test("S24.2: a man whose stats carry an assist no goal names is the blank goal's assister (Gvardiol, gameweek 4)", () => {
    const read = assistMatch([[10, "Erling Haaland", HOME], [11, "Josko Gvardiol", HOME, 1]], ["Manchester City", "Wolves"], { minute: 30, playerId: 10 }, [
      [30, "Goal! Manchester City 1, Wolves 0. Erling Haaland (Manchester City) header from very close range.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.statsAssist, settled: true });
  });

  test("S24.3, S24.7: the goal line's last pass gets it, a small deflection off an opponent kept; dubious (S24.14)", () => {
    const read = assistMatch([[10, "Bukayo Saka", HOME], [11, "Martin Ødegaard", HOME], [20, "Reece James", AWAY]], ["Arsenal", "Chelsea"], { minute: 40, playerId: 10 }, [
      [40, "Goal! Arsenal 1, Chelsea 0. Bukayo Saka (Arsenal) left footed shot, deflected. Assisted by Martin Odegaard with a through ball.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.lastPass, settled: false });
  });

  test("S24.4: a team-mate's saved shot scored on the rebound gives the shooter it (Jackson after Alysson, gameweek 10)", () => {
    const read = assistMatch([[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME]], ["Chelsea", "Fulham"], { minute: 61, playerId: 10 }, [
      [60, "Attempt saved. Alysson (Chelsea) right footed shot from outside the box is saved in the centre of the goal."],
      [61, "Goal! Chelsea 1, Fulham 0. Nicolas Jackson (Chelsea) right footed shot from very close range to the bottom left corner.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
  });

  test("S24.4: a shot a later corner followed is skipped", () => {
    const read = assistMatch([[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME]], ["Chelsea", "Fulham"], { minute: 61, playerId: 10 }, [
      [60, "Attempt blocked. Alysson (Chelsea) right footed shot from outside the box is blocked."],
      [60, "Corner, Chelsea. Conceded by Calvin Bassey."],
      [61, "Goal! Chelsea 1, Fulham 0. Nicolas Jackson (Chelsea) header from very close range.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.4: a team-mate's miss posted straight after the goal line counts as the rebound shot (Barnes for Ramsey 88', gameweek 3)", () => {
    const read = assistMatch([[10, "Jacob Ramsey", HOME], [11, "Harvey Barnes", HOME]], ["Newcastle United", "Leeds United"], { minute: 88, playerId: 10 }, [
      [88, "Goal! Newcastle United 2, Leeds United 1. Jacob Ramsey (Newcastle United) left footed shot from the centre of the box.", true],
      [88, "Attempt missed. Harvey Barnes (Newcastle) right footed shot from the left side of the box."],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
  });

  describe("a scramble Sportmonks posts under its goal line (S24.4, S24.8)", () => {
    test("goes to the last shot of it (Solanke, not Kudus, for Maddison, Spurs v Bournemouth, 26 Dec 2026)", () => {
      const read = assistMatch([[10, "James Maddison", HOME], [11, "Mohammed Kudus", HOME], [12, "Dominic Solanke", HOME], [20, "Pedro Porro", HOME]], ["Tottenham Hotspur", "AFC Bournemouth"], { minute: 12, playerId: 10 }, [
        [11, "Bournemouth wins a corner after Pedro Porro concedes.", false, 566],
        [12, "Goal! Tottenham Hotspur lead Bournemouth 1-0. James Maddison scores for Tottenham Hotspur with a right-footed shot from the center of the box into the bottom right corner.", true, 614],
        [12, "Attempt blocked. Mohammed Kudus from Tottenham Hotspur has a left-footed shot from outside the box that is blocked.", false, 615],
        [12, "Dominic Solanke's right-footed shot from the center of the box is blocked.", false, 620],
        [14, "Pedro Porro of Tottenham Hotspur commits a foul.", false, 660],
      ]);
      expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 12, rule: ASSIST_RULE.rebound, settled: false });
    });

    test("leaves out a shot posted with the next minute's lines, which came after the goal (Mbeumo, not Mainoo, for Fernandes, gameweek 2)", () => {
      const read = assistMatch([[10, "Bruno Fernandes", HOME], [11, "Bryan Mbeumo", HOME], [12, "Kobbie Mainoo", HOME]], ["Manchester United", "Ipswich Town"], { minute: 68, playerId: 10 }, [
        [68, "Goal! Bruno Fernandes scores for Manchester United with a right-footed shot from the center of the box into the bottom right corner.", true, 545],
        [68, "Attempt blocked. Bryan Mbeumo from Manchester United has a left-footed shot from the center of the box that is blocked.", false, 547],
        [68, "Kobbie Mainoo from Manchester United has a right-footed shot from outside the box, but it is blocked.", false, 581],
        [69, "Attempt missed. Bruno Fernandes from Manchester United takes a right-footed shot from over 35 yards.", false, 582],
      ]);
      expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
    });

    const scramble = (...under: string[]) =>
      only(assistMatch([[10, "Kevin Nisbet", HOME], [11, "Findlay Marshall", HOME], [20, "Lyall Cameron", AWAY]], ["Aberdeen", "Dundee"], { minute: 51, playerId: 10 }, [[51, "Goal! Kevin Nisbet scores, making it 2-0.", true], ...under.map((text): [number, string] => [51, text])]));
    const HIS_OWN = "Kevin Nisbet takes a right-footed shot, but it hits the post.";
    const HIS_MATES = "Findlay Marshall's left-footed shot is saved.";
    const SCORED = "Kevin Nisbet takes a shot with his head and scores a goal.";

    test("goes to a team-mate's shot after the scorer's own (Marshall for Nisbet, Aberdeen v Dundee, 28 Nov 2026)", () => {
      expect(scramble(HIS_OWN, HIS_MATES, SCORED)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
    });

    test("goes to the team-mate whose shot gave the scorer his own first chance", () => {
      expect(scramble(HIS_MATES, HIS_OWN, SCORED)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.firstChance, settled: false });
    });

    test("ends at the goal's own shot, and goes back no further than a corner", () => {
      expect(scramble(HIS_OWN, SCORED, HIS_MATES)).toMatchObject({ assisterId: null, rule: ASSIST_RULE.firstChance });
      expect(scramble(HIS_MATES, "Corner awarded.", HIS_OWN, SCORED)).toMatchObject({ assisterId: null, rule: ASSIST_RULE.firstChance });
    });

    test.each([
      ["an offside", "Kevin Nisbet from Aberdeen is caught offside."],
      ["a foul", "Foul by Lyall Cameron (Dundee)."],
      ["a free kick", "Kevin Nisbet from Aberdeen earns a free kick."],
      ["the other side's shot", "Attempt missed. Lyall Cameron (Dundee) right footed shot from outside the box is too high."],
    ])("S24.4, S24.8: goes back no further than %s under the goal line either (#4501)", (_, stop) => {
      expect(scramble(HIS_MATES, stop, SCORED)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
      expect(scramble(HIS_MATES, stop, HIS_OWN, SCORED)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.firstChance, settled: false });
    });

    test("wins over a shot from the minute before", () => {
      const read = assistMatch([[10, "Nicolas Raskin", HOME], [11, "Djeidi Gassama", HOME], [12, "Ryan Naderi", HOME]], ["Rangers", "Dundee United"], { minute: 41, playerId: 10 }, [
        [40, "Djeidi Gassama takes a right-footed shot, but it is blocked."],
        [41, "Goal! Nicolas Raskin scores to make it 1-0.", true],
        [41, "Ryan Naderi takes a shot with his right foot, but it's blocked."],
        [41, "Nicolas Raskin takes a shot with his right foot and scores."],
      ]);
      expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 12, rule: ASSIST_RULE.rebound, settled: false });
    });
  });

  test("S24.5, S24.13: a penalty the fouled man won gives him it, settled", () => {
    const read = assistMatch([[10, "Cole Palmer", HOME], [11, "Pedro Neto", HOME]], ["Chelsea", "Brentford"], { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 70, playerId: 10 }, [
      [68, "Penalty Chelsea. Pedro Neto draws a foul in the penalty area."],
      [70, "Goal! Chelsea 1, Brentford 0. Cole Palmer (Chelsea) converts the penalty with a left footed shot.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.penaltyWon, settled: true });
  });

  test("S24.6, S24.13: a handball penalty gives the man whose shot hit the hand it (O'Nien's handball, gameweek 9)", () => {
    const read = assistMatch([[10, "Bruno Fernandes", HOME], [11, "Amad Diallo", HOME], [20, "Luke O'Nien", AWAY]], ["Manchester United", "Sunderland"], { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 33, playerId: 10 }, [
      [31, "Attempt blocked. Amad Diallo (Manchester United) left footed shot from the right side of the box is blocked."],
      [31, "Penalty conceded by Luke O'Nien (Sunderland) with a hand ball in the penalty area."],
      [33, "Goal! Manchester United 1, Sunderland 0. Bruno Fernandes (Manchester United) converts the penalty with a right footed shot.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.handball, settled: true });
  });

  test("S24.6, S24.14: a handball at a corner never gives the shot the corner came from it; dubious", () => {
    const read = assistMatch([[10, "Bukayo Saka", HOME], [11, "Kai Havertz", HOME], [20, "James Garner", AWAY]], ["Arsenal", "Everton"], { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 33, playerId: 10 }, [
      [30, "Attempt blocked. Kai Havertz (Arsenal) left footed shot from the centre of the box is blocked."],
      [30, "Corner, Arsenal. Conceded by James Garner."],
      [31, "Penalty conceded by James Garner (Everton) with a hand ball in the penalty area."],
      [33, "Goal! Arsenal 1, Everton 0. Bukayo Saka (Arsenal) converts the penalty with a left footed shot.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.10: a man who wins a penalty and takes it himself gets no assist, settled", () => {
    const read = assistMatch([[10, "Mohamed Salah", HOME]], ["Liverpool", "Everton"], { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 50, playerId: 10 }, [
      [49, "Penalty Liverpool. Mohamed Salah draws a foul in the penalty area."],
      [50, "Goal! Liverpool 1, Everton 0. Mohamed Salah (Liverpool) converts the penalty with a left footed shot.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.takerWonIt, settled: true });
  });

  test("S24.14: a penalty the commentary doesn't name the winner of is dubious", () => {
    const read = assistMatch([[10, "Mohamed Salah", HOME]], ["Liverpool", "Everton"], { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 50, playerId: 10 }, [
      [50, "Goal! Liverpool 1, Everton 0. Mohamed Salah (Liverpool) converts the penalty with a left footed shot.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.8: the scorer's own first chance saved gives whoever set it up it (George for Barry, Everton v Coventry, gameweek 10)", () => {
    const read = assistMatch([[10, "Thierno Barry", HOME], [11, "Tyler George", HOME]], ["Everton", "Coventry City"], { minute: 22, playerId: 10 }, [
      [22, "Attempt saved. Thierno Barry (Everton) header from the centre of the box is saved. Assisted by Tyler George with a cross."],
      [22, "Goal! Everton 1, Coventry City 0. Thierno Barry (Everton) right footed shot from very close range.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.firstChance, settled: false });
  });

  test("S24.9: a long ball an opponent flicks on to the scorer gives no assist (Füllkrug's 90+2', Bremen v Gladbach); a dubious goal (S24.12, S24.14)", () => {
    const read = assistMatch([[10, "Niclas Füllkrug", HOME], [20, "Nico Elvedi", AWAY]], ["Werder Bremen", "Borussia Mönchengladbach"], { minute: 92, playerId: 10 }, [
      [92, "Goal! Werder Bremen 2, Borussia Mönchengladbach 1. Niclas Füllkrug (Werder Bremen) right footed shot from the centre of the box.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.11: a team-mate's shot turned in as an own goal gives the shooter it; dubious (S24.14)", () => {
    const read = assistMatch([[10, "Antoine Semenyo", HOME], [20, "Dan Burn", AWAY]], ["AFC Bournemouth", "Newcastle United"], { typeId: SM_EVENT_TYPE.ownGoal, minute: 15, playerId: 20, teamId: AWAY }, [
      [15, "Attempt saved. Antoine Semenyo (Bournemouth) right footed shot from the right side of the box is saved."],
      [15, "Own Goal by Dan Burn (Newcastle United), AFC Bournemouth 1, Newcastle United 0.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 10, rule: ASSIST_RULE.ownGoal, settled: false });
  });

  test("S24.13: an opponent's mistake before the goal is an obvious no-assist, settled", () => {
    const read = assistMatch([[10, "Ollie Watkins", HOME], [20, "Jordan Pickford", AWAY]], ["Aston Villa", "Everton"], { minute: 77, playerId: 10 }, [
      [77, "Jordan Pickford (Everton) makes an error leading to a goal."],
      [77, "Goal! Aston Villa 1, Everton 0. Ollie Watkins (Aston Villa) right footed shot into an empty net.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.obviousNone, settled: true });
  });

  test("S24.25, S24.13: a free kick scored directly gives the fouled man it, settled (Nisbet's 12' for Aberdeen at Kilmarnock, 21 Nov 2026)", () => {
    const read = assistMatch([[20, "Kevin Nisbet", AWAY], [21, "Leighton Clarkson", AWAY], [10, "Robbie Deas", HOME]], ["Kilmarnock", "Aberdeen"], { minute: 12, playerId: 20, teamId: AWAY }, [
      [11, "Foul by Robbie Deas (Kilmarnock)."],
      [11, "Leighton Clarkson (Aberdeen) wins a free kick in the attacking half."],
      [12, "Goal! Kilmarnock 0, Aberdeen 1. Kevin Nisbet (Aberdeen) right footed shot from outside the box to the top left corner from a direct free kick.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 21, rule: ASSIST_RULE.freeKickWon, settled: true });
  });

  const HANDBALL_PENALTY: [number, string, boolean?][] = [
    [31, "Penalty conceded by James Garner (Everton) with a hand ball in the penalty area."],
    [33, "Goal! Arsenal 1, Everton 0. Bukayo Saka (Arsenal) converts the penalty with a left footed shot.", true],
  ];
  const penaltyAfter = (between: [number, string][]) =>
    assistMatch([[10, "Bukayo Saka", HOME], [11, "Kai Havertz", HOME], [20, "James Garner", AWAY]], ["Arsenal", "Everton"], { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 33, playerId: 10 }, [
      [30, "Attempt saved. Kai Havertz (Arsenal) left footed shot from the centre of the box is saved."],
      ...between,
      ...HANDBALL_PENALTY,
    ]);

  test.each([
    ["an offside", "Offside, Arsenal. Kai Havertz is caught offside."],
    ["a foul", "Foul by James Garner (Everton)."],
    ["a free kick", "Kai Havertz (Arsenal) wins a free kick in the attacking half."],
    ["the other side's shot", "Attempt missed. James Garner (Everton) right footed shot from outside the box misses to the left."],
  ])("S24.6, S24.14: a handball penalty never gives a shot from before %s; dubious (#4497)", (_stop, line) => {
    expect(only(penaltyAfter([[31, line]]))).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.6: the penalty's own handball, posted beside it, is no stop: the shot that hit the hand still gives it (#4497)", () => {
    expect(only(penaltyAfter([[31, "Hand ball by James Garner (Everton)."]]))).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.handball, settled: true });
  });

  test("S24.25, S24.14: a direct free kick for a handball never goes to the man fouled for an earlier one; dubious", () => {
    const read = assistMatch([[10, "Bukayo Saka", HOME], [11, "Kai Havertz", HOME], [20, "James Garner", AWAY]], ["Arsenal", "Everton"], { minute: 59, playerId: 10, info: "Free Kick" }, [
      [56, "Kai Havertz (Arsenal) wins a free kick in the attacking half."],
      [58, "Hand ball by James Garner (Everton)."],
      [59, "Goal! Arsenal 1, Everton 0. Bukayo Saka (Arsenal) left footed shot from outside the box to the top left corner from a direct free kick.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.3, S24.25: a free kick played short before the goal still follows the last pass", () => {
    const read = assistMatch([[20, "Kevin Nisbet", AWAY], [21, "Leighton Clarkson", AWAY], [22, "Jamie McGrath", AWAY]], ["Kilmarnock", "Aberdeen"], { minute: 12, playerId: 20, teamId: AWAY }, [
      [11, "Leighton Clarkson (Aberdeen) wins a free kick in the attacking half."],
      [12, "Goal! Kilmarnock 0, Aberdeen 1. Kevin Nisbet (Aberdeen) right footed shot from outside the box. Assisted by Jamie McGrath following a set piece situation.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 22, rule: ASSIST_RULE.lastPass, settled: false });
  });

  test("S24.25, S24.14: a direct free kick whose foul the commentary doesn't name is dubious", () => {
    const read = assistMatch([[20, "Kevin Nisbet", AWAY], [10, "Robbie Deas", HOME]], ["Kilmarnock", "Aberdeen"], { minute: 12, playerId: 20, teamId: AWAY }, [
      [11, "Foul by Robbie Deas (Kilmarnock)."],
      [12, "Goal! Kilmarnock 0, Aberdeen 1. Kevin Nisbet (Aberdeen) right footed shot from outside the box to the top left corner from a direct free kick.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.1: the same goal gets the same assist read twice: the rules hold no league's settings", () => {
    const read = () =>
      assistMatch([[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME]], ["Chelsea", "Fulham"], { minute: 61, playerId: 10 }, [
        [61, "Attempt saved. Alysson (Chelsea) right footed shot is saved."],
        [61, "Goal! Chelsea 1, Fulham 0. Nicolas Jackson (Chelsea) right footed shot.", true],
      ]);
    expect(blankGoalAssists(read())).toEqual(blankGoalAssists(read()));
  });
});

describe("names fold as nameWords folds them (#2827)", () => {
  test("S24.4: a side Sportmonks names with & is the side commentary names with \"and\"", () => {
    const read = assistMatch([[10, "Danny Welbeck", HOME], [11, "Kaoru Mitoma", HOME]], ["Brighton & Hove Albion", "Fulham"], { minute: 61, playerId: 10 }, [
      [60, "Attempt saved. Kaoru Mitoma (Brighton and Hove Albion) right footed shot from outside the box is saved."],
      [61, "Goal! Brighton and Hove Albion 1, Fulham 0. Danny Welbeck (Brighton and Hove Albion) right footed shot from very close range.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
  });

  test("S24.3: a surname whose apostrophe the commentary writes curly is still the man (O’Brien for O'Brien)", () => {
    const read = assistMatch([[10, "Ollie Watkins", HOME], [11, "Jake O'Brien", HOME]], ["Aston Villa", "Everton"], { minute: 40, playerId: 10 }, [
      [40, "Goal! Aston Villa 1, Everton 0. Ollie Watkins (Aston Villa) header. Assisted by Jake O’Brien with a cross.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.lastPass, settled: false });
  });

  test("S24.3: an apostrophe stays inside the surname, so O'Brien is never a Brien on his side", () => {
    const read = assistMatch([[10, "Ollie Watkins", HOME], [11, "Jake O'Brien", HOME], [12, "Sam Brien", HOME]], ["Aston Villa", "Everton"], { minute: 40, playerId: 10 }, [
      [40, "Goal! Aston Villa 1, Everton 0. Ollie Watkins (Aston Villa) header. Assisted by Jake O’Brien with a cross.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.lastPass, settled: false });
  });

  test("S24.3: a surname differing only by an apostrophe prefix is its own man, so Brien is never O'Brien on his side", () => {
    const read = assistMatch([[10, "Ollie Watkins", HOME], [11, "Jake O'Brien", HOME], [12, "Sam Brien", HOME]], ["Aston Villa", "Everton"], { minute: 40, playerId: 10 }, [
      [40, "Goal! Aston Villa 1, Everton 0. Ollie Watkins (Aston Villa) header. Assisted by Brien with a cross.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 12, rule: ASSIST_RULE.lastPass, settled: false });
  });

  test("S24.3: a surname with ß or æ is the man the commentary spells with ss or ae", () => {
    const read = assistMatch([[10, "Ollie Watkins", HOME], [11, "Pascal Groß", HOME], [12, "Mads Bækgaard", HOME]], ["Aston Villa", "Everton"], { minute: 40, playerId: 10 }, [
      [40, "Goal! Aston Villa 1, Everton 0. Ollie Watkins (Aston Villa) header. Assisted by Pascal Gross with a cross.", true],
      [50, "Goal! Aston Villa 2, Everton 0. Ollie Watkins (Aston Villa) header. Assisted by Mads Baekgaard with a cross.", true],
    ]);
    read.events = [...read.events, { ...read.events[0]!, id: GOAL_ID + 1, minute: 50 }];
    expect(blankGoalAssists(read).map((one) => one.assisterId)).toEqual([11, 12]);
  });
});
