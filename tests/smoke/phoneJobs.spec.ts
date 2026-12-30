// A manager's weekly jobs on a phone, 390 wide, on the dev server's preview (#2879): set a lineup,
// make a waiver claim, read a matchup (whose second pitch, and an empty breakdown), read Mail. After every step the page still fits the window
// sideways and has no tap under the tap size, the checks builtScreens.spec.ts makes only as each
// screen opens (S12.14: the whole of WCAG 2.1 AA, its reflow among it). And what a tap opens under
// the list is scrolled to, its title on screen (#4519). Fails on any console or page error (errorsTest.ts).

import { expect, type Locator, type Page } from "@playwright/test";
import { BOARD_TITLE } from "../../src/draft/words";
import { DRAFT_PATH, MAIL_PATH, MATCHUP_PATH, MY_TEAM_PATH, MY_TEAM_SQUAD_PATH, SCOUTING_PATH, TABLE_PATH } from "../../src/frame/menu";
import { openPanelLabel, scheduleTableLabel, squadViewWords } from "../../src/myTeam/squad/words";
import { squadTableLabel } from "../../src/shared/words";
import { previewPlayerCard } from "../../src/playerCard/preview";
import { SEASON_TITLE } from "../../src/playerCard/words";
import { SCORING_TAB_TITLE } from "../../src/scoring/words";
import { COMPARE_YOURS_TITLE, compareWithYourWords, scoutingTabsLabel, scoutingTabWords, selectPlayerLabel, STAT_RACE_TITLE } from "../../src/scouting/words";
import { tableTabLink } from "../../src/table/paths";
import { SAKA } from "../support/smoke/previewSaka";
import { closeBreakdownLabel, LINEUP_TITLE, openBreakdownLabel } from "../../src/matchup/words";
import { nothingEarnedWords } from "../../src/shared/match/words";
import { previewOpponent } from "../../src/shared/previewDraw";
import { LETTERS_TITLE } from "../../src/mail/words";
import { previewLongSenderName, previewLongSenderSubject } from "../../src/mail/preview";
import { savedWords, selectionTableLabel, swapLabel } from "../../src/myTeam/tactics/words";
import { playerCardPath } from "../../src/playerCard/paths";
import { previewMatch } from "../../src/competition/matchPreview";
import { matchPath } from "../../src/competition/paths";
import { matchTabWords, playerStatsLabel, statViewWords } from "../../src/competition/words";
import { previewWaiverOutcomes } from "../../src/playerCard/preview";
import { claimWords, whoGoesLabel } from "../../src/playerCard/words";
import { previewPlayers } from "../../src/scouting/preview";
import { previewSaid, proLeague } from "../../src/shared/preview";
import { FIXED_NOW } from "../../scripts/fixedClock.mjs";
import { DESK, PHONE } from "../../scripts/viewports.mjs";
import { test } from "../support/smoke/errorsTest";
import { expectPageSound, expectTapsBigEnough, expectTitleShown } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

/** The page fits the phone and every tap on it is big enough for a thumb. */
async function expectFitsThePhone(page: Page) {
  await expectPageSound(page);
  await expectTapsBigEnough(page);
}

