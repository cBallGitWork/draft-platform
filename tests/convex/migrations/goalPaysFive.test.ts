import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { FIRST_ROLE_OWN_STATS, FIRST_ROLES } from "../../../convex/scoring/draftedRoleAdjustments";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { holdSiteScoring, inGameweek, lettersCount, t, TODAY, useSiteScoringDeployment, versions } from "../../support/convex/siteScoring.harness";

// A goal pays every outfield man 5 (spec/14 S14.50; Craig, 1 Jan 2027: "Yes, change it").

useSiteScoringDeployment();

const add = () => t.mutation(internal.migrations.goalPaysFive.add, {});
const goalsIn = (set: Awaited<ReturnType<typeof inGameweek>>) => set.rules.find(({ stat }) => stat === "goals_scored")?.values;
const FIVE = { goalkeeper: 10, defence: 5, defensiveMidfield: 5, midfield: 5, attackingMidfield: 5, attack: 5 };

test("S14.50: a goal pays 5 in every outfield area and 10 in goal from the next gameweek not begun, the gameweeks before unmoved, with no letter", async () => {
  await holdGameweeks(t, { next: 9 });

  expect(await add()).toEqual({ name: "26_27.1", fromGameweek: 9 });
  expect(await inGameweek(8)).toEqual(FIRST_SCORING);
  expect(goalsIn(await inGameweek(9))).toEqual({ byArea: FIVE });
  expect(await lettersCount(t)).toBe(0);
});

test("S14.50: every other rule and the roles stay as the set holds them, and a second run changes nothing", async () => {
  await holdGameweeks(t, { next: 9 });
  const before = { ...FIRST_SCORING, ownStats: [...FIRST_ROLE_OWN_STATS], roles: [...FIRST_ROLES] };
  await t.run((ctx) => holdSiteScoring(ctx, { scoring: before, kind: "fix", at: TODAY - 1 }));

  expect((await add())?.name).toBe("26_27.2");
  const after = await inGameweek(9);
  expect({ ...after, rules: after.rules.filter(({ stat }) => stat !== "goals_scored") }).toEqual({ ...before, rules: before.rules.filter(({ stat }) => stat !== "goals_scored") });
  expect(after.rules).toHaveLength(before.rules.length);
  expect(await add()).toBeNull();
  expect(await versions()).toBe(2);
});

test("S14.50: a set that prices goals another way is left alone, and says so", async () => {
  await holdGameweeks(t, { next: 9 });
  const one = { ...FIRST_SCORING, rules: FIRST_SCORING.rules.map((rule) => (rule.stat === "goals_scored" ? { shape: "perAction" as const, stat: rule.stat, values: { all: 4 } } : rule)) };
  await t.run((ctx) => holdSiteScoring(ctx, { scoring: one, kind: "fix", at: TODAY - 1 }));

  await expect(add()).rejects.toThrow("doesn't price goals by area");
  expect(await versions()).toBe(1);
});
