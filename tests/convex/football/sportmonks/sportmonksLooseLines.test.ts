import { describe, expect, test } from "vitest";
import { FEED_TYPE } from "../../../../convex/football/commentary";
import { commentLines } from "../../../../convex/football/sportmonks/sportmonksCommentLines";
import { firstNamed, looseAssister, looseLine } from "../../../../convex/football/sportmonks/sportmonksLooseLines";

// Sportmonks' commentary in its loose words. Every line here is one it sent for a match of this season
// (read 23 Dec 2026), but where a test says otherwise. On that day the reader was tried on all 16,505
// lines of the 157 matches so worded: it read all but 145, nearly all naming a man the trial's lists
// spelt another way or lacked, and none against the "Attempt saved", "blocked" or "missed" it opened with.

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
