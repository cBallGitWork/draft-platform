import { ConvexError } from "convex/values";
import { describe, expect, test } from "vitest";
import { TEAM_NAME_MAX } from "../../../convex/leagues/leagueLimits";
import { nameKey, typedName, typedText } from "../../../convex/shared/typedText";
import { LOOKS_LIKE_ONE, fuzzedTexts } from "../../support/convex/fuzz.harness";
import { EMOJI } from "../../support/convex/test.harness";

// Every typed text the server keeps (a league's or team's name, a letter, feedback, an override's
// reason) is trimmed, refused when blank and refused when longer than its most, in characters.

const MOST = 3;
const REFUSALS = { blank: "Blank.", tooLong: "Too long." };

const refusalOf = (typed: string) => {
  try {
    typedText(typed, MOST, REFUSALS);
  } catch (error) {
    if (error instanceof ConvexError) return error.data as string;
    throw error;
  }
  return null;
};

test("typed text comes back trimmed", () => {
  expect(typedText("  abc \n", MOST, REFUSALS)).toBe("abc");
});

test("blank text, or only spaces, is refused as blank", () => {
  expect(refusalOf("")).toBe(REFUSALS.blank);
  expect(refusalOf(" \t\n ")).toBe(REFUSALS.blank);
});

test("S13.2: a name of only invisible characters, a zero-width space among them, is refused as blank", () => {
  for (const invisible of ["​", " ​ ", "‌‍⁠﻿", "­", "ㅤ", "⠀", "️"]) {
    expect(refusalOf(invisible), JSON.stringify(invisible)).toBe(REFUSALS.blank);
    expect(() => typedName(invisible, MOST, REFUSALS), JSON.stringify(invisible)).toThrow(ConvexError);
  }
  expect(typedName("a​b", MOST, REFUSALS)).toBe("a​b");
});

test("S13.2: names differing only by an invisible character are the same name, and each is kept as typed", () => {
  for (const hidden of ["Ro​vers", "Rovers‌", "R⁠overs", "Rov­ers", "﻿Rovers", "Rovers​ "]) {
    expect(nameKey(hidden), JSON.stringify(hidden)).toBe(nameKey("rovers"));
  }
  expect(typedName("Ro​vers", 30, REFUSALS)).toBe("Ro​vers");
  expect(nameKey("Red Army")).not.toBe(nameKey("RedArmy"));
});

test("S13.2: names differing only by how an accent is typed, one character or a letter and a combining mark, are the same name", () => {
  const composed = "Café";
  const combining = "Café";
  expect(nameKey(combining)).toBe(nameKey(composed));
  expect(nameKey("CAFÉ")).toBe(nameKey(composed));
  expect(typedName(combining, 30, REFUSALS)).toBe(combining);
});

test("S13.2: a name whose letters need a joiner to read properly is still let in", () => {
  const persian = "می‌خواهم";
  expect(typedName(persian, 30, REFUSALS)).toBe(persian);
});

test("text of exactly the most characters is let in, and one more is refused as too long", () => {
  expect(refusalOf("abc")).toBeNull();
  expect(refusalOf("abcd")).toBe(REFUSALS.tooLong);
});

test("the spaces trimmed off don't count towards the most", () => {
  expect(refusalOf("   abc   ")).toBeNull();
});

test("an emoji counts as one character, though it is two UTF-16 units", () => {
  expect(typedText(EMOJI.repeat(MOST), MOST, REFUSALS)).toBe(EMOJI.repeat(MOST));
  expect(refusalOf(EMOJI.repeat(MOST + 1))).toBe(REFUSALS.tooLong);
});

test("S13.2: in a name, an emoji counts as one character as it looks, flags, skin tones and families too", () => {
  for (const emoji of LOOKS_LIKE_ONE) {
    expect(typedName(emoji.repeat(MOST), MOST, REFUSALS)).toBe(emoji.repeat(MOST));
    expect(() => typedName(emoji.repeat(MOST + 1), MOST, REFUSALS)).toThrow(ConvexError);
  }
});

test("a name is kept on one line: line breaks, tabs and runs of spaces inside it become one space", () => {
  expect(typedName(" Red\n\nArmy \t FC ", 11, REFUSALS)).toBe("Red Army FC");
  expect(() => typedName(" \n ", MOST, REFUSALS)).toThrow(ConvexError);
});

// Fuzzed (#2129, #2141): random typed texts, emoji among them, against a name's most, 30 characters
// (spec/13, Creating a league). Only that most applies: any other text is kept, and a refusal never
// crashes. A typed text counts code points; a name counts characters as they look (S13.2).
describe("fuzzed: only the 30-character most applies", () => {
  const texts = fuzzedTexts("typed-text", 2 * TEAM_NAME_MAX);

  /** Characters as they look, so a flag or a family is one. */
  const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const asItLooks = (text: string) => [...graphemes.segment(text)].length;

  /** What `keep` gives back, or the refusal it threw: anything else thrown fails the test. */
  const outcome = (keep: typeof typedText, typed: string): { kept?: string; refused?: string } => {
    try {
      return { kept: keep(typed, TEAM_NAME_MAX, REFUSALS) };
    } catch (error) {
      if (error instanceof ConvexError) return { refused: error.data as string };
      throw error;
    }
  };

  test("a text is refused as blank or too long, or else kept trimmed", () => {
    for (const typed of texts) {
      const trimmed = typed.trim();
      const filled = [...trimmed].length > TEAM_NAME_MAX ? { refused: REFUSALS.tooLong } : { kept: trimmed };
      expect(outcome(typedText, typed), JSON.stringify(typed)).toEqual(trimmed === "" ? { refused: REFUSALS.blank } : filled);
    }
  });

  test("a name kept is one line of at most 30 characters, with single spaces", () => {
    for (const typed of texts) {
      const { kept, refused } = outcome(typedName, typed);
      if (kept === undefined) {
        expect([REFUSALS.blank, REFUSALS.tooLong], JSON.stringify(typed)).toContain(refused);
        continue;
      }
      expect(kept, JSON.stringify(typed)).toBe(typed.replace(/\s+/g, " ").trim());
      expect(asItLooks(kept)).toBeLessThanOrEqual(TEAM_NAME_MAX);
      expect(kept).not.toMatch(/\s\s|[\t\r\n]/);
    }
  });

  test("S13.2: a name is refused as too long only past 30 characters as they look, an emoji one each", () => {
    for (const typed of texts) {
      const name = typed.replace(/\s+/g, " ").trim();
      if (name === "") continue;
      const { refused } = outcome(typedName, typed);
      expect(refused === REFUSALS.tooLong, JSON.stringify(typed)).toBe(asItLooks(name) > TEAM_NAME_MAX);
    }
  });
});
