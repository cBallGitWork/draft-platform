import { expect, test } from "vitest";
import { nameWords } from "../../../convex/shared/foldedLetters";

test("a name's words are lower case and unaccented, Ø and all", () => {
  expect(nameWords("Martin Ødegaard")).toEqual(["martin", "odegaard"]);
  expect(nameWords("David Raya Martín")).toEqual(["david", "raya", "martin"]);
  expect(nameWords("Brighton & Hove Albion")).toEqual(["brighton", "and", "hove", "albion"]);
});
