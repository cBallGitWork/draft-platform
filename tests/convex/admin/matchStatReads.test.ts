import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { SM_EVENT_TYPE } from "../../../convex/football/feed/sportmonksIds";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { FIRST_PLATFORM_SETTINGS } from "../../../convex/admin/platformSettingDefaults";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { asAdmin } from "../../support/convex/feeds.harness";
import { ADMIN, ANN, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, ODEGAARD, PALMER, RICE, SAKA, completeRecord, insertClubs, insertLockedStatus, insertPlayers } from "../../support/convex/footballRows.harness";
import { GW1, GW2 } from "../../support/convex/seasonPoints.harness";

// What the admin's Matches tab reads of a played match (#3878; docs/design/approved/admin-matches):
// Arsenal v Chelsea, gameweek 1, past full time. Sportmonks sent Saka's 90 minutes and a goal, which
// the admin has typed over with 78; it sent nothing for Palmer, whose minutes full time worked out;
// Rice sat on the bench all match.
const { tabMarks, matchOf, playerStatsOf } = api.admin.matchStatReads;
const NOW = GW1.kickoff + DAY_MS;

let t: TestConvex;
beforeEach(async () => {
  ({ t } = await freshLeague({ managers: [ANN] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [SAKA, RICE, PALMER]);
    await ctx.db.insert("fixtures", GW1);
    await ctx.db.insert("matchStatsStatus", { fixtureCode: GW1.code, competition: PREMIER_LEAGUE, state: "complete", fullTimeAt: NOW, completeAt: NOW, lastReadAt: NOW });
    // His record holds the admin's figure laid over Sportmonks' (stats/handSetStats.ts).
    await ctx.db.insert("playerMatchStats", { ...completeRecord(SAKA.code, GW1.code, { minutes: 78, goals_scored: 1 }), clubCode: ARSENAL.code });
    await ctx.db.insert("matchStatEdits", { fixtureCode: GW1.code, playerCode: SAKA.code, stat: "minutes", value: 78, feed: 90, by: ADMIN, at: NOW });
    await ctx.db.insert("playerMatchStats", {
      ...completeRecord(PALMER.code, GW1.code, { minutes: 90 }, { arrived: false }),
      clubCode: CHELSEA.code,
      workedOut: ["minutes"],
    });
    await ctx.db.insert("playerMatchStats", { ...completeRecord(RICE.code, GW1.code, {}, { started: false, played: false }), clubCode: ARSENAL.code });
    const event = { minute: 67, extraMinute: null, relatedPlayerId: null, result: null, info: null, addition: null };
    await ctx.db.insert("sportmonksMatches", {
      fixtureCode: GW1.code,
      men: [SAKA, PALMER].map(({ code, clubCode }) => ({ playerId: code, teamId: clubCode, started: true, formationField: null, formationPosition: null, stats: [] })),
      events: [
        { ...event, id: 1, typeId: SM_EVENT_TYPE.goal, teamId: ARSENAL.code, playerId: SAKA.code, result: "1-0" },
        { ...event, id: 2, minute: 80, typeId: SM_EVENT_TYPE.ownGoal, teamId: CHELSEA.code, playerId: PALMER.code, result: "2-0" },
      ],
      readAt: NOW,
    });
  });
});

test("S07.13 S07.17: the tab counts the man with no stats and the man whose Sportmonks figure differs from the admin's", async () => {
  expect(await (await asAdmin(t)).query(tabMarks, {})).toEqual({
    total: { noStats: 1, newer: 1 },
    matches: [{ fixtureCode: GW1.code, marks: { noStats: 1, newer: 1 } }],
  });
});

test("S07.13 S07.17: a match shows each side's men who played, the bench left out, each club and man marked", async () => {
  const { sides } = await (await asAdmin(t)).query(matchOf, { fixtureCode: GW1.code });
  expect(sides).toEqual([
    {
      clubCode: ARSENAL.code,
      name: ARSENAL.name,
      marks: { noStats: 0, newer: 1 },
      men: [{ playerCode: SAKA.code, name: SAKA.name, position: SAKA.positions[0], started: true, minutes: 78, goals: 1, assists: 0, sources: { minutes: "yours", goals: "sportmonks", assists: "sportmonks" }, noStats: false, newer: true }],
    },
    {
      clubCode: CHELSEA.code,
      name: CHELSEA.name,
      marks: { noStats: 1, newer: 0 },
      men: [{ playerCode: PALMER.code, name: PALMER.name, position: PALMER.positions[0], started: true, minutes: 90, goals: null, assists: null, sources: { minutes: "workedOut", goals: "sportmonks", assists: "sportmonks" }, noStats: true, newer: false }],
    },
  ]);
});

