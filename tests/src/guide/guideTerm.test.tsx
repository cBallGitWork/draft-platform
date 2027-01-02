// Hover help on our own terms (spec/23 S23.11): the term's hover is its Guide entry's held text, and
// following it opens that entry; never on the basics (S23.6).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { FIRST_GUIDE } from "../../../convex/guide/firstEntries";
import { MATCHUP_PATH, MY_TEAM_FIXTURES_PATH, MY_TEAM_PATH, MY_TEAM_TRANSACTIONS_PATH, PREMIER_LEAGUE_PATH, TABLE_PATH } from "../../../src/frame/menu";
import { noClaimsWords, teamsWithoutClaimsWords } from "../../../src/myTeam/claims/words";
import { LINK_ENTRIES, GUIDE_PATH, TERM_ENTRIES, type TermEntry } from "../../../src/guide/paths";
import type { GuideSection } from "../../../src/guide/seam";
import { BEST_ROLE_HEAD, bestRoleExplained } from "../../../src/myTeam/tactics/words";
import { playerCardPath } from "../../../src/playerCard/paths";
import { matchPath } from "../../../src/competition/paths";
import { provWords } from "../../../src/competition/words";
import { liveWords, provisionalWords } from "../../../src/shared/match/words";
import { autoTeamWords, awayModeHoverWords } from "../../../src/shared/words";
import { leagueTableOf, teamFixturesOf } from "../../../src/table/drawnTable";
import { FIXTURE, matchOf } from "../../support/src/matchPage.harness";
import { headToHead, teamSide } from "../../support/src/matchup.harness";
import { AT_ONE, AT_W } from "../../support/src/playerCardScreen.harness";
import { league, manager, managerIn, openApp, type AppSetUp } from "../../support/src/shell.harness";
import { roleButton, SALIBA, SAVED } from "../../support/src/tacticsScreen.harness";
import { centreViewWords } from "../../../src/matchup/words";
import { quickPickWords, runsWords } from "../../../src/myTeam/tactics/words";
import { MY_TEAM_NAME, THEIR_TEAM_NAME } from "../../support/src/teams.harness";

const AWAY_TEXT = "Away mode sets your line-up while you can't.";
const BIDS_TEXT = "Released players go on waivers, and bids on them are settled in order.";
const awayEntry ="entry-away" as Id<"guideEntries">;
const AWAY_TITLE = "Away from the site";
const sections: GuideSection[] = [
  { sectionId: "section-tactics" as Id<"guideSections">, title: "Tactics", entries: [{ entryId: awayEntry, title: AWAY_TITLE, term: TERM_ENTRIES.awayMode }] },
];
const awayTable = { leagueTable: leagueTableOf(["Ann's", "Bob's"], { autoTeams: ["Bob's"] }) };

const awayChip = async () => within((await screen.findAllByRole("rowheader"))[1]).getByText(autoTeamWords);

it("S23.11: a term's hover is its Guide entry's held text, and following it opens that entry", async () => {
  const app = openApp(TABLE_PATH, manager, { table: awayTable, guide: { sections, texts: { [AWAY_TITLE]: AWAY_TEXT } } });
  const chip = await awayChip();
  expect(chip.closest("a")?.getAttribute("title")).toBe(AWAY_TEXT);
  await userEvent.click(chip);
  expect(app.path()).toBe(GUIDE_PATH);
  expect(app.search()).toContain(awayEntry);
});

it("S23.11: a term whose entry the Guide doesn't hold keeps its own hover and opens nothing", async () => {
  openApp(TABLE_PATH, manager, { table: awayTable });
  const chip = await awayChip();
  expect(chip.getAttribute("title")).toBe(awayModeHoverWords);
  expect(chip.closest("a")).toBeNull();
});