test.describe("the weekly jobs on a phone, on the dev server's preview", { tag: "@dev" }, () => {
  test.use({ viewport: PHONE });

  // S05.9: tap a player, then a lit one, to swap them.
  test("S05.9 S12.14: swaps a starter with a bench player on the phone", async ({ page }) => {
    await page.goto(previewUrl(MY_TEAM_PATH, "manager"));
    await expectFitsThePhone(page);
    await page.getByRole("table", { name: selectionTableLabel }).getByRole("button", { name: "Haaland", exact: true }).click();
    await expectFitsThePhone(page);
    await page.getByRole("button", { name: swapLabel("Haaland", "Watkins") }).first().click();
    await expect(page.getByRole("status").filter({ hasText: savedWords(FIXED_NOW) })).toBeVisible();
    await expectFitsThePhone(page);
  });

  // S08.32: the player card's bid, with the line saying when bids settle beside it.
  test("S08.32 S12.14: claims a player off waivers on the phone", async ({ page }) => {
    const james = previewPlayers.find((player) => player.name === "James")!.code;
    await page.goto(previewUrl(playerCardPath(proLeague.leagueId, james), "manager"));
    await expectFitsThePhone(page);
    await page.getByLabel(whoGoesLabel).selectOption({ label: "Saka" });
    await page.getByRole("button", { name: claimWords }).click();
    await expect(page.getByRole("alert")).toHaveText(previewSaid(previewWaiverOutcomes.claim));
    await expectFitsThePhone(page);
  });

  // S12.31: the matchup's header in the two teams' colours, over both sides' pitches.
  test("S12.31 S12.14: reads the matchup and a man's breakdown on the phone", async ({ page }) => {
    await page.goto(previewUrl(`${MATCHUP_PATH}?minute=60`, "manager"));
    await expectFitsThePhone(page);
    // The opponent's man, under the pitches: his breakdown opens back up between them, scrolled to
    // with its title (#4519).
    await page.getByRole("button", { name: openBreakdownLabel("Mateta") }).click();
    await expect(page.getByRole("region", { name: /Mateta/ }).getByRole("heading").first()).toBeInViewport();
    await expect(page.getByRole("button", { name: closeBreakdownLabel })).toBeVisible();
    await expectFitsThePhone(page);
  });

  // S12.14: on a phone the second pitch is a screen below the teams' names, so its heading names
  // its team in place of "Line-up" (#4530).
  test("S12.14: heads the opponent's line-up with his team's name on the phone", async ({ page }) => {
    await page.goto(previewUrl(MATCHUP_PATH, "manager"));
    const heading = page.getByRole("heading", { name: previewOpponent, exact: true });
    const name = heading.getByRole("link", { name: previewOpponent, exact: true });
    await expect(name).toBeVisible();
    expect((await name.boundingBox())!.width).toBeGreaterThan(1);
    await expect(heading.getByText(LINEUP_TITLE)).toBeHidden();
    await expectFitsThePhone(page);
  });

  // S12.14: a man who scored nothing has "No category earned him points." across the panel on one
  // line, never one word to a line down its left side (#4530); Henderson sits on the bench unused.
  test("S12.14: puts the line for a man who earned nothing on one line on the phone", async ({ page }) => {
    await page.goto(previewUrl(`${MATCHUP_PATH}?minute=final`, "manager"));
    await page.getByRole("button", { name: openBreakdownLabel("Henderson"), exact: true }).first().click();
    const lines = await page.getByText(nothingEarnedWords).evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
    });
    expect(lines).toBe(1);
    await expectFitsThePhone(page);
  });

  // S10.8: a match's Player stats tab, its stats then its points; each club's table scrolls sideways
  // in its own panel, never the page (#3006: the random clicker found the page 648 wide at 602).
  test("S10.8 S12.14: reads a match's Player stats on the phone", async ({ page }) => {
    await page.goto(previewUrl(matchPath(previewMatch.fixtureCode), "manager"));
    await expectFitsThePhone(page);
    await page.getByRole("button", { name: matchTabWords.playerStats }).click();
    await expect(page.getByRole("table", { name: playerStatsLabel(previewMatch.home.name) })).toBeVisible();
    await expectFitsThePhone(page);
    await page.getByRole("radio", { name: statViewWords.points }).check({ force: true });
    await expectFitsThePhone(page);
  });

  // S12.14: the draft board's ten teams keep a width that holds a chip and a name, the board sliding
  // sideways in its own box, never the page (#4522: "Haalaı", "Pickfo", chopped mid-letter). The
  // preview names each man in full, as Sportmonks does, and the board shows his surname (#4684:
  // "Erling Haala…", "Mohamed Sa…"); "Pedro Porro" is "Porro", "João Pedro" "Pedro".
  test("S12.14: reads every name on the ten-team draft board on the phone", async ({ page }) => {
    await page.goto(previewUrl(DRAFT_PATH, "manager"));
    const board = page.getByRole("region", { name: BOARD_TITLE, exact: true });
    for (const name of ["Haaland", "Salah", "Calvert-Lewin", "Porro", "Pedro"]) await expect(board.getByText(name, { exact: true })).toBeVisible();
    const names = board.locator("td > span.flex > span");
    expect(await names.count()).toBeGreaterThan(0);
    const cut = await names.evaluateAll((spans) => spans.filter((span) => span.scrollWidth > span.clientWidth).map((span) => span.textContent));
    expect(cut).toEqual([]);
    await expectFitsThePhone(page);
  });

  // S16.3: Mail split All | Needs you | Unread, a letter opened from the list.
  test("S16.3 S12.14: opens a letter in Mail on the phone", async ({ page }) => {
    await page.goto(previewUrl(MAIL_PATH, "manager"));
    await expectFitsThePhone(page);
    const letters = page.getByRole("region", { name: LETTERS_TITLE });
    const first = letters.getByRole("button").first();
    await first.click();
    // The letter opens under every other one, scrolled to with its title (#4519).
    await expect(page.getByRole("article").getByRole("heading")).toBeInViewport();
    await expect(first).toHaveAttribute("aria-current", "true");
    await expectFitsThePhone(page);
  });

  // S16.11: a sender's name is the front of his email, so a long one is normal; cut short, it
  // leaves the kind and the whole date on the open letter's plate (#4532).
  test("S16.11 S12.14: a letter from a long-named sender keeps its date on the phone", async ({ page }) => {
    expect(previewLongSenderName.length).toBeGreaterThanOrEqual(25);
    await page.goto(previewUrl(MAIL_PATH, "manager"));
    await page.getByRole("region", { name: LETTERS_TITLE }).getByRole("button").filter({ hasText: previewLongSenderSubject }).click();
    const open = page.getByRole("region", { name: new RegExp(previewLongSenderName) });
    await expect(open).toBeVisible();
    const panel = (await open.boundingBox())!;
    const date = (await open.locator("time").first().boundingBox())!;
    expect(date.x + date.width).toBeLessThanOrEqual(panel.x + panel.width);
    await expectFitsThePhone(page);
  });
});

