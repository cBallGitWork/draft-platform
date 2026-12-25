// The name on a man's plate, on the Tactics pitch and the matchup's tiles: his surname, as the
// approved Tactics picture draws it ("CB Van Dijk"), whole and never cut (Craig, 23 Dec 2026). His
// full name is in the tables beside each pitch, and in his plate's own name for screen readers.

/** The small words that open a surname: "Van de Ven", "De Bruyne", "El Khannouss", "Mac Allister". */
const SURNAME_OPENERS: ReadonlySet<string> = new Set(["mac", "van", "von", "de", "da", "do", "dos", "del", "della", "den", "der", "di", "la", "le", "el", "al", "ten", "ter", "st", "st."]);

/** A last word that is no surname, so the name stays whole: an initial ("Matheus N."), "Jr", or one
 *  with no letter in it. */
const NO_SURNAME = /^(\p{L}\.?|jr\.?|jnr\.?|júnior|junior|[^\p{L}]+)$/iu;

/** His surname: the last word, with any small words opening it. A name of one word, or one that
 *  doesn't end in a surname, is whole. */
export function surnameOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const last = words.length - 1;
  if (last === 0 || NO_SURNAME.test(words[last]!)) return name;
  let first = last;
  while (first > 0 && SURNAME_OPENERS.has(words[first - 1]!.toLowerCase())) first -= 1;
  const surname = words.slice(first).join(" ");
  return surname.charAt(0).toUpperCase() + surname.slice(1);
}

/** Each man's plate name: his surname, or his whole name where two of them share one. */
export function plateNamesOf(names: readonly string[]): string[] {
  const surnames = names.map(surnameOf);
  return surnames.map((surname, index) => (surnames.some((other, at) => at !== index && other === surname) ? names[index]! : surname));
}