it("S23.11: the Bids panel's own words open its Guide entry, its hover the entry's held text", async () => {
  const bidsEntry = "entry-bids" as Id<"guideEntries">;
  const bids: GuideSection[] = [
    { sectionId: "section-waivers" as Id<"guideSections">, title: "Waivers and trades", entries: [{ entryId: bidsEntry, title: "Released players and bids", term: TERM_ENTRIES.bids }] },
  ];
  const app = openApp(MY_TEAM_TRANSACTIONS_PATH, manager, { guide: { sections: bids, texts: { "Released players and bids": BIDS_TEXT } } });
  const title = await screen.findByRole("link", { name: noClaimsWords });
  expect(title.getAttribute("title")).toBe(BIDS_TEXT);
  await userEvent.click(title);
  expect(app.path()).toBe(GUIDE_PATH);
  expect(app.search()).toContain(bidsEntry);
});

it("S23.11: the commissioner's every-team bids open the same Guide entry", async () => {
  const commissioner = managerIn({ ...league, roles: ["commissioner", "manager"], powers: { names: true, runs: true } });
  openApp(`${MY_TEAM_TRANSACTIONS_PATH}?claims=everyTeam`, commissioner, { guide: guideOf(TERM_ENTRIES.bids) });
  const title = await screen.findByRole("link", { name: teamsWithoutClaimsWords(0) });
  expect(title.getAttribute("title")).toBe(TERM_TEXT);
  expect(title.getAttribute("href")).toContain(termEntry);
});

const TERM_TEXT = "What the Guide says of the term.";
const termEntry = "entry-term" as Id<"guideEntries">;
/** Whatever the admin has titled the term's entry, never its drafted title. */
const RETITLED = "Retitled by the admin";
/** A Guide holding `term`'s entry alone, retitled. */
const guideOf = (term: TermEntry) => ({
  sections: [{ sectionId: "section-term" as Id<"guideSections">, title: "Our terms", entries: [{ entryId: termEntry, title: RETITLED, term }] }],
  texts: { [RETITLED]: TERM_TEXT },
});

it("S23.11: a term whose entry the admin retitled still shows its held text and opens it", async () => {
  const app = openApp(TABLE_PATH, manager, { table: awayTable, guide: guideOf(TERM_ENTRIES.awayMode) });
  const chip = await awayChip();
  expect(chip.closest("a")?.getAttribute("title")).toBe(TERM_TEXT);
  await userEvent.click(chip);
  expect(app.search()).toContain(termEntry);
});

/** Each term that is a button or a switch on Tactics, found on screen. */
const CONTROLS: [string, { entry: TermEntry; control: () => HTMLElement }][] = [
  ["the Best XI button", { entry: TERM_ENTRIES.bestXi, control: () => screen.getByRole("button", { name: quickPickWords }) }],
  // The switch's hover sits on the box holding it and its words.
  ["the Show movement switch", { entry: TERM_ENTRIES.movement, control: () => screen.getByText(runsWords).closest<HTMLElement>("[title]") ?? document.body }],
  ["a starter's role button", { entry: TERM_ENTRIES.roles, control: () => roleButton(SALIBA.name) }],
];

it.each(CONTROLS)("S23.11: %s shows its Guide entry's held text on hover and opens nothing", async (_, { entry, control }) => {
  openApp(MY_TEAM_PATH, manager, { myTeam: { tactics: SAVED }, guide: guideOf(entry) });
  await screen.findByRole("button", { name: quickPickWords });
  expect(control().getAttribute("title")).toBe(TERM_TEXT);
  expect(control().closest("a")).toBeNull();
});

it("S23.11: the matchup's Live feed tab shows its Guide entry's held text on hover and opens nothing", async () => {
  openApp(MATCHUP_PATH, manager, { matchup: { matchup: matchupInPlay }, guide: guideOf(TERM_ENTRIES.liveFeed) });
  const tab = await screen.findByRole("button", { name: centreViewWords.vidiprinter });
  expect(tab.getAttribute("title")).toBe(TERM_TEXT);
  expect(tab.closest("a")).toBeNull();
});

