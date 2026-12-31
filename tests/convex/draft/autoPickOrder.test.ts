import { describe, expect, test } from "vitest";
import { autoPickOrder, fallbackRanking, type AutoPickPlayer } from "../../../convex/draft/autoPickOrder";

// Whom auto-pick tries first (spec/04, Auto-pick; #1094): the queue, then the admin's ranking,
// then last season's points with level players and newcomers A to Z, the do-not-draft list last.

const PALMER: AutoPickPlayer = { code: 1, name: "Palmer" };
const SAKA: AutoPickPlayer = { code: 2, name: "Saka" };
const HAALAND: AutoPickPlayer = { code: 3, name: "Haaland" };
const ZUBIMENDI: AutoPickPlayer = { code: 4, name: "Zubimendi" };
const ADEYEMI: AutoPickPlayer = { code: 5, name: "Adeyemi" };
const PLAYERS = [PALMER, SAKA, HAALAND, ZUBIMENDI, ADEYEMI];
const NO_LISTS = { queue: [], doNotDraft: [] };
const POINTS = new Map([
  [PALMER.code, 180],
  [SAKA.code, 180],
  [HAALAND.code, 220],
  [ZUBIMENDI.code, -1],
]);

describe("auto-pick's order", () => {
  test("takes the queue first, in its order", () => {
    expect(autoPickOrder(PLAYERS, { queue: [ZUBIMENDI.code, SAKA.code], doNotDraft: [] }, [HAALAND.code], POINTS).slice(0, 3)).toEqual([
      ZUBIMENDI.code,
      SAKA.code,
      HAALAND.code,
    ]);
  });

  test("takes the admin's ranking when the queue is out, then the rest by last season's points", () => {
    expect(autoPickOrder(PLAYERS, NO_LISTS, [ADEYEMI.code, SAKA.code], POINTS)).toEqual([ADEYEMI.code, SAKA.code, HAALAND.code, PALMER.code, ZUBIMENDI.code]);
  });

  test("with no ranking, goes by last season's points, level players A to Z, newcomers last", () => {
    expect(autoPickOrder(PLAYERS, NO_LISTS, [], POINTS)).toEqual([HAALAND.code, PALMER.code, SAKA.code, ZUBIMENDI.code, ADEYEMI.code]);
  });

  test("puts newcomers A to Z after every player in last season's data, negative points too", () => {
    const newcomers = [{ code: 9, name: "Ugarte" }, { code: 8, name: "Bowen" }, ZUBIMENDI];
    expect(autoPickOrder(newcomers, NO_LISTS, [], POINTS)).toEqual([ZUBIMENDI.code, 8, 9]);
  });

  test("puts the do-not-draft list after everyone else, in the same order", () => {
    const lists = { queue: [SAKA.code], doNotDraft: [HAALAND.code, ADEYEMI.code] };
    expect(autoPickOrder(PLAYERS, lists, [ADEYEMI.code], POINTS)).toEqual([SAKA.code, PALMER.code, ZUBIMENDI.code, ADEYEMI.code, HAALAND.code]);
  });

  test("leaves out listed and ranked codes for players who aren't there to take", () => {
    expect(autoPickOrder([PALMER], { queue: [77], doNotDraft: [] }, [78], POINTS)).toEqual([PALMER.code]);
  });
});

