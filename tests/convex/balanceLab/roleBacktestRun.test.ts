import { describe, expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { FIRST_SCORING_WITH_ROLES } from "../../../convex/scoring/draftedRoleAdjustments";
import { holdSiteScoring, t, TODAY, useSiteScoringDeployment } from "../../support/convex/siteScoring.harness";

// The redrawn roles' backtest from one command (#1446; spec/05 S05.10, S05.33): the site's latest
// set over the past seasons, each past man and his positions on the one Sportmonks id (S20.39).

useSiteScoringDeployment();

const WINGER = 9010;
const CENTRE_FORWARD = 9011;
/** A past man Sportmonks has given no positions, so every role in his slot counts his start. */
const NO_POSITIONS = 9012;

/** Two starts up front in 2024/25: one by a man Sportmonks has as a winger, one by a
 *  centre-forward, each with a goal and two shots on target. */
const holdPastStarts = () =>
  t.run(async (ctx) => {
    await holdSiteScoring(ctx, { scoring: FIRST_SCORING_WITH_ROLES, kind: "fix", at: TODAY - 1 });
    for (const [man, label] of [
      [WINGER, "Right Wing"],
      [CENTRE_FORWARD, "Centre Forward"],
    ] as const) {
      const stats = { goals_scored: 1, ontarget_scoring_att: 2, big_chance_missed: 0 };
      await ctx.db.insert("pastPlayerMatchStats", { season: 2024, playerCode: man, fplPosition: 4, match: { kickoff: 1, club: "Leeds", startingPosition: "ST", stats } });
      await ctx.db.insert("playerPositions", { code: man, plLabel: label, starts: [], approved: [], set: [], removed: [] });
    }
  });

describe("the backtest's one command", () => {
  test("S05.11 S05.29 S05.10 prints every role of the site's set, a winger's start up front left out of poacher's, and a failing role refitted", async () => {
    await holdPastStarts();

    const { lines, averages } = await t.action(internal.balanceLab.roleBacktestRun.run, {});

    // The striker's 2 × 1 goal + 2 shots on target is 4, past poacher's three bars at 2, 3 and 4: +3.
    expect(lines).toContain("ST poacher: 1 starts, average 3, target 0.5, fail");
    expect(lines).toContain("Refitted, old → new:");
    expect(lines.some((line) => line.startsWith("ST poacher: bonus bars 2, 3, 4"))).toBe(true);
    expect(averages).toContainEqual({ role: "poacher", slot: "ST", target: 0.5, starts: 1, average: 3 });
  });

  test("S05.29 a past man with no positions held counts for every role in his slot", async () => {
    await holdPastStarts();
    await t.run((ctx) =>
      ctx.db.insert("pastPlayerMatchStats", { season: 2024, playerCode: NO_POSITIONS, fplPosition: 4, match: { kickoff: 2, club: "Leeds", startingPosition: "ST", stats: { goals_scored: 0, ontarget_scoring_att: 0, big_chance_missed: 0 } } }),
    );

    const { averages } = await t.action(internal.balanceLab.roleBacktestRun.run, {});

    expect(averages).toContainEqual({ role: "poacher", slot: "ST", target: 0.5, starts: 2, average: 1.5 });
  });
});