/** A table that slides sideways in its own box on the phone, that box: it slides, the page doesn't. */
async function slidingBox(table: Locator) {
  const box = table.locator("xpath=..");
  expect(await box.evaluate((each) => each.scrollWidth > each.clientWidth)).toBe(true);
  return box;
}

/** Scrolls the page down to `cell`, never sideways, so only its table's pinning keeps it on screen. */
const scrollDownTo = (cell: Locator) => cell.evaluate((each) => window.scrollTo(0, window.scrollY + each.getBoundingClientRect().top - 120));

/** The cell is whole on the phone's screen. */
const expectWhollyShown = (cell: Locator) => expect(cell).toBeInViewport({ ratio: 1 });

test.describe("on a phone, a sliding table keeps its points, or whose row it is, in view (#4520)", { tag: "@dev" }, () => {
  test.use({ viewport: PHONE });

  test("S12.14: the first match's points on a player card", async ({ page }) => {
    const palmer = previewPlayers.find((player) => player.name === "Palmer")!;
    await page.goto(previewUrl(playerCardPath(proLeague.leagueId, palmer.code), "manager"));
    const table = page.getByRole("region", { name: SEASON_TITLE }).getByRole("table");
    await slidingBox(table);
    const points = table.locator("tbody tr").filter({ has: page.getByRole("button") }).first().locator("td").last();
    await scrollDownTo(points);
    await expectWhollyShown(points);
  });

  test("S10.8 S12.14: a man's points in a match's Player stats, both ways", async ({ page }) => {
    await page.goto(previewUrl(matchPath(previewMatch.fixtureCode), "manager"));
    await page.getByRole("button", { name: matchTabWords.playerStats }).click();
    const table = page.getByRole("table", { name: playerStatsLabel(previewMatch.home.name) });
    const points = table.locator("tbody tr").first().locator("td").last();
    await slidingBox(table);
    await scrollDownTo(points);
    await expectWhollyShown(points);
    await page.getByRole("radio", { name: statViewWords.points }).check({ force: true });
    await expectWhollyShown(points);
  });

  test("S12.14 S19.1: the first team's name in Scouting's Leaders, its figures slid right across", async ({ page }) => {
    await page.goto(previewUrl(SCOUTING_PATH, "manager"));
    await page.getByRole("group", { name: scoutingTabsLabel }).getByRole("button", { name: scoutingTabWords.statRace, exact: true }).click();
    const table = page.getByRole("region", { name: STAT_RACE_TITLE, exact: true }).getByRole("table");
    const box = await slidingBox(table);
    await box.evaluate((each) => each.scrollTo({ left: each.scrollWidth }));
    const team = table.getByRole("rowheader").first();
    await scrollDownTo(team);
    await expectWhollyShown(team);
  });

  test("S12.19 S12.14: the first stat's name on the Table's Scoring, its areas slid right across", async ({ page }) => {
    await page.goto(previewUrl(`${TABLE_PATH}?tab=${tableTabLink("scoring").search.tab}`, "manager"));
    const table = page.getByRole("region", { name: SCORING_TAB_TITLE, exact: true }).getByRole("table");
    const box = await slidingBox(table);
    await box.evaluate((each) => each.scrollTo({ left: each.scrollWidth }));
    const stat = table.getByRole("rowheader").first();
    await scrollDownTo(stat);
    await expectWhollyShown(stat);
    await expectFitsThePhone(page);
  });

  // #4762: the squad's figures slide under the player's name, in both of the table's views.
  for (const view of ["stats", "schedule"] as const) {
    test(`S12.14: the first player's name on My team's Squad, its ${view} slid right across`, async ({ page }) => {
      await page.goto(previewUrl(MY_TEAM_SQUAD_PATH, "manager"));
      // A check before the squad draws is lost. The label's end is the view's own; the team's name is the preview's.
      await expect(page.getByRole("table", { name: squadTableLabel("") })).toBeVisible();
      if (view === "schedule") await page.getByRole("radio", { name: squadViewWords.schedule }).check({ force: true });
      const table = page.getByRole("table", { name: (view === "stats" ? squadTableLabel : scheduleTableLabel)("") });
      const box = await slidingBox(table);
      await box.evaluate((each) => each.scrollTo({ left: each.scrollWidth }));
      const name = table.getByRole("rowheader").first().getByRole("button");
      await scrollDownTo(name);
      await expectWhollyShown(name);
    });
  }
});

