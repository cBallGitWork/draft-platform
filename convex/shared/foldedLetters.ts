// A name's letters folded plain, so "odegaard" is Ødegaard: the one fold Find shares (Scouting's
// name box, src/scouting/findPlayers.ts, and the draft room's, src/draft/playersView.ts) with the
// Sportmonks name matching (football/sportmonks/fplLinks.ts's `nameWords`). Pure.

/** Letters no accent-stripping splits off: "Ødegaard" is "odegaard". */
const LETTERS: Readonly<Record<string, string>> = { ø: "o", æ: "ae", œ: "oe", ß: "ss", ł: "l", đ: "d", ð: "d", þ: "th", ı: "i" };

/** `words` in lower case and unaccented: "João" is "joao", "Groß" is "gross". */
export function folded(words: string): string {
  return words
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\P{ASCII}/gu, (letter) => LETTERS[letter] ?? letter);
}
