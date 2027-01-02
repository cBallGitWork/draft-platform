// The preview's made-up people and leagues that every feature's preview shares (src/app/preview.ts
// says how the preview runs, and holds the sessions built from these), and the switch that puts
// them at the league limits. Dev server only, as that file is.

import type { Id } from "../../convex/_generated/dataModel";
import { MOST_TEAMS } from "../../convex/leagues/leagueLimits";
import type { TeamColour } from "../../convex/shared/teamColours";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { lineOfPosition } from "../../convex/positions/lines";
import { leaguePositions, type LeaguePosition, type Position } from "../../convex/positions/positionTables";
import type { Line } from "../../convex/shared/lineNames";
import { FIRST_RULES } from "../../convex/rules/firstRules";
import { gameModeOf } from "../../convex/rules/gameMode";
import type { LeagueRules } from "../../convex/rules/leagueRulesShape";
import { SECOND_MS } from "../../convex/shared/time";

/** The address's search key that puts the preview at the league limits (#2136): `?preview=manager&limits`. */
export const PREVIEW_LIMITS_KEY = "limits";

/** Whether the preview is at the league limits: its league at the most teams, each name, the
 *  league's too, at the longest, and a manager's squad at the most players (leagueLimits.ts). Read
 *  once, as the preview loads, so the whole visit stays at the limits. */
export const previewAtLimits = new URLSearchParams(globalThis.location?.search ?? "").has(PREVIEW_LIMITS_KEY);

/** The address's search key that makes the preview's league a classic one (spec/22): `?preview=manager&classic`. */
export const PREVIEW_CLASSIC_KEY = "classic";

/** The rules the preview's league plays: the first, in classic mode where the address asks. Read
 *  once, as the preview loads, as its limits are. */
export const previewRules: LeagueRules = new URLSearchParams(globalThis.location?.search ?? "").has(PREVIEW_CLASSIC_KEY) ? { ...FIRST_RULES, classic: true } : FIRST_RULES;

/** The address's search key that puts the preview's waivers in a gameweek's lock, between its
 *  deadline and its last match, where Bids settle's words run longest (#4525): `?preview=manager&locked`. */
export const PREVIEW_LOCKED_KEY = "locked";

/** Whether the preview's waivers are in the lock. Read once, as the preview loads, as its limits are. */
export const previewLocked = new URLSearchParams(globalThis.location?.search ?? "").has(PREVIEW_LOCKED_KEY);

/** The address's search key that puts the preview manager's team in Away mode, so My team's title bar
 *  says so (S12.85): `?preview=manager&away`. */
export const PREVIEW_AWAY_KEY = "away";

/** Whether the preview manager's team is in Away mode. Read once, as the preview loads, as its limits are. */
export const previewAway = new URLSearchParams(globalThis.location?.search ?? "").has(PREVIEW_AWAY_KEY);

/** The address's search key that puts League home before its draft, no start set, the team still
 *  "Team 1"'s name and its queue empty (S12.79, S12.80): `?preview=manager&beforedraft`. */
export const PREVIEW_BEFORE_DRAFT_KEY = "beforedraft";

/** Whether League home is before its draft. Read once, as the preview loads, as its limits are. */
export const previewBeforeDraft = new URLSearchParams(globalThis.location?.search ?? "").has(PREVIEW_BEFORE_DRAFT_KEY);

/** The address's search key that gives the preview's back line five men, two of them side by side
 *  with long one-word surnames, so a small pitch's names can be seen whole (#4544): `?preview=manager&longnames`. */
export const PREVIEW_LONG_NAMES_KEY = "longnames";

/** Whether the preview's back line is the long-named five. Read once, as the preview loads, as its limits are. */
export const previewLongNames = new URLSearchParams(globalThis.location?.search ?? "").has(PREVIEW_LONG_NAMES_KEY);

