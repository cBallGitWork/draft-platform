import { beforeEach, expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { FIRST_GAMEWEEK } from "../../../convex/gameweeks/usedGameweeks";
import { holdGameweeks, NEXT, rulesIn } from "../../support/convex/leagueRules.harness";
import { adminCreatesLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { fakeResend, signInDeployment } from "../../support/convex/signIn.harness";

// #4454: a deployment whose first league was made before 5 Nov 2026 holds that day's first rules as
// the admin's defaults, which every new league copies: waivers on Tuesday at 23:00 and 21 presets.

const ADDED_SINCE = ["3-6-1", "2-3-5", "2-3-2-3"];
const WEDNESDAY_AND_THURSDAY = [
  { day: "wednesday", hour: 18, minute: 0 },
  { day: "thursday", hour: 18, minute: 0 },
];

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
  fakeResend();
  await holdGameweeks(t, { next: NEXT });
});

/** Makes the first league, then saves the admin's defaults as `changed` makes them. */
async function defaultsSavedAs(changed: (rules: LeagueRules) => LeagueRules): Promise<void> {
  await adminCreatesLeague(t);
  await t.run(async (ctx) => {
    const row = (await ctx.db.query("defaultLeagueRules").unique())!;
    await ctx.db.patch("defaultLeagueRules", row._id, { rules: changed(row.rules as LeagueRules) });
  });
}

const october = (rules: LeagueRules): LeagueRules => ({
  ...rules,
  waivers: { ...rules.waivers, runs: [{ day: "tuesday", hour: 23, minute: 0 }] },
  presets: rules.presets.filter(({ name }) => !ADDED_SINCE.includes(name)),
});

const migrate = () => t.mutation(internal.migrations.defaultsUpToDate.bringDefaultsUpToDate, {});
const nextLeagueRules = async () => rulesIn(t, await adminCreatesLeague(t, undefined, "Next League"), FIRST_GAMEWEEK);

test("S08.22 S05.38 a league made after the one-off on October's defaults runs waivers Wednesday and Thursday 18:00 with all 24 formations", async () => {
  await defaultsSavedAs(october);
  expect((await nextLeagueRules()).presets).toHaveLength(21);

  expect(await migrate()).toEqual({ runsMoved: true, presetsAdded: ADDED_SINCE });
  const rules = await nextLeagueRules();

  expect(rules.waivers.runs).toEqual(WEDNESDAY_AND_THURSDAY);
  expect(rules.presets).toHaveLength(24);
  expect(rules.presets.map(({ name }) => name)).toEqual(expect.arrayContaining(ADDED_SINCE));
});

test("S08.22 defaults on run times the admin set stay on them", async () => {
  const sunday = [{ day: "sunday" as const, hour: 9, minute: 30 }];
  await defaultsSavedAs((rules) => ({ ...rules, waivers: { ...rules.waivers, runs: sunday } }));

  expect(await migrate()).toEqual({ runsMoved: false, presetsAdded: [] });
  expect((await nextLeagueRules()).waivers.runs).toEqual(sunday);
});

test("S05.38 running the one-off again changes nothing", async () => {
  await defaultsSavedAs(october);
  await migrate();

  expect(await migrate()).toEqual({ runsMoved: false, presetsAdded: [] });
  expect((await nextLeagueRules()).presets).toHaveLength(24);
});
