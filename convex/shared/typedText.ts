import { ConvexError } from "convex/values";
import { SITE_MARK } from "./siteMark";

// Refused as leagueAccess.ts's `refuse` does, without importing it: the browser reads this file too
// (My team's Settings tab checks a name as the server will), and leagueAccess.ts is server-only.
const refuse = (reason: string): never => {
  throw new ConvexError(reason);
};

/** What a typed text is told when it can't be kept: blank, or longer than its most. */
export type TypedTextRefusals = { blank: string; tooLong: string };

/** How many characters a text holds: a code point each. */
const codePoints = (text: string) => [...text].length;

const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** How many characters a name holds as it looks, so a flag, a skin-toned or a family emoji is one
 *  (spec/13, Teams, S13.2). */
const nameCharacters = (name: string) => [...graphemes.segment(name)].length;

/** Characters Unicode says to ignore when drawing, such as a zero-width space, a joiner, a soft
 *  hyphen or a Hangul filler. */
const IGNORABLE = /\p{Default_Ignorable_Code_Point}/gu;

/** How a name is compared, so "Red Army", "red army " and "Red Army" with a zero-width space in
 *  it are one name in a league; the name itself is kept as typed (Craig, 24 Dec 2026, on #3732:
 *  "Refuse it as taken"). */
export const nameKey = (name: string) => name.replace(IGNORABLE, "").trim().toLowerCase();

/** The first `count` characters of `name`, counted as they look (`nameCharacters`). */
export const firstCharacters = (name: string, count: number) =>
  [...graphemes.segment(name)].slice(0, count).map(({ segment }) => segment).join("");

/** `typed` trimmed, without any `SITE_MARK` pasted in it, so nothing typed
 *  reads as one of the site's marks (Craig, 10 Dec 2026, on #3133: "block it"). */
export const unmarked = (typed: string) => typed.replaceAll(SITE_MARK, "").trim();

/** Characters that show nothing on their own: spaces, the blank braille cell and the `IGNORABLE`. */
const INVISIBLE = new RegExp(`[\\s${IGNORABLE.source}⠀]`, "gu");

/** Whether `text` shows nothing, so a name of only a zero-width space is as blank as one of spaces (#3068). */
const showsNothing = (text: string) => text.replace(INVISIBLE, "") === "";

function kept(typed: string, max: number, refusals: TypedTextRefusals, count: (text: string) => number): string {
  const text = unmarked(typed);
  if (showsNothing(text)) refuse(refusals.blank);
  if (count(text) > max) refuse(refusals.tooLong);
  return text;
}

/** Typed text as it is kept: trimmed, refused when blank or longer than `max` characters. A
 *  character is a code point, so an emoji counts as one. */
export function typedText(typed: string, max: number, refusals: TypedTextRefusals): string {
  return kept(typed, max, refusals, codePoints);
}

/** A typed name or subject as it is kept: trimmed, on one line, each run of spaces, tabs and line
 *  breaks one space, so it can never break a list of names, a Mail subject or a line of a recap's
 *  facts. Its characters are counted as they look (`nameCharacters`). */
export function typedName(typed: string, max: number, refusals: TypedTextRefusals): string {
  return kept(typed.replace(/\s+/g, " "), max, refusals, nameCharacters);
}