/** The address's search key that gives the preview's league squads filled by hand (S04.54), so the
 *  Draft tab's "We're not drafting" pictures can be checked: `?preview=commish&byhand` shows the
 *  button, and `&byhand=done` the league after yes (docs/design/approved/settings/1440-draft-by-hand*.png). */
export const PREVIEW_BY_HAND_KEY = "byhand";
/** The `byhand` value for the league after yes. */
export const PREVIEW_BY_HAND_DONE = "done";

/** Whether the preview's squads were filled by hand, and whether it then said it isn't drafting:
 *  null without the key. Read once, as the preview loads, as its limits are. */
export const previewByHand: { notDrafting: boolean } | null = (() => {
  const value = new URLSearchParams(globalThis.location?.search ?? "").get(PREVIEW_BY_HAND_KEY);
  return value === null ? null : { notDrafting: value === PREVIEW_BY_HAND_DONE };
})();

/** The state of the draft `?draft=` asks a preview for (../draft/preview.ts), null for none;
 *  `before`, which shuts Tactics too (spec/05 `S05.106`). */
export const previewDraftAsked = () => new URLSearchParams(globalThis.location?.search ?? "").get("draft");
export const PREVIEW_DRAFT_BEFORE = "before";

/** The Pro League's name at the limits: as long as a league's name may be. */
export const limitsLeagueName = "Tim Hortons Premier Pro League";
/** Its teams at the limits: as many as a league may hold, each name as long as a team's may be. */
export const limitsTeamNames: readonly string[] = [
  "Saka Potatoes and the Mashers!",
  "Kroos Control Football Club XI",
  "Lingard Franca Athletic Wolves",
  "Neville Wears Prada Wonderwall",
  "Team 5 With A Much Longer Name",
  "Murder on Zidane's Dancefloors",
  "Dinamo Kiev Leave Before Lunch",
  "Haaland Oates Private Eyes AFC",
  "Expected Toulouse Dirty Bodies",
  "Real Sociedad of Gentlemen AFC",
  "Bayer Neverlusen Again Rangers",
  "Inter Mi Familia Wolverhampton",
  "Borussia Teeth Mönchengladbach",
  "Obi-Wan Kenobi Wednesday Wings",
  "Ctrl Alt Defeat Wanderers Town",
  "Lord of the Wings Wanderers XI",
  "Fantasy Island Galácticos Town",
  "Hakuna Matip Wanderers Wombles",
  "Agüero Nights Long Weekend AFC",
  "The Wrong Trousers Thursday XI",
];

/** What each made-up person may do in a league, as the server's powersIn would send it. */
export const managerPowers = { names: false, runs: false };
export const coCommissionerPowers = { names: false, runs: true };
export const commissionerPowers = { names: true, runs: true };
/** The admin may do everything the commissioner may, in every league. */
export const adminPowers = commissionerPowers;

/** The Pro League's teams, the preview manager's first: every preview screen of the league draws
 *  these nine, so one plays the league's average each gameweek; at the limits, the twenty above. */
export const previewTeamNames: readonly string[] = previewAtLimits
  ? limitsTeamNames
  : ["Saka Potatoes", "Kroos Control", "Lingard Franca", "Neville Wears Prada", "Team 5", "Murder on Zidane's Floor", "Dinamo Kiev Leave", "Haaland Oates", "Expected Toulouse"];

/** Each Pro League team's manager's display name, by team name (spec/25 S25.12): the preview
 *  manager's own first; at the limits, each as long as a display name may be, its team's name. */
const MANAGER_NAMES = ["manager", "kroosy", "franca", "nev", "teamfive", "zizou", "kievleave", "hallandoates", "xtoulouse"];
export const previewManagerNames: Readonly<Record<string, string>> = Object.fromEntries(
  previewTeamNames.map((team, index) => [team, previewAtLimits ? team : MANAGER_NAMES[index]]),
);

/** Each Pro League team's colours (spec/12 S12.32), by its place in previewTeamNames; Team 5 has
 *  none yet. Murder on Zidane's Floor, the matchup's opponent, is red, too close to the preview
 *  manager's claret, so its half shows its white (S12.27). */
