import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { scoredSinceMade } from "../../../convex/gameweekScorer/gameweekScores";
import { classicLocked, formatLocked } from "../../../convex/rules/formatLock";
import { HOUR_MS } from "../../../convex/shared/time";
import { changeRules, HELD_FIRST_RULES, holdGameweeks, latestRules, REORDERED_TIE_BREAKS, rulesIn, rulesWith, TOTAL_POINTS } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { addManager, adminCreatesLeague, ANN, filledByHand, type TestConvex } from "../../support/convex/leagues.harness";
import { fakeResend, signInDeployment } from "../../support/convex/signIn.harness";

// The format is locked once the league's first gameweek has begun (S03.1; Craig, 6 Nov 2026; #275): one
// table with one meaning all season. Before then it changes like any other rule.

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
  fakeResend();
});

const KICKS_OFF_IN = 2 * HOUR_MS;
const change = (leagueId: Id<"leagues">, rules = TOTAL_POINTS) => changeRules(t, leagueId, rules);
/** A league whose squads were filled by hand, so its gameweeks begin with no draft (S04.53). */
const leagueFilledByHand = async () => {
  const leagueId = await adminCreatesLeague(t);
  await addManager(t, leagueId, ANN);
  await filledByHand(t, leagueId);
  return leagueId;
};
/** Moves the clock past gameweek 1's kickoff, so it has begun. */
const gameweekOneBegins = () => vi.setSystemTime(Date.now() + KICKS_OFF_IN + HOUR_MS);

describe("a format change", () => {
  test("before the league's first gameweek begins is saved, from that gameweek", async () => {
    await holdGameweeks(t, { next: 1, kicksOffIn: KICKS_OFF_IN });
    const leagueId = await adminCreatesLeague(t);

    expect(await change(leagueId)).toBe(1);
    expect(await rulesIn(t, leagueId, 1)).toEqual(TOTAL_POINTS);
  });

  test("once the league's first gameweek has begun is refused, saying why, and the format stays", async () => {
    await holdGameweeks(t, { next: 1, kicksOffIn: KICKS_OFF_IN });
    const leagueId = await leagueFilledByHand();
    gameweekOneBegins();

    await expectRefused(change(leagueId), formatLocked("headToHead"));
    expect((await latestRules(t, leagueId))?.rules).toEqual(HELD_FIRST_RULES);
  });

  test("locks total points too, while the rest of the rules still change from the next gameweek", async () => {
    await holdGameweeks(t, { next: 1, kicksOffIn: KICKS_OFF_IN });
    const leagueId = await leagueFilledByHand();
    await change(leagueId);
    gameweekOneBegins();

    await expectRefused(change(leagueId, HELD_FIRST_RULES), formatLocked("totalPoints"));
    const tieBreaks = { ...TOTAL_POINTS, tieBreaks: REORDERED_TIE_BREAKS };
    expect(await change(leagueId, tieBreaks)).toBe(2);
    expect(await rulesIn(t, leagueId, 2)).toEqual(tieBreaks);
  });

  describe("S03.1 with a deadline already gone for gameweek 1, so the save counts from gameweek 2 (#4434)", () => {
    const TEN_HOURS = 10 * HOUR_MS;
    const DAY_BEFORE = rulesWith({ deadline: { minutesBeforeFirstKickoff: 24 * 60 } });

    test("S03.1 saved with the format before gameweek 1's deadline goes through, and the season plays the new format", async () => {
      await holdGameweeks(t, { next: 1, kicksOffIn: TEN_HOURS });
      const leagueId = await adminCreatesLeague(t);

      expect(await change(leagueId, { ...DAY_BEFORE, format: "totalPoints" })).toBe(2);
      expect((await latestRules(t, leagueId))?.rules.format).toBe("totalPoints");
    });

    test("S03.1 saved on its own first, the format saved after it goes through, the deadline put back or not", async () => {
      await holdGameweeks(t, { next: 1, kicksOffIn: TEN_HOURS });
      const kept = await adminCreatesLeague(t, undefined, "Kept League");
      const putBack = await adminCreatesLeague(t, undefined, "Put Back League");
      await change(kept, DAY_BEFORE);
      await change(putBack, DAY_BEFORE);

      expect(await change(kept, { ...DAY_BEFORE, format: "totalPoints" })).toBe(2);
      expect(await change(putBack, TOTAL_POINTS)).toBe(2);
      expect((await latestRules(t, putBack))?.rules).toEqual(TOTAL_POINTS);
    });

    test("S03.1 once gameweek 1's deadline has passed, the format with it is refused", async () => {
      await holdGameweeks(t, { next: 1, kicksOffIn: TEN_HOURS });
      const leagueId = await leagueFilledByHand();
      vi.setSystemTime(Date.now() + TEN_HOURS + HOUR_MS);

      await expectRefused(change(leagueId, { ...DAY_BEFORE, format: "totalPoints" }), formatLocked("headToHead"));
    });
  });

  test("in a league made mid-season is saved until its own first gameweek begins", async () => {
    await holdGameweeks(t, { next: 9, kicksOffIn: KICKS_OFF_IN });
    const leagueId = await adminCreatesLeague(t);

    expect(await change(leagueId)).toBe(9);
  });

  test("in a league scoring from gameweek 3 is saved while gameweek 1, which it doesn't score, has begun", async () => {
    await holdGameweeks(t, { next: 1, kicksOffIn: KICKS_OFF_IN });
    const leagueId = await leagueFilledByHand();
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { scoringStart: 3 }));
    gameweekOneBegins();

    expect(await change(leagueId)).toBe(2);
  });
});

