import { expect, test } from "vitest";
import { answered, menToPick, saidAroundGoals } from "../../../../convex/football/feed/sportmonksDubiousGoals";
import { SM_EVENT_TYPE } from "../../../../convex/football/feed/sportmonksIds";
import type { SportmonksComment, SportmonksEvent, SportmonksMan } from "../../../../convex/football/feed/sportmonksMatch";

const [HOME, AWAY] = [1, 2];
const [SCORER, FOULED, SUB, SENT_OFF, UNUSED, OPPONENT] = [11, 12, 13, 14, 15, 21];
const lineupMan = (playerId: number, teamId: number, started = true): SportmonksMan => ({ playerId, teamId, started, formationField: null, formationPosition: null, stats: [] });
const men = [lineupMan(SCORER, HOME), lineupMan(FOULED, HOME), lineupMan(SUB, HOME, false), lineupMan(SENT_OFF, HOME), lineupMan(UNUSED, HOME, false), lineupMan(OPPONENT, AWAY)];
const event = (id: number, typeId: number, minute: number, playerId: number, fields: Partial<SportmonksEvent> = {}): SportmonksEvent =>
  ({ id, typeId, minute, extraMinute: null, teamId: HOME, playerId, relatedPlayerId: null, result: null, info: null, addition: null, ...fields });

test("S24.19: a goal can go to any of its side who had been on, the man off injured after winning the penalty too, never its scorer or one still to come on", () => {
  const goal = event(3, SM_EVENT_TYPE.penaltyGoal, 34, SCORER);
  const events = [event(1, SM_EVENT_TYPE.redCard, 20, SENT_OFF), event(2, SM_EVENT_TYPE.substitution, 33, SUB, { relatedPlayerId: FOULED }), goal, event(4, SM_EVENT_TYPE.substitution, 80, UNUSED, { relatedPlayerId: SUB })];
  expect(menToPick({ men, events }, goal, null).map((each) => [each.man.playerId, each.onPitch])).toEqual([[FOULED, false], [SUB, true], [SENT_OFF, false]]);
  expect(menToPick({ men, events }, goal, UNUSED).map((each) => each.man.playerId)).toContain(UNUSED);
});

test("S24.19: an own goal goes to the side it counted for", () => {
  const goal = event(1, SM_EVENT_TYPE.ownGoal, 34, OPPONENT);
  expect(menToPick({ men, events: [goal] }, goal, null).map((each) => each.man.playerId)).toEqual([SCORER, FOULED, SENT_OFF]);
});

test("S24.19: the lines kept are those within 2 minutes of the goal, and from 5 before a penalty, in Sportmonks' order", () => {
  const said = (minute: number, order: number): SportmonksComment => ({ id: order, comment: `${minute}'`, minute, extraMinute: null, isGoal: minute === 34, order });
  const comments = [28, 29, 31, 32, 34, 36, 37].map((minute, order) => said(minute, order)).reverse();
  const linesOf = (typeId: number) => saidAroundGoals({ events: [event(1, typeId, 34, SCORER)], comments })[0]!.lines.map(({ minute }) => minute);
  expect(linesOf(SM_EVENT_TYPE.goal)).toEqual([32, 34, 36]);
  expect(linesOf(SM_EVENT_TYPE.penaltyGoal)).toEqual([29, 31, 32, 34, 36]);
});

test("S24.19, S07.18: a goal sent with its assister keeps its lines too, for when the admin gives it to that man and it comes to him (#4158)", () => {
  const comments: SportmonksComment[] = [{ id: 1, comment: "Goal!", minute: 34, extraMinute: null, isGoal: true, order: 1 }];
  const [kept] = saidAroundGoals({ events: [event(1, SM_EVENT_TYPE.goal, 34, SCORER, { relatedPlayerId: SUB })], comments });
  expect(kept!.lines.map(({ text }) => text)).toEqual(["Goal!"]);
});

test("S24.19: the lines kept are the goal's own half's: 45+1' and 47' share a clock (#4159)", () => {
  const said = (minute: number, extraMinute: number | null, order: number): SportmonksComment => ({ id: order, comment: "", minute, extraMinute, isGoal: false, order });
  const comments = [said(45, 1, 0), said(45, 3, 1), said(46, null, 2), said(47, null, 3)];
  const keptFor = (minute: number, extraMinute: number | null) =>
    saidAroundGoals({ events: [event(1, SM_EVENT_TYPE.goal, minute, SCORER, { extraMinute })], comments })[0]!.lines.map((line) => [line.minute, line.extraMinute]);
  expect(keptFor(45, 2)).toEqual([[45, 1], [45, 3]]);
  expect(keptFor(47, null)).toEqual([[46, null], [47, null]]);
});

test("S24.18: the rules' pick confirmed keeps the rules' reason; any other is the admin's own", () => {
  const pick = { assisterId: FOULED, rule: "rebound" } as const;
  expect(answered(1, FOULED, pick)).toEqual({ eventId: 1, assisterId: FOULED, rule: "rebound", settled: true });
  expect(answered(1, null, pick)).toEqual({ eventId: 1, assisterId: null, rule: "setByAdmin", settled: true });
});
