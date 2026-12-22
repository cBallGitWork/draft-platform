// Find by plain letters: Scouting's name box and the draft room's Find fold a name alike
// (convex/shared/foldedLetters.ts), letters no accent-stripping splits, such as ø, among them.

import { expect, test } from "vitest";
import { keptPlayers } from "../../../src/draft/playersView";
import { namedPlayers } from "../../../src/scouting/findPlayers";
import { previewPlayers } from "../../../src/scouting/preview";

test.each([
  ["Martin Ødegaard", "odegaard"],
  ["Rasmus Højlund", "hojlund"],
  ["Łukasz Fabiański", "lukasz fabianski"],
  ["Pascal Groß", "gross"],
  ["João Pedro", "joao"],
])("%s is found by typing %s, in Scouting and in the draft room", (fullName, typed) => {
  const [someone] = previewPlayers;
  const player = { ...someone, name: fullName, fullName };
  expect(namedPlayers([player], typed)).toEqual([player]);
  expect(keptPlayers([player], null, typed)).toEqual([player]);
  // Typed as it is spelt, he is found too.
  expect(namedPlayers([player], fullName)).toEqual([player]);
});
