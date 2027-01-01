// The top menu and each section's tabs (spec/12-screens.md, "The frame"), which its pages' title
// plates hold or sit over (src/ui/pageTabs.tsx).
// The sections are the screens spec/12 lists, in R3·1's order (docs/design/mockups/PlateOne.dc.html),
// with the Premier League as its own section (spec/18) and Scouting in place of Players (spec/19).
// Each section's tabs are its approved picture's (My team's are R3·1's); a section with none has
// no tabs.

import { PLAYER_CARD_ROUTE } from "../playerCard/paths";
import { DRAFT_TITLE, MAIL_TITLE, menuWords } from "../shared/words";
import { commissionerMenuWords } from "./words";

type Page = { label: string; path: string };
/** `tabsInPlate` when its pages' title plate holds its tabs, as the approved Trades and Commissioner
 *  pictures draw them and Home's do (Craig, 1 Jan 2027); otherwise they are a row under the plate,
 *  as My team's. */
export type Section = Page & { tabs: readonly Page[]; tabsInPlate?: true };

export const HOME_PATH = "/home";
/** League home's News tab (#1356): every team's moves. */
export const HOME_NEWS_PATH = `${HOME_PATH}/news`;
/** League home's Calendar tab (#2683): the league's month. */
export const HOME_CALENDAR_PATH = `${HOME_PATH}/calendar`;
export const MY_TEAM_PATH = "/team";
export const MY_TEAM_SQUAD_PATH = `${MY_TEAM_PATH}/squad`;
export const MY_TEAM_FIXTURES_PATH = `${MY_TEAM_PATH}/fixtures`;
export const MY_TEAM_TRANSACTIONS_PATH = `${MY_TEAM_PATH}/transactions`;
/** My team's Settings tab: the team's name and colours (S12.32). */
export const MY_TEAM_SETTINGS_PATH = `${MY_TEAM_PATH}/settings`;
export const MAIL_PATH = "/mail";
export const TABLE_PATH = "/table";
export const SCOUTING_PATH = "/scouting";
export const MATCHUP_PATH = "/matchup";
export const TRADES_PATH = "/trades";
/** Trades' New offer tab (#383). */
export const TRADES_NEW_PATH = `${TRADES_PATH}/new`;
export const PREMIER_LEAGUE_PATH = "/premier-league";
/** The Commissioner section (S12.18): its Gameweeks tab, then Invites, Squads and Settings. */
export const COMMISSIONER_PATH = "/commissioner";
export const COMMISSIONER_INVITES_PATH = `${COMMISSIONER_PATH}/invites`;
export const COMMISSIONER_SQUADS_PATH = `${COMMISSIONER_PATH}/squads`;
export const COMMISSIONER_SETTINGS_PATH = `${COMMISSIONER_PATH}/settings`;

const sections: readonly Section[] = [
  {
    label: menuWords.home,
    path: HOME_PATH,
    tabsInPlate: true,
    // Overview, News and Calendar, as the approved Home pictures have them.
    tabs: [
      { label: menuWords.overview, path: HOME_PATH },
      { label: menuWords.news, path: HOME_NEWS_PATH },
      { label: menuWords.calendar, path: HOME_CALENDAR_PATH },
    ],
  },
  {
    label: menuWords.myTeam,
    path: MY_TEAM_PATH,
    tabs: [
      { label: menuWords.tactics, path: MY_TEAM_PATH },
      { label: menuWords.squad, path: MY_TEAM_SQUAD_PATH },
      { label: menuWords.fixtures, path: MY_TEAM_FIXTURES_PATH },
      { label: menuWords.transactions, path: MY_TEAM_TRANSACTIONS_PATH },
      { label: menuWords.settings, path: MY_TEAM_SETTINGS_PATH },
    ],
  },
  { label: menuWords.matchup, path: MATCHUP_PATH, tabs: [] },
  { label: menuWords.table, path: TABLE_PATH, tabs: [] },
  { label: menuWords.scouting, path: SCOUTING_PATH, tabs: [] },
  {
    label: menuWords.trades,
    path: TRADES_PATH,
    tabsInPlate: true,
    // Offers and New offer, as the approved Trades pictures have them (#383).
    tabs: [
      { label: menuWords.offers, path: TRADES_PATH },
      { label: menuWords.newOffer, path: TRADES_NEW_PATH },
    ],
  },
  { label: menuWords.football, path: PREMIER_LEAGUE_PATH, tabs: [] },
  { label: MAIL_TITLE, path: MAIL_PATH, tabs: [] },
];

/** The draft room (spec/04, The draft room): in the menu after My team, as the approved picture
 *  has it, from the moment the league is set up until the draft is over (Craig, 4 Nov 2026). */
export const DRAFT_PATH = "/draft";
const draftSection: Section = { label: DRAFT_TITLE, path: DRAFT_PATH, tabs: [] };

/** The Commissioner section (S12.18): after Mail, for the commissioner and co-commissioner only,
 *  its tabs Gameweeks | Invites | Squads | Settings, as docs/design/approved/commissioner-gameweeks
 *  draws them. */
const commissionerSection: Section = {
  label: commissionerMenuWords.commissioner,
  path: COMMISSIONER_PATH,
  tabsInPlate: true,
  tabs: [
    { label: commissionerMenuWords.gameweeks, path: COMMISSIONER_PATH },
    { label: commissionerMenuWords.invites, path: COMMISSIONER_INVITES_PATH },
    { label: commissionerMenuWords.squads, path: COMMISSIONER_SQUADS_PATH },
    { label: commissionerMenuWords.settings, path: COMMISSIONER_SETTINGS_PATH },
  ],
};

/** The menu's sections, with the draft room's while it is in the menu, and the Commissioner's for
 *  whoever runs the league (`runsLeague`). */
export const sectionsWith = (draftInMenu: boolean, runsLeague = false): readonly Section[] => [
  ...(draftInMenu ? [sections[0], sections[1], draftSection, ...sections.slice(2)] : sections),
  ...(runsLeague ? [commissionerSection] : []),
];

/** A player's card, its route's `$` parts matching any one segment. */
const PLAYER_CARD_AT = new RegExp(`^${PLAYER_CARD_ROUTE.replace(/\$\w+/g, "[^/]+")}/?$`);

/** The menu's section a page outside every section's path belongs to, marked active on the top
 *  bar: a player's card is Scouting's (its approved picture). */
export const menuPathBesides = (pathname: string): string | undefined => (PLAYER_CARD_AT.test(pathname) ? SCOUTING_PATH : undefined);

export function sectionAt(pathname: string): Section | undefined {
  return [...sections, commissionerSection].find((section) => pathname === section.path || pathname.startsWith(`${section.path}/`));
}
