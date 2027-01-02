import { expect, test } from "vitest";
import { STREAM_BEHIND } from "../../../../convex/football/matches/matchCommentary";
import { ASSIST_RULE } from "../../../../convex/football/feed/sportmonksAssistRule";
import { commentLines } from "../../../../convex/football/feed/sportmonksCommentLines";
import { mapSportmonksMatch, type SportmonksComment, type SportmonksEvent, type SportmonksMatch } from "../../../../convex/football/feed/sportmonksMatch";
import { sportmonksCommentary, sportmonksCommentaryRead, type SportmonksCommentaryInput } from "../../../../convex/football/feed/sportmonksCommentary";
import { SM_EVENT_TYPE } from "../../../../convex/football/feed/sportmonksIds";
import { SM, SM_REAL, sportmonksLiveRead, sportmonksRealLiveRead } from "../../../support/recorded/sportmonks.payloads";

// The vidiprinter from Sportmonks' events timeline (#1418, `S10.4`, `S10.5`), on Celtic v Rangers'
// live read (sportmonks-docs-fixture.json, shaped from Sportmonks' docs, as the real read of
// 10 Nov 2026 had no live match, #1391). That read has no assist and no second yellow, so two events are added to it here.
// The real read's whole match, Celtic 1-0 Kilmarnock, has its own test below.

const NAMES = new Map<number, string>([
  [SM.kyogo, "Kyogo"],
  [SM.mcCowan, "McCowan"],
  [SM.tavernier, "Tavernier"],
]);

function oldFirm() {
  return mapSportmonksMatch(sportmonksLiveRead().data[0]!);
}

function event(fields: Partial<SportmonksEvent> & Pick<SportmonksEvent, "id" | "typeId" | "minute">): SportmonksEvent {
  return { extraMinute: null, teamId: null, playerId: null, relatedPlayerId: null, result: null, info: null, addition: null, ...fields };
}

const CLUBS = { home: "CEL", away: "RAN" };

/** The commentary written from one read of `match`, its events alone unless `change` gives more. */
function readOf(match: SportmonksMatch, change: Partial<SportmonksCommentaryInput> = {}) {
  return sportmonksCommentaryRead({ events: match.events, comments: [], score: match.score, clubs: CLUBS, nameById: NAMES, ruledAssists: [], ...change });
}

/** Not in the read: Kyogo's goal from McCowan's pass, then Tavernier's second yellow. */
const ADDED = [
  event({ id: 601, typeId: SM_EVENT_TYPE.goal, minute: 74, teamId: SM.celtic, playerId: SM.kyogo, relatedPlayerId: SM.mcCowan, result: "3-1" }),
  event({ id: 602, typeId: SM_EVENT_TYPE.secondYellow, minute: 90, extraMinute: 3, teamId: SM.rangers, playerId: SM.tavernier }),
];

test("a match's events give its lines, newest first, each keyed on the event's id", () => {
  const { lines, unworded } = sportmonksCommentary([...oldFirm().events, ...ADDED], NAMES);
  expect(lines.map((line) => [line.sourceId, line.text])).toEqual([
    [602, "90+3' RED Tavernier, second yellow"],
    [601, "74' GOAL Kyogo, assist McCowan"],
    [501, "68' SUB McCowan on, Kyogo off"],
    [504, "55' GOAL Tavernier, penalty"],
    [505, "55' VAR Tavernier, penalty confirmed"],
    [503, "45+2' YELLOW Tavernier"],
    [506, "45+1' GOAL Kyogo"],
    [502, "12' GOAL Kyogo"],
  ]);
  expect(unworded).toEqual([]);
  // The Premier League's line types and men, so the matchup prices either feed's goal alike.
  expect(lines[1]).toMatchObject({ minute: 74, addedMinute: null, type: "goal", playerIds: [SM.kyogo, SM.mcCowan] });
  expect(lines[0]).toMatchObject({ minute: 90, addedMinute: 3, type: "secondyellow card", playerIds: [SM.tavernier] });
});

test("reading the same events again gives no new line, and a resent event replaces its line", () => {
  const { events } = oldFirm();
  const once = sportmonksCommentary(events, NAMES).lines;
  expect(sportmonksCommentary([...events, ...events], NAMES).lines).toEqual(once);
  const moved = events.map((each) => (each.id === 502 ? { ...each, minute: 13 } : each));
  const resent = sportmonksCommentary([...events, ...moved], NAMES).lines;
  expect(resent).toHaveLength(once.length);
  expect(resent.at(-1)).toMatchObject({ sourceId: 502, text: "13' GOAL Kyogo" });
});