test.describe("on a phone, what a tap opens is scrolled to (#4519)", { tag: "@dev" }, () => {
  test.use({ viewport: PHONE });

  test("S12.14 S19.3: a player's panel, then Compare, in Scouting", async ({ page }) => {
    await page.goto(previewUrl(SCOUTING_PATH, "manager"));
    await page.getByRole("button", { name: selectPlayerLabel("Salah", "W") }).click();
    await expectTitleShown(page.getByRole("region", { name: /Salah/ }).last());
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.getByRole("button", { name: compareWithYourWords("W", "Saka") }).click();
    await expectTitleShown(page.getByRole("region", { name: COMPARE_YOURS_TITLE }));
  });

  test("S12.14 S19.1: the picked team's panel in Scouting's Leaders", async ({ page }) => {
    await page.goto(previewUrl(SCOUTING_PATH, "manager"));
    await page.getByRole("group", { name: scoutingTabsLabel }).getByRole("button", { name: scoutingTabWords.statRace, exact: true }).click();
    // The second team in the table, near the top, the panel under every other team.
    const second = page.getByRole("region", { name: STAT_RACE_TITLE, exact: true }).getByRole("rowheader").nth(1).getByRole("button");
    const team = (await second.textContent())!;
    await second.click();
    await expectTitleShown(page.getByRole("region", { name: team, exact: true }));
  });

  test("S10.9 S12.14: a man's panel on a match's Overview", async ({ page }) => {
    await page.goto(previewUrl(matchPath(previewMatch.fixtureCode), "manager"));
    await page.getByRole("button", { name: "McAtee", exact: true }).first().click();
    await expectTitleShown(page.getByRole("region", { name: /McAtee/ }).first());
  });

  test("S12.14 UI-188: a player's panel on My team's Squad", async ({ page }) => {
    await page.goto(previewUrl(MY_TEAM_SQUAD_PATH, "manager"));
    await page.getByRole("button", { name: openPanelLabel(SAKA.name), exact: true }).click();
    await expectTitleShown(page.getByRole("region", { name: SAKA.name, exact: true }));
  });

  test("S12.19 S12.14: the picked stat's panel on the Table's Scoring", async ({ page }) => {
    await page.goto(previewUrl(`${TABLE_PATH}?tab=${tableTabLink("scoring").search.tab}`, "manager"));
    // The second stat, near the top, the panel under every other stat.
    const second = page.getByRole("region", { name: SCORING_TAB_TITLE, exact: true }).getByRole("rowheader").nth(1).getByRole("button");
    const stat = (await second.textContent())!;
    await second.click();
    await expectTitleShown(page.getByRole("region", { name: stat, exact: true }));
  });

  test("S12.14: the picked match's breakdown on a player card", async ({ page }) => {
    const palmer = previewPlayers.find((player) => player.name === "Palmer")!;
    await page.goto(previewUrl(playerCardPath(proLeague.leagueId, palmer.code), "manager"));
    const { gameweek, home, away, score } = previewPlayerCard.usePlayerCard(proLeague.leagueId, palmer.code, Date.now())!.matches[1];
    const atHome = home.code === palmer.club.code;
    const against = `${(atHome ? away : home).shortName} (${atHome ? "H" : "A"})`;
    await page.getByRole("region", { name: SEASON_TITLE }).getByRole("button", { name: against }).first().click();
    await expectTitleShown(page.getByRole("region", { name: `GW${gameweek}, ${against} ${score!.home}–${score!.away}` }));
  });

  test("S12.14: at the desk, where the panel opens beside the list, the page stays put", async ({ page }) => {
    await page.setViewportSize(DESK);
    await page.goto(previewUrl(`${TABLE_PATH}?tab=${tableTabLink("scoring").search.tab}`, "manager"));
    const last = page.getByRole("region", { name: SCORING_TAB_TITLE, exact: true }).getByRole("rowheader").last().getByRole("button");
    await last.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => window.scrollY);
    await last.click();
    await expect(page.getByRole("region", { name: (await last.textContent())!, exact: true })).toBeAttached();
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
  });
});