export const previewTeamColours: readonly (readonly TeamColour[])[] = [
  ["claret", "skyBlue"],
  ["royalBlue", "white"],
  ["orange", "black"],
  ["pink", "black"],
  [],
  ["red", "white"],
  ["green", "white", "black"],
  ["yellow", "navy"],
  ["purple"],
];

/** The preview's twenty Premier League clubs, each by its real FPL `code`, so its mark and colours
 *  are its own (#840): the Premier League section plays them, and every other preview's men are
 *  theirs. */
const CLUB_ROWS = [
  [3, "Arsenal", "ARS"],
  [7, "Aston Villa", "AVL"],
  [91, "Bournemouth", "BOU"],
  [94, "Brentford", "BRE"],
  [36, "Brighton", "BHA"],
  [8, "Chelsea", "CHE"],
  [9, "Coventry City", "COV"],
  [31, "Crystal Palace", "CRY"],
  [11, "Everton", "EVE"],
  [54, "Fulham", "FUL"],
  [40, "Ipswich Town", "IPS"],
  [2, "Leeds United", "LEE"],
  [14, "Liverpool", "LIV"],
  [43, "Man City", "MCI"],
  [1, "Man Utd", "MUN"],
  [4, "Newcastle", "NEW"],
  [17, "Nottingham Forest", "NFO"],
  [6, "Spurs", "TOT"],
  [21, "West Ham", "WHU"],
  [39, "Wolves", "WOL"],
] as const;
type PreviewClubShortName = (typeof CLUB_ROWS)[number][2];
export const previewClubs = CLUB_ROWS.map(([code, name, shortName]) => ({ clubId: code, name, shortName }));
/** A preview club's name from its three letters where a list types them as plain words. */
export const previewClubName = (code: string) => previewClubs.find(({ shortName }) => shortName === code)!.name;
/** A preview club by its three letters: `previewClub("ARS")`. */
export const previewClub = (shortName: PreviewClubShortName) => {
  const club = previewClubs.find((each) => each.shortName === shortName);
  if (club === undefined) throw new Error(`No preview club ${shortName}`);
  return club;
};

/** The Pro League's gameweek in every preview screen: begun, its matches under way. */
export const previewGameweek = 9;

/** What the Pro League plays in every preview screen: the first rules' mode, as every league's today (#1582). */
export const previewGameMode = gameModeOf(previewRules);

/** A preview player's line, his main position's, null with none; undefined where the league isn't classic. */
export const previewLineOf = (positions: readonly Position[]): Line | null | undefined =>
  previewGameMode.classic ? (positions.length === 0 ? null : lineOfPosition(positions[0]!)) : undefined;
/** His positions as the preview's league shows them, as the server sends them (convex/positions/lines.ts). */
export const previewPositions = (positions: readonly Position[]): LeaguePosition[] => leaguePositions(positions, previewLineOf(positions));

/** Made-up leagues, in the shape signIn/account:signedInAs sends. */
/** Mini beta's commissioner, whose sign-in link didn't go. */
export const unreachedCommissioner = "first.commissioner@example.com";
/** The Pro League's commissioner. */
export const proCommissioner = "commish@example.com";
export const proLeague: LeagueSummary = {
  leagueId: "preview-pro-league" as Id<"leagues">,
  name: previewAtLimits ? limitsLeagueName : "Tim Hortons Pro League",
  roles: ["manager"],
  powers: managerPowers,
  teamName: previewTeamNames[0],
  teamColours: [...previewTeamColours[0]],
  teams: previewTeamNames.length,
  maxTeams: previewAtLimits ? MOST_TEAMS : 12,
  unsentCommissionerLink: null,
};
export const miniBeta: LeagueSummary = {
  leagueId: "preview-mini-beta" as Id<"leagues">,
  name: "Mini beta",
  roles: [],
  // Only the admin sees a league he has no part in.
  powers: adminPowers,
  teamName: null,
  teamColours: [],
  teams: 0,
  maxTeams: 4,
  unsentCommissionerLink: { email: unreachedCommissioner, reply: "paused" },
};

