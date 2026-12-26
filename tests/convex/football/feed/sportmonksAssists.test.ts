// The assist rules for a goal Sportmonks sends with no assister (#2811, spec/24), one example a rule,
// each from the back-test of 28 Nov 2026 where one fits: the goal and the commentary lines around it
// as Sportmonks' `comments` words them (Opta's lines), and what the rules give.

import { describe, expect, test } from "vitest";
import type { AssistMatchRead } from "../../../../convex/football/feed/sportmonksAssistReader";
import { assistsToAdd, blankGoalAssists, settledByStats } from "../../../../convex/football/feed/sportmonksAssists";
import { ASSIST_RULE } from "../../../../convex/football/feed/sportmonksAssistRule";
import { SM_EVENT_TYPE, VAR_PENALTY_GIVEN } from "../../../../convex/football/feed/sportmonksIds";
import { mapSportmonksMatch, type SportmonksComment, type SportmonksEvent, type SportmonksMan } from "../../../../convex/football/feed/sportmonksMatch";
import { SPORTMONKS_STAT_IDS } from "../../../../convex/football/feed/sportmonksStats";
import { SM, sportmonksLiveRead } from "../../../support/recorded/sportmonks.payloads";
import { liveFixturesUrl } from "../../../../convex/football/feed/sportmonksUrls";

const HOME = 1;
const AWAY = 2;
const GOAL_ID = 900;

/** The men of an example: a name, his side, and his assists stat where he has one. */
type Man = [id: number, name: string, side: number, assists?: number];

function match(men: Man[], teams: [string, string], goal: Partial<SportmonksEvent>, lines: [minute: number, text: string, goal?: boolean, id?: number][]): AssistMatchRead {
  const comments = lines.map(([minute, comment, isGoal, id], order): SportmonksComment => ({ id: id ?? 1000 + order, comment, minute, extraMinute: null, isGoal: isGoal === true, order }));
  return {
    events: [{ id: GOAL_ID, typeId: SM_EVENT_TYPE.goal, minute: 0, extraMinute: null, teamId: HOME, playerId: null, relatedPlayerId: null, result: "1-0", info: null, addition: null, ...goal }],
    comments,
    men: men.map(([playerId, , teamId, assists]): SportmonksMan => ({
      playerId,
      teamId,
      started: true,
      formationField: null,
      formationPosition: null,
      stats: assists === undefined ? [] : [{ typeId: SPORTMONKS_STAT_IDS.assists, value: assists }],
    })),
    nameById: new Map(men.map(([id, name]) => [id, name])),
    teamNameById: new Map([[HOME, teams[0]], [AWAY, teams[1]]]),
  };
}

const only = (read: AssistMatchRead) => {
  const [one, ...rest] = blankGoalAssists(read);
  expect(rest).toEqual([]);
  return one;
};