/** Gameweek 1 between the two teams, its points still live. */
const TEAMS = [MY_TEAM_NAME, THEIR_TEAM_NAME];
const LIVE_WEEK = { scores: new Map([[1, new Map([[MY_TEAM_NAME, 10], [THEIR_TEAM_NAME, 30]])]]), provisional: TEAMS };
const matchupInPlay = headToHead({ kind: "scored", team: teamSide(MY_TEAM_NAME, [], []), opponent: teamSide(THEIR_TEAM_NAME, [], []) });
const liveCard = { ...AT_ONE, matches: [{ ...AT_W, provisional: true }] };

const { notFinal, bestRole } = TERM_ENTRIES;
type Spot = { path: string; setUp: AppSetUp; entry: TermEntry; name: string; times: number };
/** Every place a term reads Not final, or Live for it, and the Best role head; `times` is how often
 *  the screen says it. */
const SPOTS: [string, Spot][] = [
  ["the league table's Not final", { path: TABLE_PATH, setUp: { table: { leagueTable: leagueTableOf(TEAMS, LIVE_WEEK) } }, entry: notFinal, name: provisionalWords, times: 1 }],
  ["My team's Results' Not final", { path: MY_TEAM_FIXTURES_PATH, setUp: { myTeam: { fixtures: teamFixturesOf(TEAMS, MY_TEAM_NAME, LIVE_WEEK) } }, entry: notFinal, name: provisionalWords, times: 1 }],
  ["the matchup score's Not final", { path: MATCHUP_PATH, setUp: { matchup: { matchup: matchupInPlay } }, entry: notFinal, name: provisionalWords, times: 1 }],
  ["the Premier League table's Not final", { path: PREMIER_LEAGUE_PATH, setUp: { competition: { standings: { rows: [], provisional: true, liveGameweek: null } } }, entry: notFinal, name: provisionalWords, times: 1 }],
  ["both a match's team sheets' not final", { path: matchPath(FIXTURE), setUp: { competition: { match: matchOf() } }, entry: notFinal, name: provWords, times: 2 }],
  ["the player card's Live, in his game log and the match's breakdown", { path: playerCardPath(league.leagueId, liveCard.playerId), setUp: { playerCard: { cards: [liveCard] } }, entry: notFinal, name: liveWords, times: 2 }],
  ["the Selection table's Best role head", { path: MY_TEAM_PATH, setUp: { myTeam: { tactics: SAVED } }, entry: bestRole, name: BEST_ROLE_HEAD, times: 1 }],
];

it.each(SPOTS)("S23.11: %s shows its Guide entry's held text on hover, and opens that entry", async (_, { path, setUp, entry, name, times }) => {
  const app = openApp(path, manager, { ...setUp, guide: guideOf(entry) });
  const terms = await screen.findAllByRole("link", { name });
  expect(terms.map((term) => term.getAttribute("title"))).toEqual(Array(times).fill(TERM_TEXT));
  for (const term of terms) expect(term.getAttribute("href")).toContain(termEntry);
  await userEvent.click(terms[0]);
  expect(app.path()).toBe(GUIDE_PATH);
  expect(app.search()).toContain(termEntry);
});

it("S23.11: the Best role head keeps its own hover and opens nothing while the Guide doesn't hold its entry", async () => {
  openApp(MY_TEAM_PATH, manager, { myTeam: { tactics: SAVED } });
  const head = await screen.findByText(BEST_ROLE_HEAD);
  expect(head.getAttribute("title")).toBe(bestRoleExplained);
  expect(head.closest("a")).toBeNull();
});

it("S23.6: every term's hover help is one of our own mechanics' entries, never one of the basics", () => {
  const [basics] = FIRST_GUIDE;
  const termsIn = (sections: typeof FIRST_GUIDE) => sections.flatMap((section) => section.entries.flatMap((entry) => entry.term ?? []));
  expect(basics.section).toBe("The basics");
  // Every other key is one a screen's link opens its entry by, never a term's (S12.80, S03.19).
  const [terms, links] = [Object.values(TERM_ENTRIES), Object.values(LINK_ENTRIES)];
  expect(termsIn(FIRST_GUIDE).toSorted()).toEqual([...terms, ...links].toSorted());
  expect(termsIn([basics]).filter((term) => terms.some((each) => each === term))).toEqual([]);
});
