import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { refusals } from "../../../convex/shared/leagueAccess";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { siteScoringInGameweek } from "../../../convex/scoring/siteVersions";
import { scoreMatch } from "../../../convex/scoring/scoring";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { centreOf, EXAMPLE_SET } from "../../support/convex/scoring.example";
import { changeEveryRules, changeRules, HELD_FIRST_RULES, holdGameweeks, latestRules, NO_AREA_MINIMUMS, REORDERED_TIE_BREAKS, rulesIn, rulesRevision, rulesWith, TOTAL_POINTS } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import {
  actingAs,
  addManagers,
  adminCreatesLeague,
  COMMISSIONER,
  CO_COMMISSIONER,
  eventsIn,
  MANAGERS,
  TEST_LEAGUE_TEAMS,
  type TestConvex,
} from "../../support/convex/leagues.harness";
import { fakeResend, signInDeployment } from "../../support/convex/signIn.harness";

// A league's rules as data (#25): each league holds its own, a new one starts on the admin's
// defaults, a commissioner's change applies from the next gameweek, and an unsound one is refused.

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
  fakeResend();
});

/** A change made from the league's latest rules, as a screen opened just now makes it. */
const change = (leagueId: Id<"leagues">, rules = TOTAL_POINTS, email = COMMISSIONER) => changeRules(t, leagueId, rules, email);
/** The league's rules as League settings reads them for `email`. */
const settingsAs = async (leagueId: Id<"leagues">, email: string) => (await actingAs(t, email)).query(api.rules.leagueSettings.settings, { leagueId });
const defaults = () => t.run(async (ctx) => (await ctx.db.query("defaultLeagueRules").unique())?.rules);