describe("spec/24's assist rules, one example each", () => {
  test("S24.2: a goal with an official assist keeps it, and the rules leave it alone", () => {
    const read = match([[10, "Kyogo Furuhashi", HOME], [11, "Luke McCowan", HOME]], ["Celtic", "Rangers"], { minute: 12, playerId: 10, relatedPlayerId: 11 }, [
      [12, "Goal! Celtic 1, Rangers 0. Kyogo Furuhashi (Celtic) right footed shot from the centre of the box.", true],
    ]);
    expect(blankGoalAssists(read)).toEqual([]);
  });

  test("S24.2: a man whose stats carry an assist no goal names is the blank goal's assister (Gvardiol, gameweek 4)", () => {
    const read = match([[10, "Erling Haaland", HOME], [11, "Josko Gvardiol", HOME, 1]], ["Manchester City", "Wolves"], { minute: 30, playerId: 10 }, [
      [30, "Goal! Manchester City 1, Wolves 0. Erling Haaland (Manchester City) header from very close range.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.statsAssist, settled: true });
  });

  test("S24.3, S24.7: the goal line's last pass gets it, a small deflection off an opponent kept; dubious (S24.14)", () => {
    const read = match([[10, "Bukayo Saka", HOME], [11, "Martin Ødegaard", HOME], [20, "Reece James", AWAY]], ["Arsenal", "Chelsea"], { minute: 40, playerId: 10 }, [
      [40, "Goal! Arsenal 1, Chelsea 0. Bukayo Saka (Arsenal) left footed shot, deflected. Assisted by Martin Odegaard with a through ball.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.lastPass, settled: false });
  });

  test("S24.4: a team-mate's saved shot scored on the rebound gives the shooter it (Jackson after Alysson, gameweek 10)", () => {
    const read = match([[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME]], ["Chelsea", "Fulham"], { minute: 61, playerId: 10 }, [
      [60, "Attempt saved. Alysson (Chelsea) right footed shot from outside the box is saved in the centre of the goal."],
      [61, "Goal! Chelsea 1, Fulham 0. Nicolas Jackson (Chelsea) right footed shot from very close range to the bottom left corner.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
  });

  test("S24.4: a shot a later corner followed is skipped", () => {
    const read = match([[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME]], ["Chelsea", "Fulham"], { minute: 61, playerId: 10 }, [
      [60, "Attempt blocked. Alysson (Chelsea) right footed shot from outside the box is blocked."],
      [60, "Corner, Chelsea. Conceded by Calvin Bassey."],
      [61, "Goal! Chelsea 1, Fulham 0. Nicolas Jackson (Chelsea) header from very close range.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.4: a team-mate's miss posted straight after the goal line counts as the rebound shot (Barnes for Ramsey 88', gameweek 3)", () => {
    const read = match([[10, "Jacob Ramsey", HOME], [11, "Harvey Barnes", HOME]], ["Newcastle United", "Leeds United"], { minute: 88, playerId: 10 }, [
      [88, "Goal! Newcastle United 2, Leeds United 1. Jacob Ramsey (Newcastle United) left footed shot from the centre of the box.", true],
      [88, "Attempt missed. Harvey Barnes (Newcastle) right footed shot from the left side of the box."],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
  });

  describe("a scramble Sportmonks posts under its goal line (S24.4, S24.8)", () => {
    test("goes to the last shot of it (Solanke, not Kudus, for Maddison, Spurs v Bournemouth, 26 Dec 2026)", () => {
      const read = match([[10, "James Maddison", HOME], [11, "Mohammed Kudus", HOME], [12, "Dominic Solanke", HOME], [20, "Pedro Porro", HOME]], ["Tottenham Hotspur", "AFC Bournemouth"], { minute: 12, playerId: 10 }, [
        [11, "Bournemouth wins a corner after Pedro Porro concedes.", false, 566],
        [12, "Goal! Tottenham Hotspur lead Bournemouth 1-0. James Maddison scores for Tottenham Hotspur with a right-footed shot from the center of the box into the bottom right corner.", true, 614],
        [12, "Attempt blocked. Mohammed Kudus from Tottenham Hotspur has a left-footed shot from outside the box that is blocked.", false, 615],
        [12, "Dominic Solanke's right-footed shot from the center of the box is blocked.", false, 620],
        [14, "Pedro Porro of Tottenham Hotspur commits a foul.", false, 660],
      ]);
      expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 12, rule: ASSIST_RULE.rebound, settled: false });
    });

    test("leaves out a shot posted with the next minute's lines, which came after the goal (Mbeumo, not Mainoo, for Fernandes, gameweek 2)", () => {
      const read = match([[10, "Bruno Fernandes", HOME], [11, "Bryan Mbeumo", HOME], [12, "Kobbie Mainoo", HOME]], ["Manchester United", "Ipswich Town"], { minute: 68, playerId: 10 }, [
        [68, "Goal! Bruno Fernandes scores for Manchester United with a right-footed shot from the center of the box into the bottom right corner.", true, 545],
        [68, "Attempt blocked. Bryan Mbeumo from Manchester United has a left-footed shot from the center of the box that is blocked.", false, 547],
        [68, "Kobbie Mainoo from Manchester United has a right-footed shot from outside the box, but it is blocked.", false, 581],
        [69, "Attempt missed. Bruno Fernandes from Manchester United takes a right-footed shot from over 35 yards.", false, 582],
      ]);
      expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
    });

    const scramble = (...under: string[]) =>
      only(match([[10, "Kevin Nisbet", HOME], [11, "Findlay Marshall", HOME]], ["Aberdeen", "Dundee"], { minute: 51, playerId: 10 }, [[51, "Goal! Kevin Nisbet scores, making it 2-0.", true], ...under.map((text): [number, string] => [51, text])]));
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

    test("wins over a shot from the minute before", () => {
      const read = match([[10, "Nicolas Raskin", HOME], [11, "Djeidi Gassama", HOME], [12, "Ryan Naderi", HOME]], ["Rangers", "Dundee United"], { minute: 41, playerId: 10 }, [
        [40, "Djeidi Gassama takes a right-footed shot, but it is blocked."],
        [41, "Goal! Nicolas Raskin scores to make it 1-0.", true],
        [41, "Ryan Naderi takes a shot with his right foot, but it's blocked."],
        [41, "Nicolas Raskin takes a shot with his right foot and scores."],
      ]);
      expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 12, rule: ASSIST_RULE.rebound, settled: false });
    });
  });

  test("S24.5, S24.13: a penalty the fouled man won gives him it, settled", () => {
    const read = match([[10, "Cole Palmer", HOME], [11, "Pedro Neto", HOME]], ["Chelsea", "Brentford"], { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 70, playerId: 10 }, [
      [68, "Penalty Chelsea. Pedro Neto draws a foul in the penalty area."],
      [70, "Goal! Chelsea 1, Brentford 0. Cole Palmer (Chelsea) converts the penalty with a left footed shot.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.penaltyWon, settled: true });
  });

  test("S24.6, S24.13: a handball penalty gives the man whose shot hit the hand it (O'Nien's handball, gameweek 9)", () => {
    const read = match([[10, "Bruno Fernandes", HOME], [11, "Amad Diallo", HOME], [20, "Luke O'Nien", AWAY]], ["Manchester United", "Sunderland"], { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 33, playerId: 10 }, [
      [31, "Attempt blocked. Amad Diallo (Manchester United) left footed shot from the right side of the box is blocked."],
      [31, "Penalty conceded by Luke O'Nien (Sunderland) with a hand ball in the penalty area."],
      [33, "Goal! Manchester United 1, Sunderland 0. Bruno Fernandes (Manchester United) converts the penalty with a right footed shot.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.handball, settled: true });
  });

  test("S24.10: a man who wins a penalty and takes it himself gets no assist, settled", () => {
    const read = match([[10, "Mohamed Salah", HOME]], ["Liverpool", "Everton"], { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 50, playerId: 10 }, [
      [49, "Penalty Liverpool. Mohamed Salah draws a foul in the penalty area."],
      [50, "Goal! Liverpool 1, Everton 0. Mohamed Salah (Liverpool) converts the penalty with a left footed shot.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.takerWonIt, settled: true });
  });

  test("S24.14: a penalty the commentary doesn't name the winner of is dubious", () => {
    const read = match([[10, "Mohamed Salah", HOME]], ["Liverpool", "Everton"], { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 50, playerId: 10 }, [
      [50, "Goal! Liverpool 1, Everton 0. Mohamed Salah (Liverpool) converts the penalty with a left footed shot.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.8: the scorer's own first chance saved gives whoever set it up it (George for Barry, Everton v Coventry, gameweek 10)", () => {
    const read = match([[10, "Thierno Barry", HOME], [11, "Tyler George", HOME]], ["Everton", "Coventry City"], { minute: 22, playerId: 10 }, [
      [22, "Attempt saved. Thierno Barry (Everton) header from the centre of the box is saved. Assisted by Tyler George with a cross."],
      [22, "Goal! Everton 1, Coventry City 0. Thierno Barry (Everton) right footed shot from very close range.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.firstChance, settled: false });
  });

  test("S24.9: a long ball an opponent flicks on to the scorer gives no assist (Füllkrug's 90+2', Bremen v Gladbach); a dubious goal (S24.12, S24.14)", () => {
    const read = match([[10, "Niclas Füllkrug", HOME], [20, "Nico Elvedi", AWAY]], ["Werder Bremen", "Borussia Mönchengladbach"], { minute: 92, playerId: 10 }, [
      [92, "Goal! Werder Bremen 2, Borussia Mönchengladbach 1. Niclas Füllkrug (Werder Bremen) right footed shot from the centre of the box.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.11: a team-mate's shot turned in as an own goal gives the shooter it; dubious (S24.14)", () => {
    const read = match([[10, "Antoine Semenyo", HOME], [20, "Dan Burn", AWAY]], ["AFC Bournemouth", "Newcastle United"], { typeId: SM_EVENT_TYPE.ownGoal, minute: 15, playerId: 20, teamId: AWAY }, [
      [15, "Attempt saved. Antoine Semenyo (Bournemouth) right footed shot from the right side of the box is saved."],
      [15, "Own Goal by Dan Burn (Newcastle United), AFC Bournemouth 1, Newcastle United 0.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 10, rule: ASSIST_RULE.ownGoal, settled: false });
  });

  test("S24.13: an opponent's mistake before the goal is an obvious no-assist, settled", () => {
    const read = match([[10, "Ollie Watkins", HOME], [20, "Jordan Pickford", AWAY]], ["Aston Villa", "Everton"], { minute: 77, playerId: 10 }, [
      [77, "Jordan Pickford (Everton) makes an error leading to a goal."],
      [77, "Goal! Aston Villa 1, Everton 0. Ollie Watkins (Aston Villa) right footed shot into an empty net.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.obviousNone, settled: true });
  });

  test("S24.25, S24.13: a free kick scored directly gives the fouled man it, settled (Nisbet's 12' for Aberdeen at Kilmarnock, 21 Nov 2026)", () => {
    const read = match([[20, "Kevin Nisbet", AWAY], [21, "Leighton Clarkson", AWAY], [10, "Robbie Deas", HOME]], ["Kilmarnock", "Aberdeen"], { minute: 12, playerId: 20, teamId: AWAY }, [
      [11, "Foul by Robbie Deas (Kilmarnock)."],
      [11, "Leighton Clarkson (Aberdeen) wins a free kick in the attacking half."],
      [12, "Goal! Kilmarnock 0, Aberdeen 1. Kevin Nisbet (Aberdeen) right footed shot from outside the box to the top left corner from a direct free kick.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 21, rule: ASSIST_RULE.freeKickWon, settled: true });
  });

  test("S24.3, S24.25: a free kick played short before the goal still follows the last pass", () => {
    const read = match([[20, "Kevin Nisbet", AWAY], [21, "Leighton Clarkson", AWAY], [22, "Jamie McGrath", AWAY]], ["Kilmarnock", "Aberdeen"], { minute: 12, playerId: 20, teamId: AWAY }, [
      [11, "Leighton Clarkson (Aberdeen) wins a free kick in the attacking half."],
      [12, "Goal! Kilmarnock 0, Aberdeen 1. Kevin Nisbet (Aberdeen) right footed shot from outside the box. Assisted by Jamie McGrath following a set piece situation.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 22, rule: ASSIST_RULE.lastPass, settled: false });
  });

  test("S24.25, S24.14: a direct free kick whose foul the commentary doesn't name is dubious", () => {
    const read = match([[20, "Kevin Nisbet", AWAY], [10, "Robbie Deas", HOME]], ["Kilmarnock", "Aberdeen"], { minute: 12, playerId: 20, teamId: AWAY }, [
      [11, "Foul by Robbie Deas (Kilmarnock)."],
      [12, "Goal! Kilmarnock 0, Aberdeen 1. Kevin Nisbet (Aberdeen) right footed shot from outside the box to the top left corner from a direct free kick.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.1: the same goal gets the same assist read twice: the rules hold no league's settings", () => {
    const read = () =>
      match([[10, "Nicolas Jackson", HOME], [11, "Alysson", HOME]], ["Chelsea", "Fulham"], { minute: 61, playerId: 10 }, [
        [61, "Attempt saved. Alysson (Chelsea) right footed shot is saved."],
        [61, "Goal! Chelsea 1, Fulham 0. Nicolas Jackson (Chelsea) right footed shot.", true],
      ]);
    expect(blankGoalAssists(read())).toEqual(blankGoalAssists(read()));
  });
});

describe("names fold as nameWords folds them (#2827)", () => {
  test("S24.4: a side Sportmonks names with & is the side commentary names with \"and\"", () => {
    const read = match([[10, "Danny Welbeck", HOME], [11, "Kaoru Mitoma", HOME]], ["Brighton & Hove Albion", "Fulham"], { minute: 61, playerId: 10 }, [
      [60, "Attempt saved. Kaoru Mitoma (Brighton and Hove Albion) right footed shot from outside the box is saved."],
      [61, "Goal! Brighton and Hove Albion 1, Fulham 0. Danny Welbeck (Brighton and Hove Albion) right footed shot from very close range.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false });
  });

  test("S24.3: a surname whose apostrophe the commentary writes curly is still the man (O’Brien for O'Brien)", () => {
    const read = match([[10, "Ollie Watkins", HOME], [11, "Jake O'Brien", HOME]], ["Aston Villa", "Everton"], { minute: 40, playerId: 10 }, [
      [40, "Goal! Aston Villa 1, Everton 0. Ollie Watkins (Aston Villa) header. Assisted by Jake O’Brien with a cross.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.lastPass, settled: false });
  });

  test("S24.3: an apostrophe stays inside the surname, so O'Brien is never a Brien on his side", () => {
    const read = match([[10, "Ollie Watkins", HOME], [11, "Jake O'Brien", HOME], [12, "Sam Brien", HOME]], ["Aston Villa", "Everton"], { minute: 40, playerId: 10 }, [
      [40, "Goal! Aston Villa 1, Everton 0. Ollie Watkins (Aston Villa) header. Assisted by Jake O’Brien with a cross.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.lastPass, settled: false });
  });

  test("S24.3: a surname differing only by an apostrophe prefix is its own man, so Brien is never O'Brien on his side", () => {
    const read = match([[10, "Ollie Watkins", HOME], [11, "Jake O'Brien", HOME], [12, "Sam Brien", HOME]], ["Aston Villa", "Everton"], { minute: 40, playerId: 10 }, [
      [40, "Goal! Aston Villa 1, Everton 0. Ollie Watkins (Aston Villa) header. Assisted by Brien with a cross.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 12, rule: ASSIST_RULE.lastPass, settled: false });
  });

  test("S24.3: a surname with ß or æ is the man the commentary spells with ss or ae", () => {
    const read = match([[10, "Ollie Watkins", HOME], [11, "Pascal Groß", HOME], [12, "Mads Bækgaard", HOME]], ["Aston Villa", "Everton"], { minute: 40, playerId: 10 }, [
      [40, "Goal! Aston Villa 1, Everton 0. Ollie Watkins (Aston Villa) header. Assisted by Pascal Gross with a cross.", true],
      [50, "Goal! Aston Villa 2, Everton 0. Ollie Watkins (Aston Villa) header. Assisted by Mads Baekgaard with a cross.", true],
    ]);
    read.events = [...read.events, { ...read.events[0]!, id: GOAL_ID + 1, minute: 50 }];
    expect(blankGoalAssists(read).map((one) => one.assisterId)).toEqual([11, 12]);
  });
});

/** Two Chelsea goals sent with no assister, Alysson's saved shot scored on the rebound in each named minute,
 *  the men's assists as his side's stats have them. */
function chelseaGoals(men: Man[], reboundAt: number[]): AssistMatchRead {
  const read = match(men, ["Chelsea", "Fulham"], { minute: 20, playerId: 10 }, [20, 61].flatMap((minute): [number, string, boolean?][] => [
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
    const read = match([[10, "Erling Haaland", HOME], [11, "Josko Gvardiol", HOME, 1]], ["Manchester City", "Wolves"], { minute: 30, playerId: 10 }, []);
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

// Sportmonks' loose words, since December 2026: each line about a shot or a foul is one it sent this
// season (read 23 Dec 2026), the men's names as sent; the goal's own line is made up.
describe("the same rules read in Sportmonks' loose words", () => {
  const PENALTY = { typeId: SM_EVENT_TYPE.penaltyGoal, minute: 70, playerId: 10 };

  test("S24.5: the man fouled for a penalty gets it, settled, and the line on who gave it away changes nothing", () => {
    const read = match([[10, "Igor Thiago", HOME], [11, "Kevin Schade", HOME], [20, "Lewis Hall", AWAY]], ["Brentford", "Newcastle United"], PENALTY, [
      [68, "Brentford is awarded a penalty after Kevin Schade is fouled in the penalty area."],
      [68, "Lewis Hall of Newcastle United concedes a penalty after a foul in the penalty area."],
      [70, "Igor Thiago scores from the penalty spot for Brentford.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.penaltyWon, settled: true });
  });

  test("S24.10: the taker who was fouled himself gets none, settled", () => {
    const read = match([[10, "Bukayo Saka", HOME]], ["Arsenal", "Sunderland"], PENALTY, [
      [68, "Penalty awarded to Arsenal. Bukayo Saka is fouled in the penalty area."],
      [70, "Bukayo Saka scores from the penalty spot for Arsenal.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.takerWonIt, settled: true });
  });

  test("S24.6: a handball penalty gives it to the man whose shot hit the hand", () => {
    const read = match([[10, "Cole Palmer", HOME], [11, "Pep Chavarría", HOME], [20, "Kenny Tete", AWAY]], ["Chelsea", "Fulham"], PENALTY, [
      [68, "Pep Chavarría's right-footed shot from outside the box is blocked."],
      [68, "Kenny Tete of Fulham concedes a penalty for a handball in the penalty area."],
      [70, "Cole Palmer scores from the penalty spot for Chelsea.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.handball, settled: true });
  });

  test("S24.5: the other side's penalty is never this goal's", () => {
    const read = match([[10, "Igor Thiago", HOME], [20, "Jacob Murphy", AWAY]], ["Brentford", "Newcastle United"], PENALTY, [
      [68, "Penalty awarded to Newcastle United as Jacob Murphy is fouled in the penalty area."],
      [70, "Igor Thiago scores from the penalty spot for Brentford.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: null, rule: ASSIST_RULE.none, settled: false });
  });

  test("S24.25: a goal sent as a free kick goes to the man who won it, whatever its line says", () => {
    const read = match([[10, "Declan Rice", HOME], [11, "Christos Tzolis", HOME]], ["Arsenal", "Chelsea"], { minute: 30, playerId: 10, info: "Free Kick" }, [
      [28, "Christos Tzolis from Arsenal wins a free kick in the attacking half."],
      [30, "Declan Rice scores for Arsenal.", true],
    ]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.freeKickWon, settled: true });
  });

  const MEN: Man[] = [[10, "Viktor Gyökeres", HOME], [11, "Kai Havertz", HOME], [12, "Noni Madueke", HOME], [20, "Bart Verbruggen", AWAY]];
  const SAVED = "Attempt saved. Kai Havertz from Arsenal has his right-footed shot from the center of the box saved in the bottom left corner by Bart Verbruggen of Brighton and Hove Albion. The shot was assisted by Viktor Gyökeres with a through ball.";
  const rebound = (goal: number, ...between: string[]) =>
    only(match(MEN, ["Arsenal", "Brighton & Hove Albion"], { minute: 61, playerId: goal }, [[60, SAVED], ...between.map((text): [number, string] => [60, text]), [61, "A goal for Arsenal.", true]]));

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
    const read = match([[10, "Bruno Fernandes", HOME], [11, "Amad Diallo", HOME], [20, "Yerson Mosquera", AWAY]], ["Manchester United", "Wolverhampton Wanderers"], PENALTY, [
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
      const read = match(MEN_HERE, ["Newcastle United", "Nottingham Forest"], PENALTY, [...lines, [70, "Alexander Isak scores from the penalty spot for Newcastle United.", true]]);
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
    const goalAt = (minute: number) => only(match(MEN, ["Arsenal", "Brighton & Hove Albion"], { minute: 61, playerId: 10 }, [[minute, SAVED], [minute, "Viktor Gyokeres scores with a header."]]));
    const rebounded = { eventId: GOAL_ID, assisterId: 11, rule: ASSIST_RULE.rebound, settled: false };
    expect([goalAt(61), goalAt(60), goalAt(62)]).toEqual([rebounded, rebounded, rebounded]);
    expect(goalAt(58)).toMatchObject({ assisterId: null, rule: ASSIST_RULE.none });
  });

  test("S24.3: a goal line that names who set it up gives him it", () => {
    const read = match(MEN, ["Arsenal", "Brighton & Hove Albion"], { minute: 61, playerId: 10 }, [[61, "Viktor Gyökeres scores for Arsenal. Noni Madueke provided the assist.", true]]);
    expect(only(read)).toEqual({ eventId: GOAL_ID, assisterId: 12, rule: ASSIST_RULE.lastPass, settled: false });
  });
});
