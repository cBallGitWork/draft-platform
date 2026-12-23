import { expect, test } from "vitest";
import { swapped } from "../../../src/shared/swapped";

test("two places are swapped in a copy, the rest and the list given left as they were", () => {
  const order = ["first", "second", "third"];
  expect(swapped(order, 2, 1)).toEqual(["first", "third", "second"]);
  expect(order).toEqual(["first", "second", "third"]);
});
