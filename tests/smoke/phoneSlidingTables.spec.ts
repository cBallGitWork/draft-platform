// A table that slides sideways in its own box on a phone, 390 wide, on the dev server's preview,
// keeps its points, or whose row it is, pinned in view (#4520, #4762, #4842; moved here from
// phoneJobs.spec.ts). Fails on any console or page error (errorsTest.ts).

import { expect, type Locator } from "@playwright/test";
import { previewMatch } from "../../src/competition/matchPreview";
import { clubPath, matchPath } from "../../src/competition/paths";
import { clubTabWords, matchTabWords, playerStatsLabel, statViewWords } from "../../src/competition/words";
import { MY_TEAM_SQUAD_PATH, SCOUTING_PATH, TABLE_PATH } from "../../src/frame/menu";
import { scheduleTableLabel, squadViewWords } from "../../src/myTeam/squad/words";
import { playerCardPath } from "../../src/playerCard/paths";
import { SEASON_TITLE } from "../../src/playerCard/words";
import { SCORING_TAB_TITLE } from "../../src/scoring/words";
import { ARSENAL, previewPlayers } from "../../src/scouting/preview";
import { scoutingTabsLabel, scoutingTabWords, STAT_RACE_TITLE } from "../../src/scouting/words";
import { proLeague } from "../../src/shared/preview";
import { squadTableLabel } from "../../src/shared/words";
import { tableTabLink } from "../../src/table/paths";
import { SQUADS_TITLE } from "../../src/table/words";
import { PHONE } from "../../scripts/viewports.mjs";
import { test } from "../support/smoke/errorsTest";
import { expectFitsThePhone, expectPageSound } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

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
    await page.goto(previewUrl(playerCardPath(proLeague.leagueId, palmer.playerId), "manager"));
    const table = page.getByRole("region", { name: SEASON_TITLE }).getByRole("table");
    await slidingBox(table);
    const points = table.locator("tbody tr").filter({ has: page.getByRole("button") }).first().locator("td").last();
    await scrollDownTo(points);
    await expectWhollyShown(points);
  });

  test("S10.8 S12.14: a man's points in a match's Player stats, both ways", async ({ page }) => {
    await page.goto(previewUrl(matchPath(previewMatch.fixtureId), "manager"));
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

  // #5090: the Draft tab's Squads on the night slid in its box, with the preview's names and the limits' 30-character ones.
  for (const atLimits of [false, true]) {
    test(`S04.69 S12.14: the first team's name on the Table's Draft tab, its squads slid right across${atLimits ? ", at the limits" : ""}`, async ({ page }) => {
      await page.goto(previewUrl(`${TABLE_PATH}?tab=${tableTabLink("draft").search.tab}`, "manager", { atLimits }));
      const table = page.getByRole("region", { name: SQUADS_TITLE, exact: true }).getByRole("table");
      const box = await slidingBox(table);
      await box.evaluate((each) => each.scrollTo({ left: each.scrollWidth }));
      const team = table.getByRole("rowheader").first();
      await scrollDownTo(team);
      await expectWhollyShown(team.getByRole("link").first());
      await expectPageSound(page);
    });
  }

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

  // #4842: a club's Squad tab slides its figures, Minutes last, under the player's name.
  test("S18.8 S12.14: the first player's name on a club's Squad, its minutes slid right across", async ({ page }) => {
    await page.goto(previewUrl(clubPath(ARSENAL.clubId), "manager"));
    const table = page.getByRole("region", { name: clubTabWords.squad, exact: true }).getByRole("table");
    const box = await slidingBox(table);
    await box.evaluate((each) => each.scrollTo({ left: each.scrollWidth }));
    const name = table.getByRole("rowheader").first().getByRole("link").first();
    await scrollDownTo(name);
    await expectWhollyShown(name);
    await expectFitsThePhone(page);
  });
});