/** The match's stats now provisional, `workedOut` saying whether only worked-out men keep it so. */
const makeProvisional = (workedOut: true | undefined) =>
  t.run(async (ctx) => {
    const status = await ctx.db.query("matchStatsStatus").unique();
    await ctx.db.patch("matchStatsStatus", status!._id, { state: "provisional", completeAt: undefined, workedOut });
  });

test("S07.2: a match with every man's stats in says when its correction window locks it", async () => {
  const { state, locksAt } = await (await asAdmin(t)).query(matchOf, { fixtureCode: GW1.code });
  expect({ state, locksAt }).toEqual({ state: "complete", locksAt: NOW + FIRST_PLATFORM_SETTINGS.statCorrectionWindowMinutes * MINUTE_MS });
});

test("S07.16: a match provisional only for worked-out stats says it locks 3 hours after full time", async () => {
  await makeProvisional(true);
  const { state, locksAt } = await (await asAdmin(t)).query(matchOf, { fixtureCode: GW1.code });
  expect({ state, locksAt }).toEqual({ state: "provisional", locksAt: NOW + FIRST_PLATFORM_SETTINGS.dubiousGoalsLockHours * HOUR_MS });
});

test("S07.2: a match still waiting on a man's stats gives no lock time", async () => {
  await makeProvisional(undefined);
  const { state, locksAt } = await (await asAdmin(t)).query(matchOf, { fixtureCode: GW1.code });
  expect({ state, locksAt }).toEqual({ state: "provisional", locksAt: null });
});

test("S07.18: a match shows its goals, an own goal counting for the other side", async () => {
  const { goals } = await (await asAdmin(t)).query(matchOf, { fixtureCode: GW1.code });
  const sakaScored = { playerCode: SAKA.code, name: SAKA.name };
  const palmerScored = { playerCode: PALMER.code, name: PALMER.name };
  expect(goals).toEqual([
    {
      eventId: 1,
      minute: expect.any(String),
      clubCode: ARSENAL.code,
      scorer: sakaScored,
      ownGoal: false,
      sportmonks: sakaScored,
      moved: false,
      winner: true,
      answer: { men: [{ ...sakaScored, position: "W" }], otherMen: [{ ...palmerScored, position: "CAM" }], canWin: true },
    },
    { eventId: 2, minute: expect.any(String), clubCode: ARSENAL.code, scorer: palmerScored, ownGoal: true, sportmonks: palmerScored, moved: false, winner: false, answer: null },
  ]);
});

/** Ødegaard on for Arsenal from kick-off beside Saka. */
const withOdegaard = () =>
  t.run(async (ctx) => {
    await insertPlayers(ctx, [ODEGAARD]);
    const read = (await ctx.db.query("sportmonksMatches").unique())!;
    const man = { playerId: ODEGAARD.code, teamId: ARSENAL.code, started: true, formationField: null, formationPosition: null, stats: [] };
    await ctx.db.patch("sportmonksMatches", read._id, { men: [...read.men, man] });
  });

test("S07.18: a goal the admin gave to another man shows him as its scorer, Sportmonks' beside him, and both among the men he can pick", async () => {
  await withOdegaard();
  await t.run((ctx) => ctx.db.insert("movedGoals", { fixtureCode: GW1.code, eventId: 1, from: SAKA.code, to: ODEGAARD.code, by: ADMIN, at: NOW }));
  const [goal] = (await (await asAdmin(t)).query(matchOf, { fixtureCode: GW1.code })).goals;
  expect(goal).toMatchObject({ scorer: { playerCode: ODEGAARD.code }, sportmonks: { playerCode: SAKA.code }, moved: true, ownGoal: false, winner: true });
  expect(goal.answer?.men.map(({ playerCode }) => playerCode)).toEqual([SAKA.code, ODEGAARD.code]);
});

test("S07.20: a goal the admin made an own goal is never the winning goal, and offers no tick", async () => {
  await t.run((ctx) => ctx.db.insert("movedGoals", { fixtureCode: GW1.code, eventId: 1, from: SAKA.code, to: PALMER.code, ownGoal: true, by: ADMIN, at: NOW }));
  const [goal] = (await (await asAdmin(t)).query(matchOf, { fixtureCode: GW1.code })).goals;
  expect(goal).toMatchObject({ scorer: { playerCode: PALMER.code }, ownGoal: true, moved: true, winner: false, answer: { canWin: false } });
});

