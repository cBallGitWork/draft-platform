// A test league's make-up (spec/20 S20.27; #3087), with no imports, so the screens can read it too.

/** Each bot's name, which his email starts with, so he shows as it. */
export const BOT_NAMES = ["alex", "sam", "jamie", "chris", "robin", "lee", "charlie", "max", "frankie"];
export const TEST_LEAGUE_BOTS = BOT_NAMES.length;
/** The teams in a test league: the bots' and the admin's own. */
export const TEST_LEAGUE_TEAMS = TEST_LEAGUE_BOTS + 1;
