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

const { setStat, clearStat } = api.admin.matchStatEdits;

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

  await (await actingAs(t, ADMIN)).mutation(setStat, { fixtureId: GW1.fixtureId, playerId: HAVERTZ_PLAYER.playerId, stat: "minutes", value: 90 });

  // As a striker in attack, 90 minutes is EXAMPLE_SET's 2.
  expect(await gameweek1Of(HAVERTZ_PLAYER.playerId)).toMatchObject({ stats: { minutes: 90 }, points: 2 });
});

test("SC-095 S07.13: a commissioner trying to set a man's stats is refused, as the admin sets feed values, and nothing changes", async () => {
  const before = await gameweek1Of(SAKA.playerId);

  await expectRefused(
    (await actingAs(t, COMMISSIONER)).mutation(setStat, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, stat: "winning_goal", value: 0 }),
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
  await admin.mutation(setStat, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, stat: "goals_scored", value: 2 });
  await sakaRead({ minutes: 90, goals_scored: 3, winning_goal: 1 });
  // As a winger in attacking midfield: a goal 5, minutes 2, winning goal 3.
  expect(await gameweek1Of(SAKA.playerId)).toMatchObject({ stats: { goals_scored: 2 }, points: 2 * 5 + 2 + WINNING_GOAL_POINTS });

  await admin.mutation(clearStat, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, stat: "goals_scored" });
  expect(await gameweek1Of(SAKA.playerId)).toMatchObject({ stats: { goals_scored: 3 }, points: 3 * 5 + 2 + WINNING_GOAL_POINTS });
});

test("S07.17: clearing a figure for a stat the feed never sent him takes it away again", async () => {
  const admin = await actingAs(t, ADMIN);
  await admin.mutation(setStat, { fixtureId: GW1.fixtureId, playerId: HAVERTZ_PLAYER.playerId, stat: "assists", value: 1 });
  await admin.mutation(clearStat, { fixtureId: GW1.fixtureId, playerId: HAVERTZ_PLAYER.playerId, stat: "assists" });
  expect((await gameweek1Of(HAVERTZ_PLAYER.playerId)).stats).not.toHaveProperty("assists");
  await expectRefused(admin.mutation(clearStat, { fixtureId: GW1.fixtureId, playerId: HAVERTZ_PLAYER.playerId, stat: "assists" }), matchStatEditRefusals.notSet);
});

test("S07.19: once the match has locked nobody can set or clear a stat by hand, and his points stand", async () => {
  const admin = await actingAs(t, ADMIN);
  await admin.mutation(setStat, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, stat: "goals_scored", value: 2 });
  await t.run((ctx) => insertLockedStatus(ctx, GW1.fixtureId, NOW));
  const before = await gameweek1Of(SAKA.playerId);

  await expectRefused(admin.mutation(setStat, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, stat: "goals_scored", value: 0 }), matchStatEditRefusals.locked);
  await expectRefused(admin.mutation(clearStat, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, stat: "goals_scored" }), matchStatEditRefusals.locked);
  expect(await gameweek1Of(SAKA.playerId)).toEqual(before);
});
