import { describe, expect, test } from "vitest";
import { matched, mostValue } from "../../../convex/shared/matching";
import { seededRandom } from "../../support/seededDraw";

/** Who can take which seat, by name. */
const seatsOf = (seats: Record<string, string[]>) => (left: string) => seats[left] ?? [];
const bySeat = (seat: string) => seat;

describe("matched", () => {
  test("as many matched as can be, an earlier one moved to make room for a later", () => {
    const match = matched(["ann", "bob"], seatsOf({ ann: ["a", "b"], bob: ["a"] }), bySeat);
    expect([...match]).toEqual([
      ["ann", "b"],
      ["bob", "a"],
    ]);
  });

  test("one with no seat left is left out, never one placed earlier", () => {
    const match = matched(["ann", "bob"], seatsOf({ ann: ["a"], bob: ["a"] }), bySeat);
    expect([...match]).toEqual([["ann", "a"]]);
  });

  test("in order, a held seat is tried before a later open one; open first takes the open one", () => {
    const seats = seatsOf({ ann: ["a", "b"], bob: ["a", "b"] });
    expect(matched(["ann", "bob"], seats, bySeat)).toEqual(
      new Map([
        ["ann", "b"],
        ["bob", "a"],
      ]),
    );
    expect(matched(["ann", "bob"], seats, bySeat, "openFirst")).toEqual(
      new Map([
        ["ann", "a"],
        ["bob", "b"],
      ]),
    );
  });

  test("S05.89 fewest moves takes the shortest chain, where open first takes a longer one", () => {
    // dan wants a (ann's) or b (bob's). Freeing a moves ann and cat; freeing b moves bob alone.
    const seats = seatsOf({ ann: ["a", "c"], bob: ["b", "e"], cat: ["c", "d"], dan: ["a", "b"] });
    const lefts = ["ann", "bob", "cat", "dan"];
    expect(matched(lefts, seats, bySeat, "fewestMoves")).toEqual(
      new Map([
        ["ann", "a"],
        ["bob", "e"],
        ["cat", "c"],
        ["dan", "b"],
      ]),
    );
    expect(matched(lefts, seats, bySeat, "openFirst")).toEqual(
      new Map([
        ["ann", "c"],
        ["bob", "b"],
        ["cat", "d"],
        ["dan", "a"],
      ]),
    );
  });

  test("S05.89 fewest moves leaves out one with no chain, never one placed earlier", () => {
    expect([...matched(["ann", "bob"], seatsOf({ ann: ["a"], bob: ["a"] }), bySeat, "fewestMoves")]).toEqual([["ann", "a"]]);
  });

  test("nothing given matches nothing", () => {
    expect(matched([], seatsOf({}), bySeat).size).toBe(0);
  });
});

describe("mostValue", () => {
  /** The most the pairs can be worth, by trying every way to pair them. */
  const byTryingAll = (values: readonly (readonly (number | null)[])[], taken: readonly number[] = []): number => {
    if (values.length === 0) return 0;
    const [row, ...rest] = values;
    const paired = row.flatMap((value, right) => (value === null || taken.includes(right) ? [] : [value + byTryingAll(rest, [...taken, right])]));
    return Math.max(byTryingAll(rest, taken), ...paired);
  };

  test("is the most any pairing is worth, on 300 drawn sets", () => {
    const WORTHS = [null, 1, 100, 101, 10_000, 10_001, 10_100, 10_101];
    for (let seed = 1; seed <= 300; seed++) {
      const random = seededRandom(seed);
      const rights = Array.from({ length: random.between(1, 5) }, (_, index) => index);
      const values = Array.from({ length: random.between(1, 5) }, () => rights.map(() => random.oneOf(WORTHS)));
      expect(mostValue(values, rights, (row, right) => row[right]), `seed ${seed}`).toBe(byTryingAll(values));
    }
  });

  test("nothing that can pair is worth nothing", () => {
    expect(mostValue([], [1], () => 1)).toBe(0);
    expect(mostValue([1], [1], () => null)).toBe(0);
  });
});
