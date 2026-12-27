import { describe, expect, test } from "vitest";
import { FEED_TYPE } from "../../../../convex/football/matches/commentary";
import { commentLines } from "../../../../convex/football/feed/sportmonksCommentLines";
import { firstNamed, looseAssister, looseLine, saysGoal } from "../../../../convex/football/feed/sportmonksLooseLines";

// Sportmonks' commentary in its loose words. Every line here is one it sent for a match of this season
// (read 23 Dec 2026), but where a test says otherwise; the two seasons before have looser words still,
// below. On that day the reader was tried on all 16,505 lines of the 157 matches so worded: it read all
// but 145, nearly all naming a man the trial's lists spelt another way or lacked, and none against the
// "Attempt saved", "blocked" or "missed" it opened with.

const NAMES = [
  "Kevin Schade", "Lewis Hall", "Kenny Tete", "Christos Tzolis", "Dominic Calvert-Lewin", "Ezri Konsa", "Gabriel Magalhães", "Rio Ngumoha", "Kai Havertz",
  "Bart Verbruggen", "Viktor Gyökeres", "Carl Rushworth", "Mateus Fernandes", "Pep Chavarría", "Levi Colwill", "Noni Madueke", "Amad Diallo", "Patrick Dorgu",
  "Harvey Barnes", "Dan Ndoye", "Neco Williams", "Andrew Robertson", "João Pedro", "Pedro Neto",
];
const lineup = new Map(NAMES.map((name, id) => [id, name]));
const calledBy = (id: number | null) => (id === null ? null : lineup.get(id)!);
const read = (text: string) => {
  const said = looseLine(text, lineup);
  return said === null || said === "told" ? said : { type: said.type, man: calledBy(said.man), assister: calledBy(said.assister) };
};

test.each<[string, string, string]>([
  ["Brentford is awarded a penalty after Kevin Schade is fouled in the penalty area.", FEED_TYPE.penaltyWon, "Kevin Schade"],
  ["Lewis Hall of Newcastle United concedes a penalty after a foul in the penalty area.", FEED_TYPE.penaltyLost, "Lewis Hall"],
  ["Christos Tzolis from Arsenal wins a free kick in the attacking half.", FEED_TYPE.freeKickWon, "Christos Tzolis"],
  ["Pep Chavarría from Chelsea is awarded a free kick in the defensive half.", FEED_TYPE.freeKickWon, "Pep Chavarría"],
  ["Foul by Dominic Calvert-Lewin of Leeds United.", FEED_TYPE.freeKickLost, "Dominic Calvert-Lewin"],
  ["Foul committed by Lewis Hall of Newcastle United.", FEED_TYPE.freeKickLost, "Lewis Hall"],
  ["Levi Colwill from Chelsea commits a foul.", FEED_TYPE.freeKickLost, "Levi Colwill"],
  ["Brighton and Hove Albion win a corner after Gabriel Magalhães concedes.", FEED_TYPE.corner, "Gabriel Magalhães"],
  ["Liverpool is called offside as Rio Ngumoha is caught in an offside position.", FEED_TYPE.offside, "Rio Ngumoha"],
  ["Offside for Arsenal. Kai Havertz is caught offside.", FEED_TYPE.offside, "Kai Havertz"],
])("%s", (text, type, man) => {
  expect(read(text)).toEqual({ type, man, assister: null });
});

test("a penalty given away says whether it was a handball", () => {
  expect(looseLine("Kenny Tete of Fulham concedes a penalty for a handball in the penalty area.", lineup)).toMatchObject({ type: FEED_TYPE.penaltyLost, handball: true });
  expect(looseLine("Ezri Konsa of Arsenal concedes a penalty after committing a foul in the penalty area.", lineup)).toMatchObject({ type: FEED_TYPE.penaltyLost, handball: false });
});

