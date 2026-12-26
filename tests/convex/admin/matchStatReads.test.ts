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
    await ctx.db.insert("matchStatsStatus", { fixtureId: GW1.fixtureId, competition: PREMIER_LEAGUE, state: "complete", fullTimeAt: NOW, completeAt: NOW, lastReadAt: NOW });
    // His record holds the admin's figure laid over Sportmonks' (stats/handSetStats.ts).
    await ctx.db.insert("playerMatchStats", { ...completeRecord(SAKA.playerId, GW1.fixtureId, { minutes: 78, goals_scored: 1 }), clubId: ARSENAL.clubId });
    await ctx.db.insert("matchStatEdits", { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, stat: "minutes", value: 78, feed: 90, by: ADMIN, at: NOW });
    await ctx.db.insert("playerMatchStats", {
      ...completeRecord(PALMER.playerId, GW1.fixtureId, { minutes: 90 }, { arrived: false }),
      clubId: CHELSEA.clubId,
      workedOut: ["minutes"],
    });
    await ctx.db.insert("playerMatchStats", { ...completeRecord(RICE.playerId, GW1.fixtureId, {}, { started: false, played: false }), clubId: ARSENAL.clubId });
    const event = { minute: 67, extraMinute: null, relatedPlayerId: null, result: null, info: null, addition: null };
    await ctx.db.insert("sportmonksMatches", {
      fixtureId: GW1.fixtureId,
      men: [SAKA, PALMER].map(({ playerId, clubId }) => ({ playerId, teamId: clubId, started: true, formationField: null, formationPosition: null, stats: [] })),
      events: [
        { ...event, id: 1, typeId: SM_EVENT_TYPE.goal, teamId: ARSENAL.clubId, playerId: SAKA.playerId, result: "1-0" },
        { ...event, id: 2, minute: 80, typeId: SM_EVENT_TYPE.ownGoal, teamId: CHELSEA.clubId, playerId: PALMER.playerId, result: "2-0" },
      ],
      readAt: NOW,
    });
  });
});

test("S07.13 S07.17: the tab counts the man with no stats and the man whose Sportmonks figure differs from the admin's", async () => {
  expect(await (await asAdmin(t)).query(tabMarks, {})).toEqual({
    total: { noStats: 1, newer: 1 },
    matches: [{ fixtureId: GW1.fixtureId, marks: { noStats: 1, newer: 1 } }],
  });
});

