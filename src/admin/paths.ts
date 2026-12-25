/** The admin's dashboard (#87, spec/15 The admin): the positions queue and corrections. */
export const ADMIN_PATH = "/admin";
/** The dashboard's Scoring tab (spec/14 The rules editor, S14.35): the site's rules editor. */
export const ADMIN_SCORING_PATH = `${ADMIN_PATH}/scoring`;
/** The dashboard's feeds page (#35, spec/15 The admin): a tab of it. */
export const ADMIN_FEEDS_PATH = `${ADMIN_PATH}/feeds`;
/** The dashboard's Feedback tab (#357, spec/15 The admin): what managers sent. */
export const ADMIN_FEEDBACK_PATH = `${ADMIN_PATH}/feedback`;
/** The dashboard's Availability tab (#1209, spec/06 Availability): setting a player's by hand. */
export const ADMIN_AVAILABILITY_PATH = `${ADMIN_PATH}/availability`;
/** The dashboard's Guide tab (spec/23 S23.13): editing the Guide's entries. */
export const ADMIN_GUIDE_PATH = `${ADMIN_PATH}/guide`;

/** The dashboard's Clubs, Matches and Settings tabs (#2271): the clubs' colours, moving a match, and
 *  the site's settings. */
export const ADMIN_CLUBS_PATH = `${ADMIN_PATH}/clubs`;
export const ADMIN_MATCHES_PATH = `${ADMIN_PATH}/matches`;
export const ADMIN_SETTINGS_PATH = `${ADMIN_PATH}/settings`;
/** The dashboard's Dubious goals tab (spec/24 S24.19 to S24.21, #2814): settling the goals waiting. */
export const ADMIN_DUBIOUS_GOALS_PATH = `${ADMIN_PATH}/dubious-goals`;
/** The dashboard's Test tab, on staging only (spec/20 S20.25). */
export const ADMIN_TEST_PATH = `${ADMIN_PATH}/test`;

/** Where the dashboard sends the admin to read up on a player: a web search on one site each. */
const WEB_SEARCH_URL = "https://www.google.com/search";
export const siteSearchUrl = (site: string, text: string) => `${WEB_SEARCH_URL}?q=${encodeURIComponent(`site:${site} ${text}`)}`;
/** A search of YouTube, whose own page finds a match's highlights once they are up (spec/24 S24.29). */
const VIDEO_SEARCH_URL = "https://www.youtube.com/results";
export const videoSearchUrl = (text: string) => `${VIDEO_SEARCH_URL}?search_query=${encodeURIComponent(text)}`;
export const READING_SITES = { transfermarkt: "transfermarkt.co.uk", fotMob: "fotmob.com", understat: "understat.com" } as const;
