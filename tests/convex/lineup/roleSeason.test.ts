import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { refusals } from "../../../convex/shared/leagueAccess";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { roleStatName } from "../../../convex/lineup/roleStatWords";
import { LEAST_MATCHES_RATED } from "../../../convex/shared/starsShape";
import { ANN, OUTSIDER, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { EXAMPLE_SET, pricedRole } from "../../support/convex/scoring.example";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { expectRefused } from "../../support/convex/test.harness";

// The role card's "His season" (spec/05 S05.87): per 90 this season, ranked among everyone who can
// play the area with 3 counted matches.

const SEASON = 2026;
const HIM = 1;
const SET = { ...structuredClone(EXAMPLE_SET), roles: [pricedRole("poacher", "goals_scored", 1), pricedRole("falseNine", "assists", 2)] } as StoredScoringSet;

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN] }));
  await t.run((ctx) => holdSiteScoring(ctx, { scoring: SET, kind: "fix" }));
});

/** A player rated a poacher in `area` on `matches` matches, with these totals in `season`. */
const hold = (playerCode: number, stats: Record<string, number>, { matches = LEAST_MATCHES_RATED, area = "attack" as "attack" | "defence", season = SEASON } = {}) =>
  t.run(async (ctx) => {
    await ctx.db.insert("playerRoleStars", { playerCode, matches, ratings: [{ area, role: "poacher", perMatch: 1, stars: 3 }] });
    await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season, playerCode, stats });
  });

const seasonAs = async (email: string) => (await actingAs(t, email)).query(api.lineup.roleSeason.inArea, { leagueId, playerCode: HIM, area: "attack" });
const goals = roleStatName("goals_scored");
const handBalls = roleStatName("hand_ball");

test("S05.87 he is ranked per 90, most first for a reward and fewest first for a cost, level men sharing a place", async () => {
  await hold(HIM, { minutes: 180, goals_scored: 2, hand_ball: 2 });
  await hold(2, { minutes: 90, goals_scored: 2 }); // More goals per 90, though no more in all.
  await hold(3, { minutes: 360, goals_scored: 4, hand_ball: 4 }); // Level with him on both.
  await hold(4, { minutes: 900, goals_scored: 5, hand_ball: 30 });
  expect(await seasonAs(ANN)).toEqual({
    of: 4,
    roles: [{ role: "poacher", rewards: [{ name: goals, perNinety: 1, place: 2 }], punishes: [{ name: handBalls, perNinety: 1, place: 2 }] }],
  });
});

test("S05.87 only those who can play the area, with 3 counted matches and minutes this season, are ranked", async () => {
  await hold(HIM, { minutes: 90, goals_scored: 1 });
  await hold(2, { minutes: 90, goals_scored: 9 }, { matches: LEAST_MATCHES_RATED - 1 });
  await hold(3, { minutes: 90, goals_scored: 9 }, { area: "defence" });
  await hold(4, { minutes: 90, goals_scored: 9 }, { season: SEASON - 1 });
  const { of, roles } = await seasonAs(ANN);
  expect(of).toBe(1);
  expect(roles[0].rewards).toEqual([{ name: goals, perNinety: 1, place: 1 }]);
});

test("S05.87 with too few matches he has his figures and no rank; with no match, none at all", async () => {
  expect(await seasonAs(ANN)).toEqual({ of: 0, roles: [] });
  await hold(HIM, { minutes: 90, goals_scored: 1 }, { matches: LEAST_MATCHES_RATED - 1 });
  expect((await seasonAs(ANN)).roles[0].rewards).toEqual([{ name: goals, perNinety: 1, place: null }]);
});

test("someone who runs no team in the league is refused", async () => {
  await expectRefused(seasonAs(OUTSIDER), refusals.runsNoTeam);
});