test("a real read's VAR calls, worded in `addition`, keep their call; its goal names the assist", () => {
  // Events as the dev deployment's real read of Celtic 1-0 Kilmarnock sent them (#1450, 10 Nov 2026).
  const [baur, yang, nygren, scales, duran] = [37582048, 37563550, 19979885, 123659, 37709508];
  const names = new Map([[baur, "Baur"], [yang, "Yang"], [nygren, "Nygren"], [scales, "Scales"], [duran, "Durán"]]);
  const { lines, unworded } = sportmonksCommentary(
    [
      event({ id: 158609571, typeId: SM_EVENT_TYPE.goal, minute: 26, playerId: scales, relatedPlayerId: duran, result: "1-0", info: "Left foot shot", addition: "1st Goal" }),
      event({ id: 158609122, typeId: SM_EVENT_TYPE.var, minute: 15, playerId: baur, addition: "Goal disallowed" }),
      event({ id: 158612149, typeId: SM_EVENT_TYPE.var, minute: 73, playerId: yang, addition: "Penalty awarded" }),
      event({ id: 158612120, typeId: SM_EVENT_TYPE.missedPenalty, minute: 76, playerId: nygren, addition: "Goalkeeper save" }),
    ],
    names,
  );
  expect(lines.map((line) => line.text)).toEqual([
    "76' PENALTY Nygren, missed",
    "73' VAR Yang, penalty awarded",
    "26' GOAL Scales, assist Durán",
    "15' VAR Baur, goal disallowed",
  ]);
  expect(unworded).toEqual([]);
});

test("a whole recorded match's events give its lines, and reading them twice gives no new line", () => {
  // Celtic 1-0 Kilmarnock as the dev deployment read it (#1450, sportmonks-fixture.json), each man
  // named as its lineups name him. It had no second yellow, so Hugill's is added here.
  const raw = sportmonksRealLiveRead().data[0]!;
  // The read sends each lineup man's `player_name`, a field RawLineup leaves out as no code reads it.
  const lineups = raw.lineups as unknown as { player_id: number; player_name: string }[];
  const names = new Map(lineups.map((man) => [man.player_id, man.player_name] as const));
  const hugill = 37341761;
  const events = [...mapSportmonksMatch(raw).events, event({ id: 900, typeId: SM_EVENT_TYPE.secondYellow, minute: 88, teamId: SM_REAL.kilmarnock, playerId: hugill })];
  const { lines, unworded } = sportmonksCommentary(events, names);
  expect(lines.map((line) => line.text)).toEqual([
    "89' SUB Erik Ring on, Cathal McCarthy off",
    "88' RED Joe Hugill, second yellow",
    "86' SUB Dane Murray on, Kieran Tierney off",
    "86' SUB Alex Oxlade-Chamberlain on, Mika Baur off",
    "82' YELLOW Hyun-jun Yang",
    "82' SUB Luke McCowan on, Benjamin Nygren off",
    "76' PENALTY Benjamin Nygren, missed",
    "73' VAR Hyun-jun Yang, penalty awarded",
    "71' SUB James Forrest on, Kasper Høgh off",
    "70' SUB Nicky Clescenco on, Greg Kiltie off",
    "64' SUB MJ Kamson-Kamara on, Jamie Brandon off",
    "64' SUB Djenairo Daniels on, Tyreece John-Jules off",
    "61' YELLOW Tyreece John-Jules",
    "50' YELLOW Jamie Brandon",
    "46' SUB Hyun-jun Yang on, Jota off",
    "40' YELLOW Cathal McCarthy",
    "33' YELLOW Joe Hugill",
    "26' GOAL Liam Scales, assist Camilo Durán",
    "15' VAR Mika Baur, goal disallowed",
    "9' YELLOW Tom Lowery",
  ]);
  expect(unworded).toEqual([]);
  expect(new Set(lines.map((line) => line.sourceId)).size).toBe(lines.length);
  expect(sportmonksCommentary([...events, ...events], names).lines).toEqual(lines);
});

test("a man with no name given is unknown, and a VAR call with no man or words says VAR", () => {
  const { lines } = sportmonksCommentary(
    [
      event({ id: 1, typeId: SM_EVENT_TYPE.yellowCard, minute: 30, playerId: 999 }),
      event({ id: 2, typeId: SM_EVENT_TYPE.var, minute: 31 }),
    ],
    NAMES,
  );
  expect(lines.map((line) => line.text)).toEqual(["31' VAR", "30' YELLOW unknown"]);
});