/** Mini beta as its one manager sees it. */
const managerInMiniBeta: LeagueSummary = { ...miniBeta, roles: ["manager"], powers: managerPowers, teamName: "Team 1", teamColours: ["red", "white"], teams: 1, unsentCommissionerLink: null };

/** The preview's manager, in two leagues: a Session (src/signIn/seam.ts), which src/app/preview.ts
 *  checks, as this folder imports no feature. */
export const manager = {
  signedIn: true,
  email: "manager@example.com",
  displayName: "manager",
  emailsOff: [],
  isAdmin: false,
  inLeague: true,
  leagues: [proLeague, managerInMiniBeta],
  switchableLeagueIds: [proLeague.leagueId, miniBeta.leagueId],
  currentLeagueId: proLeague.leagueId,
} as const;

/** How many gameweeks the preview's season has: a made-up Premier League season's. The real count
 *  is the season's own, from the server (#1618). */
export const previewSeasonGameweeks = 38;

/** The gameweeks the preview's league leaves unticked: a Christmas break. */
export const previewChristmasBreak: readonly number[] = [17, 18, 19];

/** The gameweek the preview's league scores from: the first, as its table is scored from it. */
export const previewScoringStart = 1;

/** What the preview says of a change it doesn't make: what that left. */
export const previewSaid = (outcome: string) => `This is a preview: ${outcome}.`;

/** The address's search key for the dev-only chaos switch (#2138): `&chaos=slow` makes every preview
 *  save wait CHAOS_SLOW_MS, `&chaos=fail` makes every one fail, so the random clicker
 *  (tests/clicker/) can press a screen while a save is out or after one failed. */
export const CHAOS_KEY = "chaos";
export const CHAOS_MODES = ["slow", "fail"] as const;
type ChaosMode = (typeof CHAOS_MODES)[number];
/** How long a save waits under `chaos=slow`: long enough to press again before it lands. */
export const CHAOS_SLOW_MS = 3 * SECOND_MS;
/** What a save says under `chaos=fail`, as a live seam answers one that went wrong. */
export const chaosFailedWords = previewSaid("the save failed");

/** The chaos the address the app opened at asks for, read once, so it lasts as the manager moves
 *  round the app; none off the dev server. */
const chaos: ChaosMode | null = (() => {
  // No address first: Playwright's specs load this file in Node, with no import.meta.env, and the
  // Convex tests' edge runtime has a window with no location.
  const search = globalThis.location?.search;
  if (search === undefined || !import.meta.env.DEV) return null;
  const asked = new URLSearchParams(search).get(CHAOS_KEY);
  return CHAOS_MODES.find((mode) => mode === asked) ?? null;
})();

/** A preview save's chaos: waits under `slow`, and is the failed save's words under `fail`, else
 *  null, and the save goes on. */
export async function previewChaos(): Promise<string | null> {
  if (chaos === "slow") await new Promise((resolve) => setTimeout(resolve, CHAOS_SLOW_MS));
  return chaos === "fail" ? chaosFailedWords : null;
}

/** A change the preview doesn't make, saying what that left. */
export const previewSays = (outcome: string) => async () => (await previewChaos()) ?? previewSaid(outcome);
/** A change the preview takes and forgets, saying nothing went wrong (null), as a made one does. */
export const previewDone = () => previewChaos();
/** A change the preview makes for the session, `save`, after its chaos: under `fail` it isn't made,
 *  and says so. */
export const previewSaves =
  <Args extends unknown[], Answer>(save: (...args: Args) => Promise<Answer>) =>
  async (...args: Args): Promise<Answer | string> =>
    (await previewChaos()) ?? save(...args);
