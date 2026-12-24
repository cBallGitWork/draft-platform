import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { draftedLeague, twoSeasons, type DraftedLeague } from "../../support/convex/testGameweeks.harness";
import { SLOW_TEST, type TestConvex } from "../../support/convex/test.harness";

// The e2e run's wait for its drafted league (spec/20, S20.17; #3926): it is drafted only once every
// team's lineup has its eleven, so the first test to open Tactics never finds an empty pitch.

vi.setConfig({ testTimeout: SLOW_TEST.timeout });

let t: TestConvex;
let league: DraftedLeague;
beforeEach(async () => {
  t = await twoSeasons();
  league = await draftedLeague(t);
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
});

const isDrafted = () => t.query(internal.e2e.draftedLeague.isDrafted, { leagueId: league.leagueId });

test("S20.17: a league whose draft is over and whose every team has eleven starters is drafted", async () => {
  expect(await isDrafted()).toBe(true);
});

test("S20.17: a league whose draft is over is not drafted while a team's lineup has every man on the bench", async () => {
  await t.run(async (ctx) => {
    const rows = await ctx.db
      .query("lineups")
      .withIndex("by_leagueId_and_teamId_and_fromGameweek", (q) => q.eq("leagueId", league.leagueId).eq("teamId", league.teams[0]))
      .collect();
    for (const row of rows) await ctx.db.patch("lineups", row._id, { starters: [], bench: [...row.starters.map(({ playerCode }) => playerCode), ...row.bench] });
  });
  expect(await isDrafted()).toBe(false);
});