describe("S22.2 classic mode", () => {
  test("S22.1 S22.2 is picked when the league is made, and no other league's rules carry it", async () => {
    // A classic league's carry no area minimums either (S22.10).
    await holdGameweeks(t, { next: 1, kicksOffIn: KICKS_OFF_IN });
    const classic = await adminCreatesLeague(t, undefined, "Classic League", true);
    const other = await adminCreatesLeague(t, undefined, "Other League");

    expect((await latestRules(t, classic))?.rules).toEqual({ ...HELD_FIRST_RULES, classic: true, squad: { ...HELD_FIRST_RULES.squad, minimumByArea: null } });
    expect((await latestRules(t, other))?.rules).toEqual(HELD_FIRST_RULES);
  });

  test("S22.2 is never switched, even before the league's first gameweek, while its other rules change", async () => {
    await holdGameweeks(t, { next: 1, kicksOffIn: KICKS_OFF_IN });
    const classic = await adminCreatesLeague(t, undefined, "Classic League", true);
    const other = await adminCreatesLeague(t, undefined, "Other League");

    await expectRefused(change(classic, HELD_FIRST_RULES), classicLocked(true));
    await expectRefused(change(other, { ...HELD_FIRST_RULES, classic: true }), classicLocked(false));
    expect((await latestRules(t, other))?.rules).toEqual(HELD_FIRST_RULES);
    expect(await change(classic, { ...TOTAL_POINTS, classic: true })).toBe(1);
  });
});

// The one test the format lock shares with scoring (#1766), so the two never drift apart.
describe("a gameweek the league scores, begun since it was made", () => {
  const MADE = 1_000_000;
  const SEASON = 38;
  const league = { _creationTime: MADE };

  test("counts with its deadline on or after the league was made", () => {
    expect(scoredSinceMade(league, 5, MADE, SEASON)).toBe(true);
    expect(scoredSinceMade(league, 5, MADE + HOUR_MS, SEASON)).toBe(true);
  });

  test("doesn't count with its deadline before the league was made", () => {
    expect(scoredSinceMade(league, 5, MADE - HOUR_MS, SEASON)).toBe(false);
  });

  test("doesn't count when the league doesn't score it", () => {
    expect(scoredSinceMade({ ...league, scoringStart: 6 }, 5, MADE + HOUR_MS, SEASON)).toBe(false);
    expect(scoredSinceMade({ ...league, unusedGameweeks: [5] }, 5, MADE + HOUR_MS, SEASON)).toBe(false);
  });
});
