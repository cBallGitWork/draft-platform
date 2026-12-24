// The availabilities a player can hold (spec/06, Availability), as a plain list: the schema builds
// its validator from it and the admin's screen offers it, so a new one reaches both. Kept free of
// the server and of convex/schema/, as the screens import it.

export const AVAILABILITIES = ["out", "doubtful", "available"] as const;

/** What keeps a man out, as Sportmonks' sidelines name it in their `category`. */
export const SIDELINE_KINDS = ["injury", "suspension"] as const;

/** The one mark a player carries (S05.57), split by reason as the chips are (S05.59): out is
 *  injured or suspended. */
export const MARKS = ["injured", "suspended", "doubtful", "noGame"] as const;
