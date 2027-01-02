import { beforeEach, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { matchStatEditRefusals } from "../../../convex/admin/matchStatEditWords";
import { SM_EVENT_TYPE } from "../../../convex/football/feed/sportmonksIds";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS } from "../../../convex/shared/time";
import { ADMIN, ANN, COMMISSIONER, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, SAKA, completeRecord, insertClubs, insertLockedStatus, insertPlayers, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { EXAMPLE_SET, everyArea } from "../../support/convex/scoring.example";
import { GW1 } from "../../support/convex/seasonPoints.harness";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { expectRefused } from "../../support/convex/test.harness";

// The admin setting a match's stats by hand (regression catalogue, 15 Nov 2026; #2303): moving the
// winning goal from one man to another (SC-087, spec/07 S07.11) and setting a man's stats when the
// feed left him missing at full time (SC-094, S07.13), which a commissioner may not (SC-095); his
// figure standing over every later read until he clears it (S07.17), and never once the match has
// locked (S07.19).

const { saveStats } = api.admin.matchStatEdits;

/** An Arsenal striker who played beside Saka in gameweek 1. */
const HAVERTZ_PLAYER: HeldPlayer = { playerId: 1010, name: "Havertz", fullName: "Kai Havertz", clubId: ARSENAL.clubId, positions: ["ST"] };
/** The site's set with a winning goal worth 3 everywhere, so moving it moves points. */
const WINNING_GOAL_POINTS = 3;
const WITH_WINNING_GOAL = {
  ...structuredClone(EXAMPLE_SET),
  rules: [...structuredClone(EXAMPLE_SET.rules), { shape: "perAction", stat: "winning_goal", values: { byArea: everyArea(WINNING_GOAL_POINTS) } }],
} as StoredScoringSet;
/** After gameweek 1's full time. */
const NOW = GW1.kickoff + DAY_MS;

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [SAKA, HAVERTZ_PLAYER]);
    await ctx.db.insert("fixtures", GW1);
    await holdSiteScoring(ctx, { scoring: WITH_WINNING_GOAL, kind: "fix" });
    // The feed credits Saka with the winner; Havertz played 90 minutes without it.
    await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, GW1.fixtureId, { minutes: 90, goals_scored: 1, winning_goal: 1 }));
    await ctx.db.insert("playerMatchStats", completeRecord(HAVERTZ_PLAYER.playerId, GW1.fixtureId, { minutes: 90, goals_scored: 1, winning_goal: 0 }));
  });
});

/** His gameweek 1 on his card, as Ann sees it: the stats it holds and his points there. */
async function gameweek1Of(playerId: number) {
  const card = await (await actingAs(t, ANN)).query(api.playerCard.playerCard.card, { leagueId, playerId, now: NOW });
  const match = card!.matches.find((each) => each.fixtureId === GW1.fixtureId)!;
  return { stats: match.stats, points: match.points[0].total };
}

test("SC-087 S07.11 (its given): the feed credits Saka with the winner, which his points count", async () => {
  // As a winger in attacking midfield: goal 5, minutes 2, winning goal 3; Havertz in attack: goal 4, minutes 2.
  expect(await gameweek1Of(SAKA.playerId)).toMatchObject({ stats: { winning_goal: 1 }, points: 5 + 2 + WINNING_GOAL_POINTS });
  expect(await gameweek1Of(HAVERTZ_PLAYER.playerId)).toMatchObject({ points: 4 + 2 });
});