test("a card VAR changed is told as its call, and leaves nothing unworded", () => {
  const { lines, unworded } = sportmonksCommentary([event({ id: 1, typeId: SM_EVENT_TYPE.varCard, minute: 42, playerId: 999, addition: "Red card cancelled" })], new Map([[999, "A Man"]]));
  expect(lines.map((line) => line.text)).toEqual(["42' VAR A Man, red card cancelled"]);
  expect(unworded).toEqual([]);
});

test("the read keeps up while its newest line is within ten minutes of the clock", () => {
  const match = oldFirm();
  expect(match.score).toMatchObject({ state: "live", minutes: 67 });
  expect(readOf(match).delayed).toBeNull();
});

test("the read is behind once its newest line trails the clock by over ten minutes", () => {
  const match = oldFirm();
  // The newest line is the 68th minute's substitution.
  expect(readOf(match, { score: { ...match.score, minutes: 78 } }).delayed).toBeNull();
  expect(readOf(match, { score: { ...match.score, minutes: 79 } }).delayed).toBe(STREAM_BEHIND);
  expect(readOf(match, { score: { ...match.score, state: "halfTime", minutes: 90 } }).delayed).toBeNull();
});

test("an event of a type with no wording is left out and delays the commentary, never dropped unseen", () => {
  const match = oldFirm();
  const shootout = event({ id: 700, typeId: 23, minute: 120, playerId: SM.kyogo });
  const { lines, delayed } = readOf(match, { events: [...match.events, shootout] });
  expect(lines?.map((line) => line.sourceId)).not.toContain(700);
  expect(delayed).toBe("1 events of a type with no wording (23)");
});

test("S24.18: a goal the assist rules couldn't settle says its assist is under review; a settled one names the assister, or no assist, with the reason", () => {
  const match = oldFirm();
  const ruled = [
    { eventId: 502, assisterId: SM.mcCowan, rule: ASSIST_RULE.rebound, settled: false },
    { eventId: 504, assisterId: null, rule: ASSIST_RULE.takerWonIt, settled: true },
    { eventId: 601, assisterId: SM.mcCowan, rule: ASSIST_RULE.statsAssist, settled: true },
  ];
  const added = event({ id: 601, typeId: SM_EVENT_TYPE.goal, minute: 74, teamId: SM.celtic, playerId: SM.kyogo, result: "3-1" });
  const words = sportmonksCommentary([...match.events, added], NAMES, ruled).lines.map((line) => line.text);
  expect(words).toContain("74' GOAL Kyogo, assist McCowan (in his stats)");
  expect(words).toContain("55' GOAL Tavernier, penalty, no assist (the taker won it himself)");
  expect(words).toContain("12' GOAL Kyogo, assist under review");
  // A goal the rules didn't rule reads as it did.
  expect(words).toContain("45+1' GOAL Kyogo");
});

const lineTexts = (read: ReturnType<typeof readOf>) => read.lines!.map((line) => line.text);

test("a match has its kick-off line from the first read, and its full-time line once it is over, with no text commentary sent", () => {
  const match = oldFirm();
  const inPlay = lineTexts(readOf(match));
  expect(inPlay.at(-1)).toBe("KO CEL v RAN");
  expect(inPlay.some((text) => text.startsWith("FT"))).toBe(false);

  const over = readOf(match, { score: { ...match.score, state: "fullTime", minutes: null } });
  expect(lineTexts(over)[0]).toBe("FT CEL 2–1 RAN");
  expect(over.lines![0]).toMatchObject({ type: "end 14" });
  expect(over.delayed).toBeNull();
});

const comment = (order: number, minute: number | null, text: string, extraMinute: number | null = null): SportmonksComment => ({ id: 9000 + order, comment: text, minute, extraMinute, isGoal: false, order });

