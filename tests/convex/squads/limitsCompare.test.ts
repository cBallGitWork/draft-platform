import { describe, expect, test } from "vitest";
import { brokenByJoining } from "../../../convex/squads/limitsCompare";

// A claim against the squad's limits (#1198, spec/08), pure.

describe("a claim against the squad's limits", () => {
  const over = (players: number) => ({ kind: "overMaximum" as const, players, maximum: 15 });
  const club = (players: number) => ({ kind: "overClubMaximum" as const, clubShortName: "ARS", clubName: "Arsenal", players, maximum: 3 });
  const area = (players: number) => ({ kind: "underAreaMinimum" as const, area: "goalkeeper" as const, players, minimum: 2 });
  const under = (players: number) => ({ kind: "underMinimum" as const, players, minimum: 13 });

  test("breaks them by a limit newly broken", () => {
    expect(brokenByJoining([], [over(16)])).toEqual([over(16)]);
    expect(brokenByJoining([], [club(4)])).toEqual([club(4)]);
    expect(brokenByJoining([], [area(1)])).toEqual([area(1)]);
  });

  test("breaks them by going further past one already broken", () => {
    expect(brokenByJoining([over(16)], [over(17)])).toEqual([over(17)]);
    expect(brokenByJoining([club(4)], [club(5)])).toEqual([club(5)]);
    expect(brokenByJoining([area(1)], [area(0)])).toEqual([area(0)]);
  });

  test("doesn't by leaving one already broken as it was, or better", () => {
    expect(brokenByJoining([over(16)], [over(16)])).toEqual([]);
    expect(brokenByJoining([area(0)], [area(1)])).toEqual([]);
    expect(brokenByJoining([club(4)], [])).toEqual([]);
  });

  test("a squad under its minimum size is never the claim's doing", () => {
    expect(brokenByJoining([under(11)], [under(12)])).toEqual([]);
  });
});