test("SC-087 S07.11: the admin moves the winning goal from Saka to Havertz; Havertz gets it, Saka loses it, and the points move", async () => {
  const sakaBefore = await gameweek1Of(SAKA.playerId);
  const havertzBefore = await gameweek1Of(HAVERTZ_PLAYER.playerId);

  // Past full time, Saka's goal made it 1-0 and Havertz's 2-0; the admin ticks Havertz's as the winner.
  await t.run(async (ctx) => {
    const goal = { minute: 10, extraMinute: null, teamId: ARSENAL.clubId, relatedPlayerId: null, info: null, addition: null, typeId: SM_EVENT_TYPE.goal };
    const man = { teamId: ARSENAL.clubId, started: true, formationField: null, formationPosition: null, stats: [] };
    await ctx.db.insert("sportmonksMatches", {
      fixtureId: GW1.fixtureId,
      men: [SAKA, HAVERTZ_PLAYER].map(({ playerId }) => ({ ...man, playerId })),
      events: [{ ...goal, id: 1, playerId: SAKA.playerId, result: "1-0" }, { ...goal, id: 2, minute: 20, playerId: HAVERTZ_PLAYER.playerId, result: "2-0" }],
      readAt: NOW,
    });
    await ctx.db.insert("matchStatsStatus", { fixtureId: GW1.fixtureId, competition: PREMIER_LEAGUE, state: "provisional", fullTimeAt: NOW, lastReadAt: NOW });
  });
  await (await actingAs(t, ADMIN)).mutation(api.admin.matchStatEdits.tickWinningGoal, { fixtureId: GW1.fixtureId, eventId: 2 });

  const saka = await gameweek1Of(SAKA.playerId);
  const havertz = await gameweek1Of(HAVERTZ_PLAYER.playerId);
  expect(saka.stats).toMatchObject({ winning_goal: 0 });
  expect(havertz.stats).toMatchObject({ winning_goal: 1 });
  expect(saka.points).toBe(sakaBefore.points! - WINNING_GOAL_POINTS);
  expect(havertz.points).toBe(havertzBefore.points! + WINNING_GOAL_POINTS);
});

test("SC-094 S07.13: the stats the admin sets by hand for a man missing at full time are the ones he scores from", async () => {
  await t.run(async (ctx) => {
    const havertz = await ctx.db
      .query("playerMatchStats")
      .withIndex("by_fixtureId_and_playerId", (q) => q.eq("fixtureId", GW1.fixtureId).eq("playerId", HAVERTZ_PLAYER.playerId))
      .unique();
    // He played, but the feed never sent his line.
    await ctx.db.patch("playerMatchStats", havertz!._id, { stats: {} });
  });

  await (await actingAs(t, ADMIN)).mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: HAVERTZ_PLAYER.playerId, figures: [{ stat: "minutes", value: 90 }] });

  // As a striker in attack, 90 minutes is EXAMPLE_SET's 2.
  expect(await gameweek1Of(HAVERTZ_PLAYER.playerId)).toMatchObject({ stats: { minutes: 90 }, points: 2 });
});

test("SC-095 S07.13: a commissioner trying to set a man's stats is refused, as the admin sets feed values, and nothing changes", async () => {
  const before = await gameweek1Of(SAKA.playerId);

  await expectRefused(
    (await actingAs(t, COMMISSIONER)).mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "winning_goal", value: 0 }] }),
    refusals.notAdmin,
  );

  expect(await gameweek1Of(SAKA.playerId)).toEqual(before);
});

/** A read of gameweek 1 at full time sending Saka's line as `stats`, and Havertz's as before. */
const sakaRead = (stats: Record<string, number>) =>
  t.mutation(internal.stats.matchStats.upsertMatch, {
    fixtureId: GW1.fixtureId,
    competition: PREMIER_LEAGUE,
    readAt: Date.now(),
    records: [
      { playerId: SAKA.playerId, stats },
      { playerId: HAVERTZ_PLAYER.playerId, stats: { minutes: 90, goals_scored: 1 } },
    ].map(({ playerId, stats: sent }) => ({ playerId, fixtureId: GW1.fixtureId, started: true, played: true, arrived: true, stats: sent })),
  });

test("S07.17: a figure the admin sets stands over a later read, and clearing it gives back the read's newer one", async () => {
  const admin = await actingAs(t, ADMIN);
  await admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "goals_scored", value: 2 }] });
  await sakaRead({ minutes: 90, goals_scored: 3, winning_goal: 1 });
  // As a winger in attacking midfield: a goal 5, minutes 2, winning goal 3.
  expect(await gameweek1Of(SAKA.playerId)).toMatchObject({ stats: { goals_scored: 2 }, points: 2 * 5 + 2 + WINNING_GOAL_POINTS });

  await admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "goals_scored", value: null }] });
  expect(await gameweek1Of(SAKA.playerId)).toMatchObject({ stats: { goals_scored: 3 }, points: 3 * 5 + 2 + WINNING_GOAL_POINTS });
});

test("S07.17: clearing a figure for a stat the feed never sent him takes it away again", async () => {
  const admin = await actingAs(t, ADMIN);
  await admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: HAVERTZ_PLAYER.playerId, figures: [{ stat: "assists", value: 1 }] });
  await admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: HAVERTZ_PLAYER.playerId, figures: [{ stat: "assists", value: null }] });
  expect((await gameweek1Of(HAVERTZ_PLAYER.playerId)).stats).not.toHaveProperty("assists");
  await expectRefused(admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: HAVERTZ_PLAYER.playerId, figures: [{ stat: "assists", value: null }] }), matchStatEditRefusals.notSet);
});