describe("a new league", () => {
  test("starts on the first rules, from gameweek 1, which become the admin's defaults", async () => {
    const leagueId = await adminCreatesLeague(t);

    expect(await latestRules(t, leagueId)).toEqual({ fromGameweek: 1, rules: HELD_FIRST_RULES, revision: await rulesRevision(t, leagueId) });
    expect(await defaults()).toEqual(FIRST_RULES);
  });

  test("starts on the admin's defaults as they are when it's made, and keeps its own after", async () => {
    const before = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Before");
    await t.mutation(internal.rules.leagueRules.setDefaults, { rules: TOTAL_POINTS });
    const after = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "After");

    expect((await latestRules(t, before))?.rules).toEqual(HELD_FIRST_RULES);
    expect((await latestRules(t, after))?.rules).toEqual(TOTAL_POINTS);
  });

  /** The minimums the first league made from defaults holding `minimumByArea` starts on. */
  const startsOn = async (minimumByArea: LeagueRules["squad"]["minimumByArea"]) => {
    await t.mutation(internal.rules.leagueRules.setDefaults, { rules: rulesWith({ squad: { ...FIRST_RULES.squad, minimumByArea } }) });
    return (await latestRules(t, await adminCreatesLeague(t)))?.rules.squad.minimumByArea;
  };
  const NEW_LEAGUE = { ...NO_AREA_MINIMUMS, goalkeeper: 2, defence: 4, midfield: 3, attack: 2 };

  test("S03.13 starts on 2 keepers, 4 in defence, 3 in midfield and 2 in attack", async () => {
    expect((await latestRules(t, await adminCreatesLeague(t)))?.rules.squad.minimumByArea).toEqual(NEW_LEAGUE);
  });

  test("S03.13 starts on them too from defaults saved with none, a league already made keeping its own", async () => {
    const before = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Before");
    await changeEveryRules(t, before, (rules) => ({ ...rules, squad: { ...rules.squad, minimumByArea: null } }));

    expect(await startsOn(null)).toEqual(NEW_LEAGUE);
    expect((await latestRules(t, before))?.rules.squad.minimumByArea).toBeNull();
  });

  test.each([
    ["the admin's own", { ...NO_AREA_MINIMUMS, goalkeeper: 1 }],
    ["none, each saved as 0", NO_AREA_MINIMUMS],
  ])("S03.13 starts on %s when the defaults hold them", async (_, minimums) => {
    expect(await startsOn(minimums)).toEqual(minimums);
  });

  test("S22.10 a classic league is saved with no area minimums, and one made with them reads as having none; a normal league still starts on 2/4/3/2", async () => {
    const classic = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Classic", true);
    const savedRow = () => t.run(async (ctx) => (await ctx.db.query("leagueRules").withIndex("by_leagueId_and_fromGameweek", (q) => q.eq("leagueId", classic)).unique())!);
    expect((await savedRow()).rules?.squad.minimumByArea).toBeNull();
    expect((await latestRules(t, await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Normal")))?.rules.squad.minimumByArea).toEqual(NEW_LEAGUE);

    // A classic league made before #4420 was saved with the normal minimums.
    const row = await savedRow();
    await t.run((ctx) => ctx.db.patch("leagueRules", row._id, { rules: { ...row.rules!, squad: { ...row.rules!.squad, minimumByArea: NEW_LEAGUE } } }));
    expect((await latestRules(t, classic))?.rules.squad.minimumByArea).toBeNull();
  });
});

test("two leagues hold different rules side by side, and neither holds a scoring set, so a match is priced by the site's (#354; their tables: twoLeagues.test.ts)", async () => {
  const first = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "First");
  const second = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Second");
  await change(second, TOTAL_POINTS);

  expect((await latestRules(t, first))?.rules).toEqual(HELD_FIRST_RULES);
  expect((await latestRules(t, second))?.rules).toEqual(TOTAL_POINTS);
  const goalIn = async (leagueId: Id<"leagues">) => {
    expect(await rulesIn(t, leagueId, 1)).not.toHaveProperty("scoring");
    return scoreMatch({ minutes: 90, goals_scored: 1 }, await t.run((ctx) => siteScoringInGameweek(ctx, 1)), centreOf("defensiveMidfield")).total;
  };
  expect(await goalIn(first)).toBe(7);
  expect(await goalIn(second)).toBe(7);
});

test("a rules row saved before #354, carrying the league's own scoring, reads without it", async () => {
  const leagueId = await adminCreatesLeague(t);
  await t.run(async (ctx) => {
    await ctx.db.insert("leagueRules", { leagueId, fromGameweek: 1, rules: { ...TOTAL_POINTS, scoring: structuredClone(EXAMPLE_SET) as StoredScoringSet } });
  });

  expect((await latestRules(t, leagueId))?.rules).toEqual(TOTAL_POINTS);
  expect(await rulesIn(t, leagueId, 1)).toEqual(TOTAL_POINTS);
});

describe("a commissioner's change", () => {
  test("before gameweek 9's deadline applies from gameweek 9, and gameweek 8 keeps the old rules", async () => {
    await holdGameweeks(t, { next: 9 });
    const leagueId = await adminCreatesLeague(t);

    expect(await change(leagueId)).toBe(9);
    expect(await rulesIn(t, leagueId, 8)).toEqual(HELD_FIRST_RULES);
    expect(await rulesIn(t, leagueId, 9)).toEqual(TOTAL_POINTS);
    expect(await rulesIn(t, leagueId, PL_GAMEWEEKS)).toEqual(TOTAL_POINTS);
  });

  test("is filed for Mail with what changed and from when", async () => {
    await holdGameweeks(t, { next: 9 });
    const leagueId = await adminCreatesLeague(t);
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    await change(leagueId, rulesWith({ format: "totalPoints", doubleGameweek: "bestMatch" }), CO_COMMISSIONER);

    expect((await eventsIn(t, leagueId)).at(-1)).toEqual({
      by: CO_COMMISSIONER,
      kind: "rulesChanged",
      fromGameweek: 9,
      changed: ["format", "doubleGameweek"],
      was: { format: "headToHead", doubleGameweek: "bothMatches" },
      now: { format: "totalPoints", doubleGameweek: "bestMatch" },
    });
  });

  test("a second change before the deadline replaces the first, and both are filed", async () => {
    await holdGameweeks(t, { next: 9 });
    const leagueId = await adminCreatesLeague(t);
    await change(leagueId);
    await change(leagueId, rulesWith({ tieBreaks: REORDERED_TIE_BREAKS }));

    expect(await rulesIn(t, leagueId, 9)).toEqual(rulesWith({ tieBreaks: REORDERED_TIE_BREAKS }));
    expect(await rulesIn(t, leagueId, 8)).toEqual(HELD_FIRST_RULES);
    const filed = (await eventsIn(t, leagueId)).filter((event) => event.kind === "rulesChanged");
    expect(filed.map((event) => event.kind === "rulesChanged" && event.changed)).toEqual([["format"], ["format", "tieBreaks"]]);
  });

  test.each(["draft", "trades", "instructions", "classics"] as const)(
    "on rules saved without their %s, a save with the first rules' value names only what else changed (#1742)",
    async (part) => {
      const leagueId = await adminCreatesLeague(t);
      await t.run(async (ctx) => {
        for (const row of await ctx.db.query("leagueRules").collect()) {
          const { [part]: _part, ...older } = row.rules!;
          await ctx.db.patch("leagueRules", row._id, { rules: older });
        }
      });
      await change(leagueId, rulesWith({ format: "totalPoints" }));

      expect((await eventsIn(t, leagueId)).at(-1)).toMatchObject({ kind: "rulesChanged", changed: ["format"] });
    },
  );

  test("S03.4: the odd team out is no rule, so a save naming a bye is refused", async () => {
    const leagueId = await adminCreatesLeague(t);
    const withBye = { ...FIRST_RULES, oddTeamOut: "bye" } as unknown as LeagueRules;
    await expect(change(leagueId, withBye)).rejects.toThrow(/oddTeamOut/);
  });

  test("games a gameweek are changed like any other rule, and refused, with the reason, below 1", async () => {
    const leagueId = await adminCreatesLeague(t);
    await change(leagueId, rulesWith({ gamesPerGameweek: 2 }));
    expect((await latestRules(t, leagueId))?.rules.gamesPerGameweek).toBe(2);

    await expectRefused(
      change(leagueId, rulesWith({ gamesPerGameweek: 0 })),
      "The head-to-head games each team plays a gameweek must be a whole number, 1 or more, not 0.",
    );
  });

  test("the same rules again change nothing and file nothing", async () => {
    const leagueId = await adminCreatesLeague(t);
    const eventsBefore = await eventsIn(t, leagueId);

    expect(await change(leagueId, structuredClone(HELD_FIRST_RULES))).toBe(1);
    expect(await eventsIn(t, leagueId)).toEqual(eventsBefore);
  });

  test("an unsound rule is refused with the reason, and nothing is saved", async () => {
    const leagueId = await adminCreatesLeague(t);
    const unsound = rulesWith({ areaLimits: { ...FIRST_RULES.areaLimits, attack: { minimum: 3, maximum: 2 } } });

    await expectRefused(change(leagueId, unsound), "On the pitch, attack's minimum, 3, is above its maximum, 2.");
    expect((await latestRules(t, leagueId))?.rules).toEqual(HELD_FIRST_RULES);
  });

  test("a rule of the wrong shape is refused before it is read", async () => {
    const leagueId = await adminCreatesLeague(t);
    const wrongShape = { ...FIRST_RULES, format: "knockout" } as unknown as typeof FIRST_RULES;

    await expect(change(leagueId, wrongShape)).rejects.toThrow(/knockout/);
  });

  test("is refused to a manager, who can still read the rules", async () => {
    const leagueId = await adminCreatesLeague(t);
    await addManagers(t, leagueId, [MANAGERS[0]]);

    await expectRefused(change(leagueId, TOTAL_POINTS, MANAGERS[0]), refusals.notRunner);
    expect((await settingsAs(leagueId, MANAGERS[0])).part.format).toBe(HELD_FIRST_RULES.format);
  });
});

test("someone outside the league can't read its rules", async () => {
  const leagueId = await adminCreatesLeague(t);
  await expectRefused(settingsAs(leagueId, MANAGERS[1]), refusals.notInLeague);
});

test("an unsound set of defaults is refused with the reason, and the defaults stay", async () => {
  await adminCreatesLeague(t);
  const unsound = rulesWith({ deadline: { minutesBeforeFirstKickoff: -1 } });

  await expectRefused(
    t.mutation(internal.rules.leagueRules.setDefaults, { rules: unsound }),
    "The deadline's minutes before the first kickoff must be a whole number, 0 or more, not -1.",
  );
  expect(await defaults()).toEqual(FIRST_RULES);
});

test("defaults set before any league is made are the first league's rules", async () => {
  await t.mutation(internal.rules.leagueRules.setDefaults, { rules: TOTAL_POINTS });
  const leagueId = await adminCreatesLeague(t);

  expect((await latestRules(t, leagueId))?.rules).toEqual(TOTAL_POINTS);
});
