import { describe, expect, test } from "vitest";
import { checkCatalogueStat } from "../../../convex/scoring/statCatalogue";
import { FORM_GAMEWEEKS } from "../../../convex/squads/squadLimits";
import { gameweekPoints, squadEleven, squadForm } from "../../../convex/squads/squadPoints";
import { SQUAD_STATS } from "../../../convex/squads/teamSquad";

// My team's Squad tab's sums (#364), apart from the query's reads (teamSquad.test.ts): a
// gameweek's points added up from his priced matches, his form, and the stats a row holds. His
// season points are his card's total (seasonPoints.ts, #628), tested there.

describe("the points", () => {
  test("add up only the matches priced, and a gameweek he didn't play is '—'", () => {
    const matches = [
      { gameweek: 1, inGameweek: 4 },
      { gameweek: 2, inGameweek: null },
      { gameweek: 2, inGameweek: 3 },
    ];
    expect(gameweekPoints(matches, 2)).toBe(3);
    expect(gameweekPoints(matches, 1)).toBe(4);
    expect(gameweekPoints(matches, 3)).toBeNull();
    expect(gameweekPoints([], null)).toBeNull();
  });

  test("add nothing for the match a best-match league leaves out (#595)", () => {
    const matches = [
      { gameweek: 2, inGameweek: 6 },
      { gameweek: 2, inGameweek: 0 },
    ];
    expect(gameweekPoints(matches, 2)).toBe(6);
  });

  test("keep to tenths, as the table does: 0.1 and 0.2 make 0.3", () => {
    const matches = [
      { gameweek: 2, inGameweek: 0.1 },
      { gameweek: 2, inGameweek: 0.2 },
    ];
    expect(0.1 + 0.2).not.toBe(0.3);
    expect(gameweekPoints(matches, 2)).toBe(0.3);
  });
});

describe("Started and Role points (#1005)", () => {
  test("a start is every match he stood in the scoring eleven for, a double gameweek's uncounted one too", () => {
    const matches = [
      { inEleven: true, counted: true, points: 6, rolePoints: 1 },
      { inEleven: true, counted: false, points: 2, rolePoints: 2 },
      { inEleven: false, counted: false, points: 4, rolePoints: null },
    ];
    expect(squadEleven(matches).started).toBe(2);
  });

  test("Role points add only the role lines of matches his team got, kept to tenths", () => {
    const matches = [
      { inEleven: true, counted: true, points: 6, rolePoints: 0.1 },
      { inEleven: true, counted: true, points: 3, rolePoints: 0.2 },
      { inEleven: true, counted: true, points: 2, rolePoints: null },
      { inEleven: true, counted: false, points: 2, rolePoints: 5 },
    ];
    expect(squadEleven(matches).rolePoints).toBe(0.3);
  });

  test("with no match his team got priced, Role points are '—'", () => {
    expect(squadEleven([{ inEleven: true, counted: true, points: null, rolePoints: null }])).toEqual({ started: 1, rolePoints: null });
    expect(squadEleven([{ inEleven: false, counted: false, points: 4, rolePoints: null }])).toEqual({ started: 0, rolePoints: null });
    expect(squadEleven([])).toEqual({ started: 0, rolePoints: null });
  });
});

describe("the season's stats", () => {
  test("each is read under its catalogue key", () => {
    for (const stat of Object.values(SQUAD_STATS)) expect(() => checkCatalogueStat(stat)).not.toThrow();
  });
});

describe("the form", () => {
  test("keeps only the last five gameweeks", () => {
    const matches = [1, 2, 3, 4, 5, 6].map((gameweek) => ({ gameweek, inGameweek: gameweek }));
    expect(squadForm(matches, [1, 2, 3, 4, 5, 6, 7])).toEqual([3, 4, 5, 6, null]);
    expect(FORM_GAMEWEEKS).toBe(5);
  });
});
