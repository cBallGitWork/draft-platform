import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { scoreMatch } from "../../../convex/scoring/scoring";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { DAY_MS } from "../../../convex/shared/time";
import { ARSENAL, COVENTRY, completeRecord, insertClubs, insertPlayers, setLines } from "../../support/convex/footballRows.harness";
import { actingAs, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { EXAMPLE_SET, GOAL_AND_ASSIST } from "../../support/convex/scoring.example";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { ATTACK } from "../../support/convex/teamPoints.harness";

// A player's slot card in a classic league (spec/22): no roles to pick, and his matches priced with
// classic's own set by his line's row, whatever slot he stands in.

const NOW = Date.parse("2026-10-01T12:00:00Z");
const FORWARD = { code: 1003, name: "Forward", fullName: "Forward", clubCode: ARSENAL.code, news: "", chanceOfPlaying: null, positions: ["ST" as const] };
const LAST_WEEK = { code: 100, gameweek: 1, homeClubCode: ARSENAL.code, awayClubCode: COVENTRY.code, kickoff: NOW - 7 * DAY_MS };

test("S22.8 S22.19 a classic league's card offers no roles, and prices his match by his line's row of classic's set", async () => {
  const { t, leagueId } = await freshLeague({ managers: [ANN], classic: true });
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, COVENTRY]);
    await insertPlayers(ctx, [FORWARD]);
    await ctx.db.insert("fixtures", LAST_WEEK);
    await holdSiteScoring(ctx, { scoring: EXAMPLE_SET as StoredScoringSet, kind: "fix" });
    await ctx.db.insert("playerMatchStats", completeRecord(FORWARD.code, LAST_WEEK.code, GOAL_AND_ASSIST));
    // A striker by his positions, but the admin has him in attacking midfield.
    await setLines(ctx, new Map([[FORWARD.code, "AM"]]));
  });

  const [{ card }] = await (await actingAs(t, ANN)).query(api.lineup.roleCard.forSlot, { leagueId, playerCode: FORWARD.code, cell: ATTACK, formation: [ATTACK], hour: NOW });

  expect(card.roles).toEqual([]);
  expect(card.matches).toEqual([expect.objectContaining({ base: scoreMatch(GOAL_AND_ASSIST, CLASSIC_SCORING, "AM").total, roles: [] })]);
});
