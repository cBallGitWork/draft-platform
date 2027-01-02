import { describe, expect, test } from "vitest";
import { autoPickOrder, fallbackRanking, type AutoPickPlayer } from "../../../convex/draft/autoPickOrder";

// Whom auto-pick tries first (spec/04, Auto-pick; #1094): the queue, then the admin's ranking,
// then last season's points with level players and newcomers A to Z, the do-not-draft list last.

const PALMER: AutoPickPlayer = { playerId: 1, name: "Palmer" };
const SAKA: AutoPickPlayer = { playerId: 2, name: "Saka" };
const HAALAND: AutoPickPlayer = { playerId: 3, name: "Haaland" };
const ZUBIMENDI: AutoPickPlayer = { playerId: 4, name: "Zubimendi" };
const ADEYEMI: AutoPickPlayer = { playerId: 5, name: "Adeyemi" };
const PLAYERS = [PALMER, SAKA, HAALAND, ZUBIMENDI, ADEYEMI];
const NO_LISTS = { queue: [], doNotDraft: [] };
const POINTS = new Map([
  [PALMER.playerId, 180],
  [SAKA.playerId, 180],
  [HAALAND.playerId, 220],
  [ZUBIMENDI.playerId, -1],
]);

describe("auto-pick's order", () => {
  test("takes the queue first, in its order", () => {
    expect(autoPickOrder(PLAYERS, { queue: [ZUBIMENDI.playerId, SAKA.playerId], doNotDraft: [] }, [HAALAND.playerId], POINTS).slice(0, 3)).toEqual([
      ZUBIMENDI.playerId,
      SAKA.playerId,
      HAALAND.playerId,
    ]);
  });

  test("takes the admin's ranking when the queue is out, then the rest by last season's points", () => {
    expect(autoPickOrder(PLAYERS, NO_LISTS, [ADEYEMI.playerId, SAKA.playerId], POINTS)).toEqual([ADEYEMI.playerId, SAKA.playerId, HAALAND.playerId, PALMER.playerId, ZUBIMENDI.playerId]);
  });

  test("with no ranking, goes by last season's points, level players A to Z, newcomers last", () => {
    expect(autoPickOrder(PLAYERS, NO_LISTS, [], POINTS)).toEqual([HAALAND.playerId, PALMER.playerId, SAKA.playerId, ZUBIMENDI.playerId, ADEYEMI.playerId]);
  });

  test("puts newcomers A to Z after every player in last season's data, negative points too", () => {
    const newcomers = [{ playerId: 9, name: "Ugarte" }, { playerId: 8, name: "Bowen" }, ZUBIMENDI];
    expect(autoPickOrder(newcomers, NO_LISTS, [], POINTS)).toEqual([ZUBIMENDI.playerId, 8, 9]);
  });

  test("puts the do-not-draft list after everyone else, in the same order", () => {
    const lists = { queue: [SAKA.playerId], doNotDraft: [HAALAND.playerId, ADEYEMI.playerId] };
    expect(autoPickOrder(PLAYERS, lists, [ADEYEMI.playerId], POINTS)).toEqual([SAKA.playerId, PALMER.playerId, ZUBIMENDI.playerId, ADEYEMI.playerId, HAALAND.playerId]);
  });

  test("leaves out listed and ranked codes for players who aren't there to take", () => {
    expect(autoPickOrder([PALMER], { queue: [77], doNotDraft: [] }, [78], POINTS)).toEqual([PALMER.playerId]);
  });
});

