import { describe, expect, test } from "vitest";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";
import { inForceAt, isWaiting, latestSiteScoring, setOf, siteScoringAt, siteVersions, versionInGameweek } from "../../../convex/scoring/siteVersions";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { documentsReadBy, freshConvex } from "../../support/convex/test.harness";

// The one rule for when a scoring version starts counting (#1726): exactly at its moment it is in force.
const AT = 1_000;
const EARLIER = { takesEffectAt: AT - 1 };
const EXACTLY = { takesEffectAt: AT };
const LATER = { takesEffectAt: AT + 1 };

describe("when a site scoring version counts", () => {
  test("one taking effect exactly at the moment is in force, not waiting (S14.1)", () => {
    expect(isWaiting(EXACTLY, AT)).toBe(false);
    expect(inForceAt([EARLIER, EXACTLY, LATER], AT)).toBe(EXACTLY);
  });

  test("one still to come waits, and the one before it is in force", () => {
    expect(isWaiting(LATER, AT)).toBe(true);
    expect(inForceAt([EARLIER, LATER], AT)).toBe(EARLIER);
  });

  test("before any version, none is in force", () => {
    expect(inForceAt([LATER], AT)).toBeUndefined();
  });
});

describe("reading one version's set", () => {
  /** A set told apart by its points for an assist. */
  const setNumbered = (number: number): StoredScoringSet => ({ rules: [{ shape: "perAction", stat: "assists", values: { all: number } }], wholePointsOnly: true });

  test("before any version, it is the first set", async () => {
    const t = freshConvex();
    expect(await t.run(async (ctx) => [await latestSiteScoring(ctx), await siteScoringAt(ctx, AT)])).toEqual([FIRST_SCORING, FIRST_SCORING]);
  });

  test("the one in force at a moment is `inForceAt`'s pick, the latest the last to take effect, and each reads one version", async () => {
    const t = freshConvex();
    // Held out of order, two of them at one moment.
    const moments = [LATER, EARLIER, EXACTLY, EXACTLY].map(({ takesEffectAt }) => takesEffectAt);
    await t.run(async (ctx) => {
      for (const [number, at] of moments.entries()) await holdSiteScoring(ctx, { scoring: setNumbered(number), kind: "fix", number, at });
    });
    const history = await t.run(siteVersions);

    expect(await documentsReadBy(t, latestSiteScoring)).toEqual({ output: setOf(history.at(-1)), documents: 1 });
    for (const at of [AT - 1, AT, AT + 1, AT + 2]) {
      expect(await documentsReadBy(t, (ctx) => siteScoringAt(ctx, at))).toEqual({ output: setOf(inForceAt(history, at)), documents: 1 });
    }
    expect(await t.run((ctx) => siteScoringAt(ctx, AT - 2))).toEqual(FIRST_SCORING);
  });
});

// Which version a gameweek scores under once a fix is made mid-gameweek (#3362): the gameweek's
// site deadline is AT, and a fix reaches it until it first goes final.
const PATCH_BEFORE = { kind: "patch" as const, takesEffectAt: AT - 100 };
const FIX_MID = { kind: "fix" as const, takesEffectAt: AT + 100 };
const PATCH_AFTER = { kind: "patch" as const, takesEffectAt: AT + 200 };
const FIX_LATER = { kind: "fix" as const, takesEffectAt: AT + 300 };
/** The gameweek the moments below are for. */
const GAMEWEEK = { gameweek: 10, season: 2026 };
const UNDER_WAY = { ...GAMEWEEK, deadline: AT, fixesUntil: Infinity };
/** Went final between FIX_MID and FIX_LATER: a gameweek reopened since keeps the moment. */
const WENT_FINAL = { ...GAMEWEEK, deadline: AT, fixesUntil: AT + 150 };

describe("the version a gameweek scores under", () => {
  test("S14.39: the gameweek under way gets a fix made mid-gameweek", () => {
    expect(versionInGameweek([PATCH_BEFORE, FIX_MID], UNDER_WAY)).toBe(FIX_MID);
  });

  test("S14.39: a final gameweek keeps its version", () => {
    expect(versionInGameweek([PATCH_BEFORE, FIX_MID], { ...GAMEWEEK, deadline: AT, fixesUntil: AT + 50 })).toBe(PATCH_BEFORE);
  });

  test("S14.41: a reopened gameweek keeps the version it went final under, a fix since never reaching it", () => {
    expect(versionInGameweek([PATCH_BEFORE, FIX_MID, FIX_LATER], WENT_FINAL)).toBe(FIX_MID);
  });

  test("S14.1: a patch still starts at its deadline, and a fix made after it never carries it into the gameweek under way", () => {
    expect(versionInGameweek([PATCH_BEFORE, PATCH_AFTER, FIX_LATER], UNDER_WAY)).toBe(PATCH_BEFORE);
    expect(versionInGameweek([PATCH_BEFORE, PATCH_AFTER, FIX_LATER], { ...GAMEWEEK, deadline: PATCH_AFTER.takesEffectAt, fixesUntil: Infinity })).toBe(FIX_LATER);
  });

  test("S14.26: a patch from a later gameweek pulled back to this one's deadline never reaches it, nor a fix made from it", () => {
    const fromNext = { kind: "patch" as const, takesEffectAt: AT, gameweek: 11, season: 2026 };
    const fromThis = { ...fromNext, gameweek: 10 };
    const lastSeason = { ...fromNext, gameweek: 30, season: 2025 };
    expect(versionInGameweek([PATCH_BEFORE, fromNext, FIX_LATER], UNDER_WAY)).toBe(PATCH_BEFORE);
    expect(versionInGameweek([PATCH_BEFORE, fromThis, FIX_LATER], UNDER_WAY)).toBe(FIX_LATER);
    expect(versionInGameweek([PATCH_BEFORE, lastSeason], UNDER_WAY)).toBe(lastSeason);
  });
});
