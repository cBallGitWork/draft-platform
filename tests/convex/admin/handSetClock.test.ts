import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { ADMIN, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, SAKA, completeRecord, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { EXAMPLE_SET } from "../../support/convex/scoring.example";
import { GW1 } from "../../support/convex/seasonPoints.harness";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";

// Where the line of a card or an assist the admin sets by hand falls (spec/07 `S07.17`, spec/10
// `S10.24`; #4633): his figure keeps the match clock he set it at while it is played, and none once
// it is past full time, so its line falls at the end of the match (matchup/handSetLines.ts).

const { saveStats } = api.admin.matchStatEdits;
const MINUTE = 62;

let t: TestConvex;
beforeEach(async () => {
  ({ t } = await freshLeague({ managers: [] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [SAKA]);
    await ctx.db.insert("fixtures", GW1);
    await holdSiteScoring(ctx, { scoring: structuredClone(EXAMPLE_SET) as StoredScoringSet, kind: "fix" });
    await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, GW1.fixtureId, { minutes: MINUTE }));
    await ctx.db.insert("matchScores", { fixtureId: GW1.fixtureId, state: "live", homeGoals: 0, awayGoals: 0, minutes: MINUTE, readBy: "live", readAt: GW1.kickoff, competition: PREMIER_LEAGUE });
  });
});

const setRed = async () => (await actingAs(t, ADMIN)).mutation(saveStats, { fixtureId: GW1.fixtureId, playerId: SAKA.playerId, figures: [{ stat: "red_cards", value: 1 }] });
/** His figure's match clock, null where it keeps none (a run hands back no undefined). */
const figureClock = () => t.run(async (ctx) => (await ctx.db.query("matchStatEdits").unique())?.minute ?? null);

test("S07.17 S10.24 a red card the admin sets while the match is played keeps the match clock it was set at", async () => {
  await setRed();

  expect(await figureClock()).toBe(MINUTE);
});

test("S07.17 S10.24 a red card he sets again after full time keeps no clock, so its line falls at the end of the match", async () => {
  await setRed();
  await t.run((ctx) => ctx.db.insert("matchStatsStatus", { fixtureId: GW1.fixtureId, competition: PREMIER_LEAGUE, state: "provisional", fullTimeAt: GW1.kickoff, lastReadAt: GW1.kickoff }));

  await setRed();

  expect(await figureClock()).toBeNull();
});