describe("a shot gives its shooter and who set it up, never the keeper", () => {
  test.each<[string, string, string, string | null]>([
    ["Attempt saved. Kai Havertz from Arsenal has his right-footed shot from the center of the box saved in the bottom left corner by Bart Verbruggen of Brighton and Hove Albion. The shot was assisted by Viktor Gyökeres with a through ball.", FEED_TYPE.attemptSaved, "Kai Havertz", "Viktor Gyökeres"],
    ["Attempt saved. Carl Rushworth from Coventry City saves a right-footed shot from outside the box by Mateus Fernandes of Tottenham Hotspur, which was aimed at the center of the goal.", FEED_TYPE.attemptSaved, "Mateus Fernandes", null],
    ["Levi Colwill's right-footed shot from outside the box is blocked. Pep Chavarría provided the assist.", FEED_TYPE.attemptBlocked, "Levi Colwill", "Pep Chavarría"],
    ["Viktor Gyökeres from Arsenal hits the right post with a header from the center of the box, assisted by Noni Madueke's cross.", FEED_TYPE.post, "Viktor Gyökeres", "Noni Madueke"],
    ["Attempt missed. Patrick Dorgu of Manchester United heads the ball from the left side of the six-yard box, but it goes just to the left. Amad Diallo provided the assist with a cross.", FEED_TYPE.miss, "Patrick Dorgu", "Amad Diallo"],
    ["Dan Ndoye from Nottingham Forest misses a close-range header to the left after receiving a cross from Neco Williams following a corner.", FEED_TYPE.miss, "Dan Ndoye", "Neco Williams"],
  ])("%s", (text, type, man, assister) => {
    expect(read(text)).toEqual({ type, man, assister });
  });

  test("a shooter no lineup names is left out, never taken for the man who set him up", () => {
    expect(read("Yehor Yarmoliuk's left-footed shot from outside the box is blocked. Harvey Barnes provided the assist.")).toBeNull();
  });
});

test.each([
  "First half begins.",
  "Goal overturned by VAR: Kai Havertz scores for Arsenal, but the goal is disallowed after a VAR review.",
  "VAR decision results in a penalty for Leeds United.",
  "Lewis Hall of Newcastle United receives a yellow card for a bad foul.",
  "The match ends in a 1-1 draw between Arsenal and Chelsea.",
])("told elsewhere: %s", (text) => {
  expect(read(text)).toBe("told");
});

test.each<[string, string]>([
  ["The second half begins with the score at Arsenal 0, Chelsea 0.", FEED_TYPE.start],
  ["The first half ends with Arsenal and Chelsea tied at 0-0.", FEED_TYPE.end1],
  ["The fourth official has indicated there will be 4 minutes of added time.", FEED_TYPE.addedTime],
  ["The match is delayed due to an injury to Lewis Hall from Newcastle United.", FEED_TYPE.startDelay],
  ["Delay is over, and they are ready to continue.", FEED_TYPE.endDelay],
])("about no one: %s", (text, type) => {
  expect(read(text)).toEqual({ type, man: null, assister: null });
});

describe("a man is found by his lineup name", () => {
  test("with another first name of the same letter, where one man has the surname", () => {
    expect(read("Andy Robertson from Tottenham Hotspur commits a foul.")).toMatchObject({ man: "Andrew Robertson" });
    const two = new Map([[1, "Andrew Robertson"], [2, "Alan Robertson"]]);
    expect(looseLine("Andy Robertson from Tottenham Hotspur commits a foul.", two)).toBeNull();
  });

  // Naderi for Rangers and Borchgrevink for Dundee, this season (read 26 Dec 2026, #4061).
  test("S24.3: with a middle name his lineup name leaves out, where one man's first and last words are those", () => {
    const men = new Map([[1, "Ryan Naderi"], [2, "Christian Borchgrevink"], [3, "Andrew Robertson"], [4, "Kai Havertz"]]);
    expect(firstNamed("Ryan Don Naderi from Rangers commits a foul.", men)).toBe(1);
    expect(firstNamed("Christian Dahle Borchgrevink's right-footed shot from outside the box is saved.", men)).toBe(2);
    expect(firstNamed("Andy Robertson Kai Havertz commits a foul.", men)).toBe(3);
    // The next man's first word is never taken for a middle name, so he is still found by his own.
    expect(firstNamed("Kai Havertz Andy Robertson commits a foul.", new Map([[3, "Andrew Robertson"]]))).toBe(3);
    expect(firstNamed("Ryan Don Naderi from Rangers commits a foul.", new Map([[1, "Ryan Naderi"], [2, "Ryan Dean Naderi"]]))).toBeNull();
  });

  test("never by part of another's, nor where two share it", () => {
    expect(firstNamed("João Pedro from Chelsea commits a foul.", new Map([[1, "Pedro"], [2, "João Pedro"]]))).toBe(2);
    expect(firstNamed("João Pedro from Chelsea commits a foul.", new Map([[1, "João Pedro"], [2, "João Pedro"]]))).toBeNull();
  });
});

test("who set it up is none where a line names no one", () => {
  expect(looseAssister("Kai Havertz's right-footed shot from outside the box is blocked.", lineup)).toBeNull();
});

test("the match page's lines come out in our own words, an unknown one handed back", () => {
  const comment = (id: number, text: string) => ({ id, comment: text, minute: 30, extraMinute: null, isGoal: false, order: id });
  const { lines, unread } = commentLines(
    [comment(1, "Levi Colwill's right-footed shot from outside the box is blocked. Pep Chavarría provided the assist."), comment(2, "Foul by Lewis Hall of Newcastle United."), comment(3, "The crowd are on their feet.")],
    lineup,
  );
  expect(lines.map(({ text }) => text)).toEqual(["30' SHOT Levi Colwill, blocked", "30' Foul Lewis Hall"]);
  expect(unread).toEqual(["The crowd are on their feet."]);
});

