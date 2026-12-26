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