describe("auto-pick passes over injured men outside the queue (S04.46)", () => {
  test("S04.46: an injured man at the top of the ranking is passed over for the next fit one", () => {
    expect(autoPickOrder(PLAYERS, NO_LISTS, [], POINTS, [HAALAND.playerId])).toEqual([PALMER.playerId, SAKA.playerId, ZUBIMENDI.playerId, ADEYEMI.playerId, HAALAND.playerId]);
  });

  test("S04.46: an injured man in the queue is taken in his place in it", () => {
    expect(autoPickOrder(PLAYERS, { queue: [SAKA.playerId, HAALAND.playerId], doNotDraft: [] }, [], POINTS, [HAALAND.playerId]).slice(0, 3)).toEqual([SAKA.playerId, HAALAND.playerId, PALMER.playerId]);
  });

  test("S04.46: with only injured men left, the best of them comes first", () => {
    expect(autoPickOrder([SAKA, HAALAND], NO_LISTS, [], POINTS, [SAKA.playerId, HAALAND.playerId])).toEqual([HAALAND.playerId, SAKA.playerId]);
  });

  test("S04.46: an injured man still comes before the do-not-draft list, whose own injured come after its fit", () => {
    const lists = { queue: [], doNotDraft: [PALMER.playerId, ZUBIMENDI.playerId] };
    expect(autoPickOrder(PLAYERS, lists, [], POINTS, [HAALAND.playerId, PALMER.playerId])).toEqual([SAKA.playerId, ADEYEMI.playerId, HAALAND.playerId, ZUBIMENDI.playerId, PALMER.playerId]);
  });
});

describe("auto-pick fills the places a squad is short of first (S04.75)", () => {
  const needs = (fill: number[], thirdKeepers: number[] = []) => ({ fill: new Set(fill), thirdKeepers: new Set(thirdKeepers) });

  test("S04.75: after the queue, a man who fills a place short comes before the best who fills nothing", () => {
    const lists = { queue: [SAKA.playerId], doNotDraft: [] };
    expect(autoPickOrder(PLAYERS, lists, [], POINTS, [], needs([ZUBIMENDI.playerId, ADEYEMI.playerId]))).toEqual([SAKA.playerId, ZUBIMENDI.playerId, ADEYEMI.playerId, HAALAND.playerId, PALMER.playerId]);
  });

  test("S04.75: a fit man who fills nothing goes before an injured one who does", () => {
    expect(autoPickOrder(PLAYERS, NO_LISTS, [], POINTS, [HAALAND.playerId], needs([HAALAND.playerId]))).toEqual([PALMER.playerId, SAKA.playerId, ZUBIMENDI.playerId, ADEYEMI.playerId, HAALAND.playerId]);
  });

  test("S04.75: the do-not-draft list keeps its place: a man on it who fills a place short comes after everyone off it", () => {
    const lists = { queue: [], doNotDraft: [HAALAND.playerId] };
    expect(autoPickOrder(PLAYERS, lists, [], POINTS, [], needs([HAALAND.playerId, ZUBIMENDI.playerId]))).toEqual([ZUBIMENDI.playerId, PALMER.playerId, SAKA.playerId, ADEYEMI.playerId, HAALAND.playerId]);
  });

  test("S04.75: a third keeper outside the queue comes after everyone else, the injured and the do-not-draft list too", () => {
    const lists = { queue: [], doNotDraft: [ADEYEMI.playerId] };
    expect(autoPickOrder(PLAYERS, lists, [], POINTS, [ZUBIMENDI.playerId], needs([], [HAALAND.playerId]))).toEqual([PALMER.playerId, SAKA.playerId, ZUBIMENDI.playerId, ADEYEMI.playerId, HAALAND.playerId]);
  });

  test("S04.75: a third keeper in the queue is still taken in his place in it", () => {
    const lists = { queue: [HAALAND.playerId, SAKA.playerId], doNotDraft: [] };
    expect(autoPickOrder(PLAYERS, lists, [], POINTS, [], needs([SAKA.playerId], [HAALAND.playerId])).slice(0, 2)).toEqual([HAALAND.playerId, SAKA.playerId]);
  });
});

describe("the fallback ranking (#1114)", () => {
  test("goes by points high to low, players level on points A to Z", () => {
    expect(fallbackRanking([SAKA, PALMER, HAALAND], POINTS)).toEqual([HAALAND.playerId, PALMER.playerId, SAKA.playerId]);
  });

  test("puts a 0 or negative player, and one in the data who never played (on 0), above every newcomer, newcomers A to Z", () => {
    const benched = { playerId: 6, name: "Zabarnyi" };
    const points = new Map([...POINTS, [benched.playerId, 0]]);
    const newcomers = [{ playerId: 9, name: "Ugarte" }, { playerId: 8, name: "Bowen" }];
    expect(fallbackRanking([...newcomers, ZUBIMENDI, benched], points)).toEqual([benched.playerId, ZUBIMENDI.playerId, 8, 9]);
  });
});