// 2024/25 and 2025/26, loaded the same day, left 15,310 lines unread by the words above. With these,
// a trial on them left 795, nearly all naming a man its lists spelt another way.
describe("the looser words of the two seasons before", () => {
  const OLDER = new Map([...lineup, [101, "Yehor Yarmoliuk"], [102, "Ethan Ampadu"], [103, "Danny Welbeck"], [104, "Ferdi Kadıoğlu"], [105, "Kevin Danso"], [106, "Alexander Isak"], [107, "Djed Spence"], [108, "Mateus Mané"], [109, "Bernd Leno"], [110, "Zian Flemming"], [111, "Rúben Dias"], [112, "Savinho"], [113, "Jarrod Bowen"]]);
  const older = (text: string) => {
    const said = looseLine(text, OLDER);
    return said === null || said === "told" ? said : [said.type, said.man === null ? null : OLDER.get(said.man), said.assister === null ? null : OLDER.get(said.assister)];
  };

  test.each<[string, [string, string | null, string | null]]>([
    ["Corner awarded to Chelsea after Yehor Yarmoliuk allowed the ball to go out.", [FEED_TYPE.corner, "Yehor Yarmoliuk", null]],
    ["Corner kick awarded to Crystal Palace. The opportunity arises due to a deflection off Dan Ndoye.", [FEED_TYPE.corner, "Dan Ndoye", null]],
    ["Danny Welbeck from Brighton and Hove Albion has secured a free kick on the offensive end.", [FEED_TYPE.freeKickWon, "Danny Welbeck", null]],
    ["Kevin Danso of Tottenham Hotspur is fouled.", [FEED_TYPE.freeKickWon, "Kevin Danso", null]],
    ["Fouled by Ferdi Kadioglu - Brighton & Hove Albion.", [FEED_TYPE.freeKickLost, "Ferdi Kadıoğlu", null]],
    ["Ethan Ampadu of Leeds United has given away a penalty due to a handball in the box.", [FEED_TYPE.penaltyLost, "Ethan Ampadu", null]],
    ["Opportunity squandered. Rúben Dias of Manchester City attempted a header from the middle of the box but didn't succeed. Savinho provided the assist with a cross following a corner kick.", [FEED_TYPE.miss, "Rúben Dias", "Savinho"]],
    ["Attempt thwarted. Djed Spence of Tottenham Hotspur's right-footed shot from beyond the box is intercepted. The assist came from Jarrod Bowen with a cross.", [FEED_TYPE.attemptBlocked, "Djed Spence", "Jarrod Bowen"]],
    ["Another offensive move. Alexander Isak of Newcastle United takes a shot with his right foot from the right side of the penalty area, but the goalkeeper makes a save in the middle of the goal.", [FEED_TYPE.attemptSaved, "Alexander Isak", null]],
    ["Another offensive push! Zian Flemming from Burnley rises to head the ball from the middle of the box, but Bernd Leno, the Fulham goalkeeper, makes a great save right in the center of the goal.", [FEED_TYPE.attemptSaved, "Zian Flemming", null]],
    ["Match halted due to an injury to Danny Welbeck from Brighton and Hove Albion.", [FEED_TYPE.startDelay, null, null]],
    ["The pause has ended. They are set to resume play.", [FEED_TYPE.endDelay, null, null]],
    ["The fourth referee has declared an additional four minutes of playtime.", [FEED_TYPE.addedTime, null, null]],
  ])("%s", (text, said) => {
    expect(older(text)).toEqual(said);
  });

  test.each(["The opening half is underway...", "Player switch - Leicester City. Danny Welbeck is being replaced by Dan Ndoye.", "Mateus Mane scores with a right-footed shot."])("told elsewhere: %s", (text) => {
    expect(older(text)).toBe("told");
  });
});

test("a line says a goal only where one was scored", () => {
  expect(["Bryan Mbeumo scores with a left-footed shot.", "Score! West Ham United 2, Arsenal 5. Bukayo Saka of Arsenal successfully scores from the penalty spot."].map(saysGoal)).toEqual([true, true]);
  expect(
    [
      "Opportunity squandered. Raúl Jiménez of Fulham nearly scores with a right-footed shot from the middle of the penalty area.",
      "Goal overturned by VAR: Kai Havertz scores for Arsenal, but the goal is disallowed after a VAR review.",
      "The game concludes with a final score of Brentford 2, Chelsea 2.",
    ].map(saysGoal),
  ).toEqual([false, false, false]);
});
