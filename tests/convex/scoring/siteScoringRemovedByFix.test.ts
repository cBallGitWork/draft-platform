import { describe, expect, test } from "vitest";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { siteScoringRefusals } from "../../../convex/scoring/siteScoring";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ADMIN } from "../../support/convex/leagues.harness";
import { fixAs, inGameweek, t, useSiteScoringDeployment, versions } from "../../support/convex/siteScoring.harness";

// The admin's fix never takes a category away, one of a pair for a stat included: a category goes
// only by a patch, with its week's notice (spec/14 S14.34; Craig, 30 Nov 2026: "Patch only"). A
// lone category taken away, and the rest of the fix, are in siteScoring.test.ts.

useSiteScoringDeployment();

describe("S14.34: two categories for one stat, goals and a hat-trick bonus (Craig, 11 Nov 2026, on #1616: a pair is allowed)", () => {
  const hatTrick = (points: number) => ({ shape: "bands", stat: "goals_scored", stack: false, values: { all: [{ atLeast: 3, points }] } });
  const withPair = (points: number) => ({ ...structuredClone(FIRST_SCORING), rules: [...structuredClone(FIRST_SCORING.rules), hatTrick(points)] }) as StoredScoringSet;

  test("a fix that drops one of the pair is refused, naming it, and saves nothing", async () => {
    await holdGameweeks(t, { next: 9 });
    await fixAs(ADMIN, withPair(5));

    await expectRefused(fixAs(ADMIN, structuredClone(FIRST_SCORING)), siteScoringRefusals.removedByFix("Goals"));
    expect(await versions()).toBe(1);
    expect(await inGameweek(9)).toEqual(withPair(5));
  });

  test("a fix that only changes one of the pair's values still saves", async () => {
    await holdGameweeks(t, { next: 9 });
    await fixAs(ADMIN, withPair(5));

    await fixAs(ADMIN, withPair(8));
    expect(await inGameweek(9)).toEqual(withPair(8));
  });
});