test("the text commentary's lines fall among the events by half and minute, whatever order they are sent in", () => {
  const said = [
    comment(1, null, "Lineups are announced and players are warming up."),
    comment(2, 1, "First Half begins."),
    comment(3, 12, "Corner, Celtic. Conceded by James Tavernier."),
    comment(4, 45, "Fourth official has announced 3 minutes of added time.", 1),
    comment(5, 45, "First Half ends, Celtic 2, Rangers 0.", 4),
    comment(6, 46, "Second Half begins Celtic 2, Rangers 0."),
    comment(7, 46, "Foul by Luke McCowan (Celtic)."),
    comment(8, 90, "Second Half ends, Celtic 2, Rangers 1.", 4),
    comment(9, 90, "Match ends, Celtic 2, Rangers 1.", 4),
  ];
  const match = oldFirm();
  const comments = commentLines(said.toReversed(), NAMES).lines;
  expect(lineTexts(readOf(match, { comments, score: { ...match.score, state: "fullTime", minutes: null } }))).toEqual([
    "FT CEL 2–1 RAN",
    "68' SUB McCowan on, Kyogo off",
    "55' GOAL Tavernier, penalty",
    "55' VAR Tavernier, penalty confirmed",
    "46' Foul Luke McCowan",
    "46' Second half CEL 2–0 RAN",
    "45+4' HT CEL 2–0 RAN",
    "45+2' YELLOW Tavernier",
    "45+1' GOAL Kyogo",
    "45+1' Added time",
    "12' GOAL Kyogo",
    "12' Corner, conceded by James Tavernier",
    "KO CEL v RAN",
    "Line-ups out",
  ]);
});

test("S10.4: two matches at half-time give two half-time lines, each naming its clubs and its half-time score (#4182)", () => {
  const halfTime = [comment(1, 45, "First Half ends, Arsenal 1, Wolves 1.", 3), comment(2, 46, "Second Half begins Arsenal 1, Wolves 1.")];
  const goals = [
    event({ id: 1, typeId: SM_EVENT_TYPE.goal, minute: 10, result: "1-0" }),
    event({ id: 2, typeId: SM_EVENT_TYPE.ownGoal, minute: 45, extraMinute: 2, result: "1-1" }),
    event({ id: 3, typeId: SM_EVENT_TYPE.goal, minute: 60, result: "2-1" }),
  ];
  const comments = commentLines(halfTime, NAMES).lines;
  const read = (clubs: { home: string; away: string }, events: SportmonksEvent[]) =>
    lineTexts(readOf(oldFirm(), { events, comments, clubs })).filter((text) => /HT|Second half/.test(text));
  expect(read({ home: "ARS", away: "WOL" }, goals)).toEqual(["46' Second half ARS 1–1 WOL", "45+3' HT ARS 1–1 WOL"]);
  expect(read({ home: "CHE", away: "EVE" }, [])).toEqual(["46' Second half CHE 0–0 EVE", "45+3' HT CHE 0–0 EVE"]);
});

test("S10.37: a goal's line carries its match and the score it made, an own goal the side's it went to, and one sent with no score none", () => {
  const events = [
    event({ id: 1, typeId: SM_EVENT_TYPE.goal, minute: 10, result: "1-0" }),
    event({ id: 2, typeId: SM_EVENT_TYPE.ownGoal, minute: 50, result: "1-1" }),
    event({ id: 3, typeId: SM_EVENT_TYPE.yellowCard, minute: 55, result: "1-1" }),
    event({ id: 4, typeId: SM_EVENT_TYPE.goal, minute: 60, result: null }),
  ];
  const lines = readOf(oldFirm(), { events, clubs: { home: "ARS", away: "WOL" } }).lines!;
  const scoreOf = (id: number) => lines.find((line) => line.sourceId === id)!.score;
  expect([1, 2, 3, 4].map(scoreOf)).toEqual(["ARS 1–0 WOL", "ARS 1–1 WOL", undefined, undefined]);
});

test("S24.15: a goal's line names the ruled assister as its second man, so his points show on it", () => {
  const match = oldFirm();
  const lines = readOf(match, { ruledAssists: [{ eventId: 502, assisterId: SM.mcCowan, rule: ASSIST_RULE.rebound, settled: false }] }).lines!;
  expect(lines.find((line) => line.sourceId === 502)).toMatchObject({ playerIds: [SM.kyogo, SM.mcCowan] });
  expect(lines.find((line) => line.sourceId === 506)).toMatchObject({ playerIds: [SM.kyogo] });
});

test("a man Sportmonks doesn't name keeps his place, so the next isn't taken for him", () => {
  const { lines } = sportmonksCommentary([event({ id: 1, typeId: SM_EVENT_TYPE.goal, minute: 30, relatedPlayerId: SM.mcCowan })], NAMES);
  expect(lines[0]).toMatchObject({ text: "30' GOAL unknown, assist McCowan", playerIds: [null, SM.mcCowan] });
});
