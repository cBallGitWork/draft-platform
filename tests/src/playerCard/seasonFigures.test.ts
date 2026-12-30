import { expect, it } from "vitest";
import { seasonFigures } from "../../../src/playerCard/gameLog";
import { PRICED } from "../../support/src/playerCardScreen.harness";

// His figures beside his name against a match still being played (spec/12 S12.1; #4463): the kept
// totals Scouting shows count a match only from full time, so the card's do too.

const LIVE = { ...PRICED, fixtureCode: 3, gameweek: 4, minutes: 45, provisional: true, live: true };

it("S12.1: a match before full time is out of his season points, points a match and minutes, as Scouting's, but in his last five", () => {
  expect(seasonFigures([LIVE, PRICED], 0)).toEqual({
    seasonPoints: 12,
    aMatch: 12,
    minutes: 90,
    lastFive: [
      { fixtureCode: PRICED.fixtureCode, points: 12 },
      { fixtureCode: LIVE.fixtureCode, points: 12 },
    ],
  });
});

it("S12.1: with only a match before full time, he has no season figures yet", () => {
  expect(seasonFigures([LIVE], 0)).toMatchObject({ seasonPoints: null, aMatch: null, minutes: null });
});
