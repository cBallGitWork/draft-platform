// The name on a man's plate, on the Tactics pitch and the matchup's tiles: his surname, as the
// approved Tactics picture draws it ("CB Van Dijk"), whole and never cut (Craig, 23 Dec 2026), or the
// whole name he goes by, "Gabriel Jesus" (S04.64). His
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

/** A man as his plate names him: his name, and `wholeName` where he goes by it whole, "Gabriel
 *  Jesus", never cut (S04.64). */
export type Named = { name: string; wholeName?: true };

/** Each name shortened by `short`, or whole where he goes by it whole or two of them would read
 *  the same (S04.64, S04.65). */
function shortUnlessShared(men: readonly Named[], short: (name: string) => string): string[] {
  const shorts = men.map(({ name, wholeName }) => (wholeName ? name : short(name)));
  return shorts.map((shortName, index) => (shorts.some((other, at) => at !== index && other === shortName) ? men[index]!.name : shortName));
}

/** Each man's plate name: his surname, or his whole name where he goes by it or two of them share one. */
export function plateNamesOf(men: readonly Named[]): string[] {
  return shortUnlessShared(men, surnameOf);
}

/** His first initial, a full stop and his surname, "E.Haaland"; a name with no surname to take
 *  stays whole. */
function initialAndSurnameOf(name: string): string {
  const surname = surnameOf(name);
  return surname === name ? name : `${name.trim().charAt(0).toUpperCase()}.${surname}`;
}

/** Each pick's name on the draft board: "E.Haaland", or his whole name where he goes by it or two
 *  would read the same (S04.57, S04.64, S04.65). */
export function boardNamesOf(men: readonly Named[]): string[] {
  return shortUnlessShared(men, initialAndSurnameOf);
}