describe("auto-pick passes over injured men outside the queue (S04.46)", () => {
  test("S04.46: an injured man at the top of the ranking is passed over for the next fit one", () => {
    expect(autoPickOrder(PLAYERS, NO_LISTS, [], POINTS, [HAALAND.code])).toEqual([PALMER.code, SAKA.code, ZUBIMENDI.code, ADEYEMI.code, HAALAND.code]);
  });

  test("S04.46: an injured man in the queue is taken in his place in it", () => {
    expect(autoPickOrder(PLAYERS, { queue: [SAKA.code, HAALAND.code], doNotDraft: [] }, [], POINTS, [HAALAND.code]).slice(0, 3)).toEqual([SAKA.code, HAALAND.code, PALMER.code]);
  });

  test("S04.46: with only injured men left, the best of them comes first", () => {
    expect(autoPickOrder([SAKA, HAALAND], NO_LISTS, [], POINTS, [SAKA.code, HAALAND.code])).toEqual([HAALAND.code, SAKA.code]);
  });

  test("S04.46: an injured man still comes before the do-not-draft list, whose own injured come after its fit", () => {
    const lists = { queue: [], doNotDraft: [PALMER.code, ZUBIMENDI.code] };
    expect(autoPickOrder(PLAYERS, lists, [], POINTS, [HAALAND.code, PALMER.code])).toEqual([SAKA.code, ADEYEMI.code, HAALAND.code, ZUBIMENDI.code, PALMER.code]);
  });
});

describe("auto-pick fills the places a squad is short of first (S04.75)", () => {
  const needs = (fill: number[], thirdKeepers: number[] = []) => ({ fill: new Set(fill), thirdKeepers: new Set(thirdKeepers) });

  test("S04.75: after the queue, a man who fills a place short comes before the best who fills nothing", () => {
    const lists = { queue: [SAKA.code], doNotDraft: [] };
    expect(autoPickOrder(PLAYERS, lists, [], POINTS, [], needs([ZUBIMENDI.code, ADEYEMI.code]))).toEqual([SAKA.code, ZUBIMENDI.code, ADEYEMI.code, HAALAND.code, PALMER.code]);
  });

  test("S04.75: a fit man who fills nothing goes before an injured one who does", () => {
    expect(autoPickOrder(PLAYERS, NO_LISTS, [], POINTS, [HAALAND.code], needs([HAALAND.code]))).toEqual([PALMER.code, SAKA.code, ZUBIMENDI.code, ADEYEMI.code, HAALAND.code]);
  });

  test("S04.75: the do-not-draft list keeps its place: a man on it who fills a place short comes after everyone off it", () => {
    const lists = { queue: [], doNotDraft: [HAALAND.code] };
    expect(autoPickOrder(PLAYERS, lists, [], POINTS, [], needs([HAALAND.code, ZUBIMENDI.code]))).toEqual([ZUBIMENDI.code, PALMER.code, SAKA.code, ADEYEMI.code, HAALAND.code]);
  });

  test("S04.75: a third keeper outside the queue comes after everyone else, the injured and the do-not-draft list too", () => {
    const lists = { queue: [], doNotDraft: [ADEYEMI.code] };
    expect(autoPickOrder(PLAYERS, lists, [], POINTS, [ZUBIMENDI.code], needs([], [HAALAND.code]))).toEqual([PALMER.code, SAKA.code, ZUBIMENDI.code, ADEYEMI.code, HAALAND.code]);
  });

  test("S04.75: a third keeper in the queue is still taken in his place in it", () => {
    const lists = { queue: [HAALAND.code, SAKA.code], doNotDraft: [] };
    expect(autoPickOrder(PLAYERS, lists, [], POINTS, [], needs([SAKA.code], [HAALAND.code])).slice(0, 2)).toEqual([HAALAND.code, SAKA.code]);
  });
});

describe("the fallback ranking (#1114)", () => {
  test("goes by points high to low, players level on points A to Z", () => {
    expect(fallbackRanking([SAKA, PALMER, HAALAND], POINTS)).toEqual([HAALAND.code, PALMER.code, SAKA.code]);
  });

  test("puts a 0 or negative player, and one in the data who never played (on 0), above every newcomer, newcomers A to Z", () => {
    const benched = { code: 6, name: "Zabarnyi" };
    const points = new Map([...POINTS, [benched.code, 0]]);
    const newcomers = [{ code: 9, name: "Ugarte" }, { code: 8, name: "Bowen" }];
    expect(fallbackRanking([...newcomers, ZUBIMENDI, benched], points)).toEqual([benched.code, ZUBIMENDI.code, 8, 9]);
  });
});
