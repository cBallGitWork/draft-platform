import { describe, expect, test } from "vitest";
import { fillsShort } from "../../../convex/draft/fieldsEleven";
import { whyNotLegal, type DraftPlayer } from "../../../convex/draft/legalPlayers";
import { areasOf } from "../../../convex/lineup/pitch";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import { POSITIONS, type Position } from "../../../convex/positions/positionTables";
import { HELD_FIRST_RULES, NO_AREA_MINIMUMS } from "../../support/convex/leagueRules.harness";

// Every finished squad can also field eleven in one of the league's formations (spec/04, The picks;
// Craig, 31 Dec 2026: "Yes, save and build"; S04.74). Wingers fill the midfield minimum, so a squad
// can meet it with one central midfielder and field only ten.

/** One of `count` alike, at a club of their own, playing `position`. */
const many = (count: number, position: Position): DraftPlayer[] => Array.from({ length: count }, () => ({ clubCode: 1, areas: areasOf([position]), positions: [position] }));
const [GK, CB, FB, CM, W, ST, WB] = (["GK", "CB", "FB", "CM", "W", "ST", "WB"] as const).map((position) => many(1, position)[0]);
/** Ten of every position undrafted, enough for any finish. */
const EVERY_KIND = POSITIONS.flatMap((position) => many(10, position));

const formations = FIRST_PRESETS.map(({ cells }) => cells);
const rules = { ...HELD_FIRST_RULES.squad, maxPerClub: null, minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 2, defence: 5, midfield: 5, attack: 3 } };
const BACK_FIVE = [...many(3, "CB"), ...many(2, "FB")];
/** The minimums met, with one central midfielder and four wingers: fifteen who field only ten. */
const ONE_CENTRAL = [...many(2, "GK"), ...BACK_FIVE, CM, ...many(4, "W"), ...many(3, "ST")];
/** The same a keeper short of the minimum. */
const ONE_KEEPER = ONE_CENTRAL.slice(1);

/** Whether the team may pick each player, by `whyNotLegal`. */
const mayPick = (...team: Parameters<typeof whyNotLegal>) => (one: DraftPlayer) => whyNotLegal(...team)(one) === null;

describe("an eleven in one of the league's formations", () => {
  test("S04.74: one pick left, minimums met, one central midfielder: a winger is greyed, a central midfielder isn't", () => {
    const why = whyNotLegal(ONE_CENTRAL, 1, rules, EVERY_KIND, [], formations);
    expect(why(W)).toBe("areasShort");
    expect(why(ST)).toBe("areasShort");
    expect(why(CM)).toBeNull();
  });

  test("S04.74: short of a second keeper and a central midfielder with two picks left, it can take only those", () => {
    const legal = mayPick(ONE_KEEPER, 2, rules, EVERY_KIND, [], formations);
    expect(legal(GK)).toBe(true);
    expect(legal(CM)).toBe(true);
    for (const other of [W, ST, CB, FB, WB]) expect(legal(other)).toBe(false);
  });

  test("S04.74: the minimums and the eleven are met together, never each alone", () => {
    // A keeper and a striker short of the minimums, a central midfielder short of the eleven, and
    // three picks: a winger leaves the minimums reachable, and the eleven, but not both.
    const squad = ONE_KEEPER.slice(0, -1);
    const legal = mayPick(squad, 3, rules, EVERY_KIND, [], formations);
    for (const needed of [GK, ST, CM]) expect(legal(needed)).toBe(true);
    expect(legal(W)).toBe(false);
    expect(mayPick(squad, 3, rules, EVERY_KIND)(W)).toBe(true);
  });

  test("S04.74: the only man left who plays both places a squad is short of isn't counted on while another team may take him", () => {
    // A defender short of the minimum and a central midfielder short of the eleven, with two picks.
    const squad = [...many(2, "GK"), ...many(2, "CB"), ...many(2, "FB"), CM, ...many(4, "W"), ...many(3, "ST")];
    const both: DraftPlayer = { clubCode: 1, areas: areasOf(["CB", "CM"]), positions: ["CB", "CM"] };
    const legal = (left: number, others: DraftPlayer[][]) => mayPick(squad, 2, { ...rules, minimumByArea: { ...rules.minimumByArea, midfield: 1 } }, [...EVERY_KIND, ...Array.from({ length: left }, () => both)], others, formations);
    expect(legal(1, [])(W)).toBe(true);
    expect(legal(1, [[]])(W)).toBe(false);
    for (const needed of [CB, CM, both]) expect(legal(1, [[]])(needed)).toBe(true);
    expect(legal(2, [[]])(W)).toBe(true);
  });

  test("S04.74: with no finish that fields eleven, the other checks alone apply and there's still a legal pick", () => {
    // One pick left, a keeper short of the minimum and a central midfielder short of the eleven:
    // no one player is both.
    const why = whyNotLegal(ONE_KEEPER, 1, rules, EVERY_KIND, [], formations);
    expect(why(GK)).toBeNull();
    for (const each of EVERY_KIND) expect(why(each)).toBe(whyNotLegal(ONE_KEEPER, 1, rules, EVERY_KIND)(each));
  });

  test("S04.74: a classic league, with no formations, picks exactly as before", () => {
    const classic = whyNotLegal(ONE_CENTRAL, 1, rules, EVERY_KIND, [], []);
    expect(classic(W)).toBeNull();
    for (const each of EVERY_KIND) expect(classic(each)).toBe(whyNotLegal(ONE_CENTRAL, 1, rules, EVERY_KIND)(each));
  });

  test("S04.74: early in the draft no one is greyed for the eleven", () => {
    const why = whyNotLegal([GK, W, W], 13, rules, EVERY_KIND, [], formations);
    expect(EVERY_KIND.filter((each) => why(each) !== null)).toEqual([]);
  });
});

describe("who fills a place a squad is short of (S04.75)", () => {
  test("S04.75: minimums met with one central midfielder, only a central midfielder fills a place: wingers and a third keeper don't", () => {
    const fills = fillsShort(ONE_CENTRAL, rules.minimumByArea, EVERY_KIND, formations);
    expect(fills(CM)).toBe(true);
    for (const other of [W, ST, CB, FB, GK]) expect(fills(other)).toBe(false);
  });

  test("S04.75: a keeper short of the minimum, a second keeper fills a place", () => {
    expect(fillsShort(ONE_KEEPER, rules.minimumByArea, EVERY_KIND, formations)(GK)).toBe(true);
  });

  test("S04.75: with no formations, only the minimums count", () => {
    const fills = fillsShort(ONE_KEEPER, rules.minimumByArea, EVERY_KIND, []);
    expect(fills(GK)).toBe(true);
    expect(fills(CM)).toBe(false);
  });

  test("S04.75: early in the draft, all but a keeper more than the eleven and the minimums ask fill a place", () => {
    const fills = fillsShort([GK, GK, W], rules.minimumByArea, EVERY_KIND, formations);
    expect(fills(GK)).toBe(false);
    for (const each of [CB, FB, CM, ST]) expect(fills(each)).toBe(true);
  });
});