test("S07.17: several of his figures saved at once each stand, set or cleared, and one refused saves none of them", async () => {
  const admin = await actingAs(t, ADMIN);
  const save = (figures: { stat: string; value: number | null }[]) => admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures });
  await save([{ stat: "goals_scored", value: 2 }, { stat: "assists", value: 1 }]);
  await save([{ stat: "goals_scored", value: null }, { stat: "assists", value: 3 }, { stat: "saves", value: 4 }]);
  const saved = await gameweek1Of(SAKA.playerId);
  expect(saved.stats).toMatchObject({ goals_scored: 1, assists: 3, saves: 4 });

  await expectRefused(save([{ stat: "saves", value: 9 }, { stat: "assists", value: -1 }]), matchStatEditRefusals.notAFigure);
  await expectRefused(save([{ stat: "saves", value: 9 }, { stat: "minutes", value: null }]), matchStatEditRefusals.notSet);
  expect(await gameweek1Of(SAKA.playerId)).toEqual(saved);
});

test("S07.2 S07.17: after the lock a read that still differs from the admin's figure is no late correction, and a real change by Sportmonks still is", async () => {
  await (await actingAs(t, ADMIN)).mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "goals_scored", value: 2 }] });
  await t.run((ctx) => insertLockedStatus(ctx, GW1.fixtureId, NOW));
  /** A locked-match read `after` the lock, sending Saka's line as `stats` and Havertz's as held. */
  const lockedRead = (after: number, stats: Record<string, number>) =>
    t.mutation(internal.stats.matchStats.upsertMatch, {
      fixtureId: GW1.fixtureId,
      competition: PREMIER_LEAGUE,
      readAt: NOW + after,
      records: [
        { playerId: SAKA.playerId, stats },
        { playerId: HAVERTZ_PLAYER.playerId, stats: { minutes: 90, goals_scored: 1, winning_goal: 0 } },
      ].map(({ playerId, stats: sent }) => ({ playerId, fixtureId: GW1.fixtureId, started: true, played: true, arrived: true, stats: sent })),
    });
  const corrections = () => t.run((ctx) => ctx.db.query("lateStatCorrections").collect());

  // The feed still says one goal where the admin set two: his figure stands, nothing to list.
  expect(await lockedRead(1, { minutes: 90, goals_scored: 1, winning_goal: 1 })).toMatchObject({ lateCorrections: 0 });
  expect(await corrections()).toEqual([]);

  // Sportmonks then cuts his minutes: that alone is listed.
  expect(await lockedRead(2, { minutes: 80, goals_scored: 1, winning_goal: 1 })).toMatchObject({ lateCorrections: 1 });
  expect((await corrections()).map(({ playerId, changes }) => ({ playerId, changes }))).toEqual([
    { playerId: SAKA.playerId, changes: [{ stat: "minutes", locked: 90, sent: 80 }] },
  ]);

  // Sportmonks then gives him three goals where it held one at the lock: listed from its own figure, never the admin's.
  expect(await lockedRead(3, { minutes: 80, goals_scored: 3, winning_goal: 1 })).toMatchObject({ lateCorrections: 1 });
  expect((await corrections()).at(-1)?.changes).toEqual([
    { stat: "goals_scored", locked: 1, sent: 3 },
    { stat: "minutes", locked: 90, sent: 80 },
  ]);
  // The same read again lists nothing new.
  expect(await lockedRead(4, { minutes: 80, goals_scored: 3, winning_goal: 1 })).toMatchObject({ lateCorrections: 0 });
});

test("S07.19: once the match has locked nobody can set or clear a stat by hand, and his points stand", async () => {
  const admin = await actingAs(t, ADMIN);
  await admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "goals_scored", value: 2 }] });
  await t.run((ctx) => insertLockedStatus(ctx, GW1.fixtureId, NOW));
  const before = await gameweek1Of(SAKA.playerId);

  await expectRefused(admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "goals_scored", value: 0 }] }), matchStatEditRefusals.locked);
  await expectRefused(admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "goals_scored", value: null }] }), matchStatEditRefusals.locked);
  expect(await gameweek1Of(SAKA.playerId)).toEqual(before);
});

