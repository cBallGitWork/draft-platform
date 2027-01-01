// What a team must still draft, for a man refused because he'd leave it short (S04.86).

import { describe, expect, it } from "vitest";
import { stillToDraft, type StillNeeds } from "../../../src/draft/stillToDraft";
import { leavesShortWords, stillNeedHead } from "../../../src/draft/words";

const wordsFor = (needs: Partial<StillNeeds>, position: "FB" | "ST" | "CB" | "CM") => leavesShortWords(stillToDraft({ stillNeed: [], stillNeedForEleven: [], ...needs }, [position]));

describe("what a team must still draft", () => {
  it("S04.86: names the areas short of their minimum as the title bar does", () => {
    expect(wordsFor({ stillNeed: [{ area: "goalkeeper", count: 1 }, { area: "defence", count: 2 }] }, "ST")).toBe(`${stillNeedHead} 1 goalkeeper, 2 defenders`);
  });

  it("S04.86: names the positions once only the eleven is short, as the title bar does", () => {
    expect(wordsFor({ stillNeedForEleven: [{ position: "CB", count: 2 }, { position: "CM", count: 1 }] }, "ST")).toBe(`${stillNeedHead} 2 centre-backs, a central midfielder`);
  });

  it("S04.86: names both where the minimums alone don't say why he is refused", () => {
    // Two picks left: a keeper alone would still leave room for a striker.
    expect(wordsFor({ stillNeed: [{ area: "goalkeeper", count: 1 }], stillNeedForEleven: [{ position: "GK", count: 1 }, { position: "CB", count: 1 }] }, "ST")).toBe(`${stillNeedHead} 1 goalkeeper, 1 centre-back`);
  });

  it("S04.86: never refuses a full-back for a defender when it is a centre-back that's missing", () => {
    const needs = { stillNeed: [{ area: "defence" as const, count: 1 }], stillNeedForEleven: [{ position: "CB" as const, count: 1 }] };
    expect(wordsFor(needs, "FB")).toBe(`${stillNeedHead} a centre-back`); // one-home-ok: pins the words the spec gives
    expect(wordsFor(needs, "ST")).toBe(`${stillNeedHead} 1 defender`);
  });

  it("S04.86: counts an area's minimum over its positions, never twice", () => {
    expect(wordsFor({ stillNeed: [{ area: "defence", count: 3 }], stillNeedForEleven: [{ position: "CB", count: 1 }] }, "FB")).toBe(`${stillNeedHead} 1 centre-back, 2 defenders`);
  });
});
