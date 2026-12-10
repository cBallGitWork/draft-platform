import { describe, expect, test } from "vitest";
import { inForceAt, isWaiting, versionInGameweek } from "../../../convex/scoring/siteVersions";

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

// Which version a gameweek scores under once a fix is made mid-gameweek (#3362): the gameweek's
// site deadline is AT, and a fix reaches it until it first goes final.
const PATCH_BEFORE = { kind: "patch" as const, takesEffectAt: AT - 100 };
const FIX_MID = { kind: "fix" as const, takesEffectAt: AT + 100 };
const PATCH_AFTER = { kind: "patch" as const, takesEffectAt: AT + 200 };
const FIX_LATER = { kind: "fix" as const, takesEffectAt: AT + 300 };
const UNDER_WAY = { deadline: AT, fixesUntil: Infinity };
/** Went final between FIX_MID and FIX_LATER: a gameweek reopened since keeps the moment. */
const WENT_FINAL = { deadline: AT, fixesUntil: AT + 150 };

describe("the version a gameweek scores under", () => {
  test("S14.39: the gameweek under way gets a fix made mid-gameweek", () => {
    expect(versionInGameweek([PATCH_BEFORE, FIX_MID], UNDER_WAY)).toBe(FIX_MID);
  });

  test("S14.39: a final gameweek keeps its version", () => {
    expect(versionInGameweek([PATCH_BEFORE, FIX_MID], { deadline: AT, fixesUntil: AT + 50 })).toBe(PATCH_BEFORE);
  });

  test("S14.41: a reopened gameweek keeps the version it went final under, a fix since never reaching it", () => {
    expect(versionInGameweek([PATCH_BEFORE, FIX_MID, FIX_LATER], WENT_FINAL)).toBe(FIX_MID);
  });

  test("S14.1: a patch still starts at its deadline, and a fix made after it never carries it into the gameweek under way", () => {
    expect(versionInGameweek([PATCH_BEFORE, PATCH_AFTER, FIX_LATER], UNDER_WAY)).toBe(PATCH_BEFORE);
    expect(versionInGameweek([PATCH_BEFORE, PATCH_AFTER, FIX_LATER], { deadline: PATCH_AFTER.takesEffectAt, fixesUntil: Infinity })).toBe(FIX_LATER);
  });
});
