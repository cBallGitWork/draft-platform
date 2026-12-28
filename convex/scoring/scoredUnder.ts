// The set a points breakdown names as what scored the match, its last line (spec/14, On screen):
// the site's version, or, in a classic league, classic's own set (classicScoring.ts), which no site
// version changes (spec/22 `S22.13`). Pure, so the screens read it too.

/** What a classic league's breakdown sends in place of a site version's name. */
export const CLASSIC_SET_NAME = "classic";

/** The name of the set a breakdown was scored under: the site's version `siteVersion` (null for
 *  the first set), or classic's own in a classic league. */
export const scoredUnderName = (classic: boolean, siteVersion: string | null): string | null => (classic ? CLASSIC_SET_NAME : siteVersion);