/** Every step stored for Saka's saves, from every read. */
const sakaSavesSteps = () =>
  t.run(async (ctx) =>
    (await ctx.db.query("thresholdStepReads").collect()).flatMap(({ steps }) => steps).filter(({ playerId, stat }) => playerId === SAKA.playerId && stat === "saves"),
  );

test("S07.17: after the admin sets his saves from 2 to 3, the same full-time read again stores no step back to 2, and his 3 stand", async () => {
  const sent = { minutes: 90, goals_scored: 1, winning_goal: 1, saves: 2 };
  await sakaRead(sent);
  await (await actingAs(t, ADMIN)).mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "saves", value: 3 }] });
  const before = await sakaSavesSteps();

  await sakaRead(sent);

  // Under EXAMPLE_SET a keeper's 3 saves are a point: a step back to 2 would read as one lost.
  expect(await sakaSavesSteps()).toEqual(before);
  expect((await gameweek1Of(SAKA.playerId)).stats).toMatchObject({ saves: 3 });
});

test("S07.17: a figure the admin sets during the match stores no step back to Sportmonks' at the next live read", async () => {
  await (await actingAs(t, ADMIN)).mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "saves", value: 3 }] });
  const before = await sakaSavesSteps();

  await t.mutation(internal.stats.liveStats.upsertLive, {
    fixtureId: GW1.fixtureId,
    competition: PREMIER_LEAGUE,
    readAt: Date.now(),
    minute: 70,
    records: [{ playerId: SAKA.playerId, fixtureId: GW1.fixtureId, started: true, played: true, arrived: true, stats: { minutes: 70, goals_scored: 1, winning_goal: 1, saves: 2 } }],
  });

  expect(await sakaSavesSteps()).toEqual(before);
  const saka = await t.run((ctx) =>
    ctx.db
      .query("playerMatchStats")
      .withIndex("by_fixtureId_and_playerId", (q) => q.eq("fixtureId", GW1.fixtureId).eq("playerId", SAKA.playerId))
      .unique(),
  );
  expect(saka?.stats.saves).toBe(3);
});

/** Saka's saves steps from every stored read, with where each fell. */
const sakaSavesReads = () =>
  t.run(async (ctx) =>
    (await ctx.db.query("thresholdStepReads").collect()).flatMap(({ minute, fullTime, steps }) =>
      steps.filter(({ playerId, stat }) => playerId === SAKA.playerId && stat === "saves").map(({ from, to }) => ({ minute, fullTime, from, to })),
    ),
  );

/** His line as a full-time read sends it: two saves, a step from the none held before it. The read
 *  puts the match past full time. */
const SENT_WITH_TWO_SAVES = { minutes: 90, goals_scored: 1, winning_goal: 1, saves: 2 };
const READS_TWO_SAVES = { minute: null, fullTime: true, from: 0, to: 2 };

test("S10.24: the admin setting his saves from 2 to 3 after full time stores one step at the end of the match, and the same read again adds none", async () => {
  await sakaRead(SENT_WITH_TWO_SAVES);

  await (await actingAs(t, ADMIN)).mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "saves", value: 3 }] });
  await sakaRead(SENT_WITH_TWO_SAVES);

  expect(await sakaSavesReads()).toEqual([READS_TWO_SAVES, { ...READS_TWO_SAVES, from: 2, to: 3 }]);
});

test("S10.24: the admin clearing his saves after full time stores the step back to Sportmonks' figure", async () => {
  await sakaRead(SENT_WITH_TWO_SAVES);
  const admin = await actingAs(t, ADMIN);
  await admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "saves", value: 3 }] });

  await admin.mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "saves", value: null }] });

  expect(await sakaSavesReads()).toEqual([READS_TWO_SAVES, { ...READS_TWO_SAVES, from: 2, to: 3 }, { ...READS_TWO_SAVES, from: 3, to: 2 }]);
});

test("S10.24: the admin setting his saves while the match is played stores the step at the match clock", async () => {
  const minute = 70;
  await t.run((ctx) =>
    ctx.db.insert("matchScores", { fixtureId: GW1.fixtureId, state: "live", homeGoals: 1, awayGoals: 0, minutes: minute, readBy: "live", readAt: NOW, competition: PREMIER_LEAGUE }),
  );

  await (await actingAs(t, ADMIN)).mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "saves", value: 3 }] });

  expect(await sakaSavesReads()).toEqual([{ minute, fullTime: undefined, from: 0, to: 3 }]);
});
