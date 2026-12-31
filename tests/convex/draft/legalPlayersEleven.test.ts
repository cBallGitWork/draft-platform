import { describe, expect, test } from "vitest";
import { whyNotLegal } from "../../../convex/draft/legalPlayers";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import { NO_AREA_MINIMUMS } from "../../support/convex/leagueRules.harness";
import { ARSENAL, CENTRE_BACK, CENTRE_MID, KEEPER, mayPick, player, PLENTY, squadRules, STRIKER, WING_BACK } from "../../support/convex/legalPlayers.harness";

// Every finished squad can also field eleven in one of the league's formations (spec/04, The picks;
// Craig, 31 Dec 2026: "Yes, save and build"; S04.74). Wingers fill the midfield minimum, so a squad
// can meet it with one central midfielder and field only ten.

const formations = FIRST_PRESETS.map(({ cells }) => cells);
const minimums = squadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 2, defence: 5, midfield: 5, attack: 3 } });
const WINGER = player(ARSENAL, "W");
const BACK_FIVE = [CENTRE_BACK, CENTRE_BACK, CENTRE_BACK, player(ARSENAL, "FB"), player(ARSENAL, "FB")];
const WINGERS = [WINGER, WINGER, WINGER, WINGER];
/** The minimums met, with one central midfielder and four wingers: fifteen who field only ten. */
const ONE_CENTRAL = [KEEPER, KEEPER, ...BACK_FIVE, CENTRE_MID, ...WINGERS, STRIKER, STRIKER, STRIKER];
/** The same a keeper short of the minimum. */
const ONE_KEEPER = [KEEPER, ...BACK_FIVE, CENTRE_MID, ...WINGERS, STRIKER, STRIKER, STRIKER];

describe("an eleven in one of the league's formations", () => {
  test("S04.74: one pick left, minimums met, one central midfielder: a winger is greyed, a central midfielder isn't", () => {
    const why = whyNotLegal(ONE_CENTRAL, 1, minimums, PLENTY, [], formations);
    expect(why(WINGER)).toBe("areasShort");
    expect(why(STRIKER)).toBe("areasShort");
    expect(why(CENTRE_MID)).toBeNull();
  });

  test("S04.74: short of a second keeper and a central midfielder with two picks left, it can take only those", () => {
    const legal = mayPick(ONE_KEEPER, 2, minimums, PLENTY, [], formations);
    expect(legal(KEEPER)).toBe(true);
    expect(legal(CENTRE_MID)).toBe(true);
    for (const other of [WINGER, STRIKER, CENTRE_BACK, WING_BACK]) expect(legal(other)).toBe(false);
  });

  test("S04.74: the minimums and the eleven are met together, never each alone", () => {
    // A keeper and a striker short of the minimums, a central midfielder short of the eleven, and
    // three picks: a winger leaves the minimums reachable, and the eleven, but not both.
    const squad = [KEEPER, ...BACK_FIVE, CENTRE_MID, ...WINGERS, STRIKER, STRIKER];
    const legal = mayPick(squad, 3, minimums, PLENTY, [], formations);
    for (const needed of [KEEPER, STRIKER, CENTRE_MID]) expect(legal(needed)).toBe(true);
    expect(legal(WINGER)).toBe(false);
    expect(mayPick(squad, 3, minimums, PLENTY)(WINGER)).toBe(true);
  });

  test("S04.74: with no finish that fields eleven, the other checks alone apply and there's still a legal pick", () => {
    // One pick left, a keeper short of the minimum and a central midfielder short of the eleven:
    // no one player is both.
    const why = whyNotLegal(ONE_KEEPER, 1, minimums, PLENTY, [], formations);
    expect(why(KEEPER)).toBeNull();
    expect(why(CENTRE_MID)).toBe("areasShort");
    for (const each of PLENTY) expect(why(each)).toBe(whyNotLegal(ONE_KEEPER, 1, minimums, PLENTY)(each));
  });

  test("S04.74: a classic league, with no formations, picks exactly as before", () => {
    const classic = whyNotLegal(ONE_CENTRAL, 1, minimums, PLENTY, [], []);
    expect(classic(WINGER)).toBeNull();
    for (const each of PLENTY) expect(classic(each)).toBe(whyNotLegal(ONE_CENTRAL, 1, minimums, PLENTY)(each));
  });

  test("S04.74: early in the draft no one is greyed for the eleven", () => {
    const why = whyNotLegal([KEEPER, WINGER, WINGER], 13, minimums, PLENTY, [], formations);
    expect(PLENTY.filter((each) => why(each) !== null)).toEqual([]);
  });
});