test("S07.13 S07.17: a match shows each side's men who played, the bench left out, each club and man marked", async () => {
  const { sides } = await (await asAdmin(t)).query(matchOf, { fixtureId: GW1.fixtureId });
  expect(sides).toEqual([
    {
      clubId: ARSENAL.clubId,
      name: ARSENAL.name,
      marks: { noStats: 0, newer: 1 },
      men: [{ playerId: SAKA.playerId, name: SAKA.name, position: SAKA.positions[0], started: true, minutes: 78, goals: 1, assists: 0, sources: { minutes: "yours", goals: "sportmonks", assists: "sportmonks" }, noStats: false, newer: true }],
    },
    {
      clubId: CHELSEA.clubId,
      name: CHELSEA.name,
      marks: { noStats: 1, newer: 0 },
      men: [{ playerId: PALMER.playerId, name: PALMER.name, position: PALMER.positions[0], started: true, minutes: 90, goals: null, assists: null, sources: { minutes: "workedOut", goals: "sportmonks", assists: "sportmonks" }, noStats: true, newer: false }],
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
  const { state, locksAt } = await (await asAdmin(t)).query(matchOf, { fixtureId: GW1.fixtureId });
  expect({ state, locksAt }).toEqual({ state: "complete", locksAt: NOW + FIRST_PLATFORM_SETTINGS.statCorrectionWindowMinutes * MINUTE_MS });
});

test("S07.16: a match provisional only for worked-out stats says it locks 3 hours after full time", async () => {
  await makeProvisional(true);
  const { state, locksAt } = await (await asAdmin(t)).query(matchOf, { fixtureId: GW1.fixtureId });
  expect({ state, locksAt }).toEqual({ state: "provisional", locksAt: NOW + FIRST_PLATFORM_SETTINGS.dubiousGoalsLockHours * HOUR_MS });
});

test("S07.2: a match still waiting on a man's stats gives no lock time", async () => {
  await makeProvisional(undefined);
  const { state, locksAt } = await (await asAdmin(t)).query(matchOf, { fixtureId: GW1.fixtureId });
  expect({ state, locksAt }).toEqual({ state: "provisional", locksAt: null });
});

test("S07.18: a match shows its goals, an own goal counting for the other side", async () => {
  const { goals } = await (await asAdmin(t)).query(matchOf, { fixtureId: GW1.fixtureId });
  const sakaScored = { playerId: SAKA.playerId, name: SAKA.name };
  const palmerScored = { playerId: PALMER.playerId, name: PALMER.name };
  expect(goals).toEqual([
    {
      eventId: 1,
      minute: expect.any(String),
      clubId: ARSENAL.clubId,
      scorer: sakaScored,
      ownGoal: false,
      sportmonks: sakaScored,
      moved: false,
      winner: true,
      answer: { men: [{ ...sakaScored, position: "W" }], otherMen: [{ ...palmerScored, position: "CAM" }], canWin: true },
    },
    { eventId: 2, minute: expect.any(String), clubId: ARSENAL.clubId, scorer: palmerScored, ownGoal: true, sportmonks: palmerScored, moved: false, winner: false, answer: null },
  ]);
});

/** Ødegaard on for Arsenal from kick-off beside Saka. */
const withOdegaard = () =>
  t.run(async (ctx) => {
    await insertPlayers(ctx, [ODEGAARD]);
    const read = (await ctx.db.query("sportmonksMatches").unique())!;
    const man = { playerId: ODEGAARD.playerId, teamId: ARSENAL.clubId, started: true, formationField: null, formationPosition: null, stats: [] };
    await ctx.db.patch("sportmonksMatches", read._id, { men: [...read.men, man] });
  });

test("S07.18: a goal the admin gave to another man shows him as its scorer, Sportmonks' beside him, and both among the men he can pick", async () => {
  await withOdegaard();
  await t.run((ctx) => ctx.db.insert("movedGoals", { fixtureId: GW1.fixtureId, eventId: 1, from: SAKA.playerId, to: ODEGAARD.playerId, by: ADMIN, at: NOW }));
  const [goal] = (await (await asAdmin(t)).query(matchOf, { fixtureId: GW1.fixtureId })).goals;
  expect(goal).toMatchObject({ scorer: { playerId: ODEGAARD.playerId }, sportmonks: { playerId: SAKA.playerId }, moved: true, ownGoal: false, winner: true });
  expect(goal.answer?.men.map(({ playerId }) => playerId)).toEqual([SAKA.playerId, ODEGAARD.playerId]);
});

test("S07.20: a goal the admin made an own goal is never the winning goal, and offers no tick", async () => {
  await t.run((ctx) => ctx.db.insert("movedGoals", { fixtureId: GW1.fixtureId, eventId: 1, from: SAKA.playerId, to: PALMER.playerId, ownGoal: true, by: ADMIN, at: NOW }));
  const [goal] = (await (await asAdmin(t)).query(matchOf, { fixtureId: GW1.fixtureId })).goals;
  expect(goal).toMatchObject({ scorer: { playerId: PALMER.playerId }, ownGoal: true, moved: true, winner: false, answer: { canWin: false } });
});

test("S07.11: the goal the admin ticked is the winning goal, and comes off the goal that had it", async () => {
  await t.run(async (ctx) => {
    const read = (await ctx.db.query("sportmonksMatches").unique())!;
    // Palmer's own goal made a goal of Saka's, so both are Arsenal's and either can be the winner.
    const events = read.events.map((event) => (event.id === 2 ? { ...event, typeId: SM_EVENT_TYPE.goal, teamId: ARSENAL.clubId, playerId: SAKA.playerId } : event));
    await ctx.db.patch("sportmonksMatches", read._id, { events });
    await ctx.db.insert("winningGoalTicks", { fixtureId: GW1.fixtureId, eventId: 2, by: ADMIN, at: NOW });
  });
  const { goals } = await (await asAdmin(t)).query(matchOf, { fixtureId: GW1.fixtureId });
  expect(goals.map(({ winner }) => winner)).toEqual([false, true]);
});

test("S07.20: in a draw no goal is the winner, and none offers the tick", async () => {
  await t.run(async (ctx) => {
    const read = (await ctx.db.query("sportmonksMatches").unique())!;
    const events = read.events.map((event) => (event.id === 2 ? { ...event, typeId: SM_EVENT_TYPE.goal, teamId: CHELSEA.clubId, result: "1-1" } : event));
    await ctx.db.patch("sportmonksMatches", read._id, { events });
  });
  const { goals } = await (await asAdmin(t)).query(matchOf, { fixtureId: GW1.fixtureId });
  expect(goals.map(({ winner, answer }) => [winner, answer?.canWin])).toEqual([
    [false, false],
    [false, false],
  ]);
});

test("S07.17: a man's stats give Sportmonks' figure beside the admin's, and say it differs", async () => {
  const { stats } = await (await asAdmin(t)).query(playerStatsOf, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId });
  expect(stats).toContainEqual({ stat: "minutes", sportmonks: 90, workedOut: null, yours: 78, newer: true });
  expect(stats).toContainEqual({ stat: "goals_scored", sportmonks: 1, workedOut: null, yours: null, newer: false });
});

test("S07.16: a man Sportmonks sent nothing for shows full time's worked-out figure, never as Sportmonks'", async () => {
  const { stats } = await (await asAdmin(t)).query(playerStatsOf, { fixtureId: GW1.fixtureId, playerId: PALMER.playerId });
  expect(stats).toEqual([{ stat: "minutes", sportmonks: null, workedOut: 90, yours: null, newer: false }]);
});

test("S07.19: once the match locks it says so, and the tab no longer counts it", async () => {
  await t.run(async (ctx) => {
    const status = await ctx.db.query("matchStatsStatus").unique();
    await ctx.db.delete("matchStatsStatus", status!._id);
    await insertLockedStatus(ctx, GW1.fixtureId, NOW);
  });
  const admin = await asAdmin(t);
  expect(await admin.query(matchOf, { fixtureId: GW1.fixtureId })).toMatchObject({ state: "locked", locksAt: null });
  expect((await admin.query(playerStatsOf, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId })).locked).toBe(true);
  expect(await admin.query(tabMarks, {})).toEqual({ total: { noStats: 0, newer: 0 }, matches: [] });
});

test("S07.13: a match not yet past full time marks nothing on the tab", async () => {
  await t.run(async (ctx) => {
    await ctx.db.insert("fixtures", GW2);
    await ctx.db.insert("playerMatchStats", { ...completeRecord(SAKA.playerId, GW2.fixtureId, {}, { arrived: false }), clubId: ARSENAL.clubId });
  });
  expect((await (await asAdmin(t)).query(tabMarks, {})).matches.map(({ fixtureId }) => fixtureId)).toEqual([GW1.fixtureId]);
});

test("S07.18: a goal the admin moved makes both men's goals his figure, and no other man's", async () => {
  await withOdegaard();
  await t.run(async (ctx) => {
    await ctx.db.insert("playerMatchStats", { ...completeRecord(ODEGAARD.playerId, GW1.fixtureId, { minutes: 90, goals_scored: 1 }), clubId: ARSENAL.clubId });
    await ctx.db.insert("movedGoals", { fixtureId: GW1.fixtureId, eventId: 1, from: SAKA.playerId, to: ODEGAARD.playerId, by: ADMIN, at: NOW });
  });
  const { sides } = await (await asAdmin(t)).query(matchOf, { fixtureId: GW1.fixtureId });
  const goalsFrom = new Map(sides.flatMap(({ men }) => men).map(({ playerId, sources }) => [playerId, sources.goals]));
  expect(goalsFrom).toEqual(new Map([[SAKA.playerId, "yours"], [ODEGAARD.playerId, "yours"], [PALMER.playerId, "sportmonks"]]));
});