test("S07.11: the goal the admin ticked is the winning goal, and comes off the goal that had it", async () => {
  await t.run(async (ctx) => {
    const read = (await ctx.db.query("sportmonksMatches").unique())!;
    // Palmer's own goal made a goal of Saka's, so both are Arsenal's and either can be the winner.
    const events = read.events.map((event) => (event.id === 2 ? { ...event, typeId: SM_EVENT_TYPE.goal, teamId: ARSENAL.code, playerId: SAKA.code } : event));
    await ctx.db.patch("sportmonksMatches", read._id, { events });
    await ctx.db.insert("winningGoalTicks", { fixtureCode: GW1.code, eventId: 2, by: ADMIN, at: NOW });
  });
  const { goals } = await (await asAdmin(t)).query(matchOf, { fixtureCode: GW1.code });
  expect(goals.map(({ winner }) => winner)).toEqual([false, true]);
});

test("S07.20: in a draw no goal is the winner, and none offers the tick", async () => {
  await t.run(async (ctx) => {
    const read = (await ctx.db.query("sportmonksMatches").unique())!;
    const events = read.events.map((event) => (event.id === 2 ? { ...event, typeId: SM_EVENT_TYPE.goal, teamId: CHELSEA.code, result: "1-1" } : event));
    await ctx.db.patch("sportmonksMatches", read._id, { events });
  });
  const { goals } = await (await asAdmin(t)).query(matchOf, { fixtureCode: GW1.code });
  expect(goals.map(({ winner, answer }) => [winner, answer?.canWin])).toEqual([
    [false, false],
    [false, false],
  ]);
});

test("S07.17: a man's stats give Sportmonks' figure beside the admin's, and say it differs", async () => {
  const { stats } = await (await asAdmin(t)).query(playerStatsOf, { fixtureCode: GW1.code, playerCode: SAKA.code });
  expect(stats).toContainEqual({ stat: "minutes", sportmonks: 90, workedOut: null, yours: 78, newer: true });
  expect(stats).toContainEqual({ stat: "goals_scored", sportmonks: 1, workedOut: null, yours: null, newer: false });
});

test("S07.16: a man Sportmonks sent nothing for shows full time's worked-out figure, never as Sportmonks'", async () => {
  const { stats } = await (await asAdmin(t)).query(playerStatsOf, { fixtureCode: GW1.code, playerCode: PALMER.code });
  expect(stats).toEqual([{ stat: "minutes", sportmonks: null, workedOut: 90, yours: null, newer: false }]);
});

test("S07.19: once the match locks it says so, and the tab no longer counts it", async () => {
  await t.run(async (ctx) => {
    const status = await ctx.db.query("matchStatsStatus").unique();
    await ctx.db.delete("matchStatsStatus", status!._id);
    await insertLockedStatus(ctx, GW1.code, NOW);
  });
  const admin = await asAdmin(t);
  expect(await admin.query(matchOf, { fixtureCode: GW1.code })).toMatchObject({ state: "locked", locksAt: null });
  expect((await admin.query(playerStatsOf, { fixtureCode: GW1.code, playerCode: SAKA.code })).locked).toBe(true);
  expect(await admin.query(tabMarks, {})).toEqual({ total: { noStats: 0, newer: 0 }, matches: [] });
});

test("S07.13: a match not yet past full time marks nothing on the tab", async () => {
  await t.run(async (ctx) => {
    await ctx.db.insert("fixtures", GW2);
    await ctx.db.insert("playerMatchStats", { ...completeRecord(SAKA.code, GW2.code, {}, { arrived: false }), clubCode: ARSENAL.code });
  });
  expect((await (await asAdmin(t)).query(tabMarks, {})).matches.map(({ fixtureCode }) => fixtureCode)).toEqual([GW1.code]);
});

test("S07.18: a goal the admin moved makes both men's goals his figure, and no other man's", async () => {
  await withOdegaard();
  await t.run(async (ctx) => {
    await ctx.db.insert("playerMatchStats", { ...completeRecord(ODEGAARD.code, GW1.code, { minutes: 90, goals_scored: 1 }), clubCode: ARSENAL.code });
    await ctx.db.insert("movedGoals", { fixtureCode: GW1.code, eventId: 1, from: SAKA.code, to: ODEGAARD.code, by: ADMIN, at: NOW });
  });
  const { sides } = await (await asAdmin(t)).query(matchOf, { fixtureCode: GW1.code });
  const goalsFrom = new Map(sides.flatMap(({ men }) => men).map(({ playerCode, sources }) => [playerCode, sources.goals]));
  expect(goalsFrom).toEqual(new Map([[SAKA.code, "yours"], [ODEGAARD.code, "yours"], [PALMER.code, "sportmonks"]]));
});
