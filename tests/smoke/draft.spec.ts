// The draft room in a real browser on the dev server's preview (#1665; spec/04, The draft room):
// the preview manager's Saka Potatoes is on the clock (src/draft/preview.ts), so a free player's
// Draft button takes him, and one his squad can't hold is refused in his panel. The preview's pick
// changes nothing (its makePick saves no pick), so the board and the squad can't show it: the
// journey stops once the pick goes through with no problem said. Fails on any console or page error
// (errorsTest.ts).

import { expect, type Page } from "@playwright/test";
import { DRAFT_PATH } from "../../src/frame/menu";
import { BOARD_TITLE, draftPlayerWords, nextHead, notLegalWords, onTheClockHead, PLAYERS_TITLE, selectLabel, statsLabel, wholeBoardWords } from "../../src/draft/words";
import { currentLeagueLabel } from "../../src/frame/words";
import { LEAGUES_TITLE } from "../../src/leagues/words";
import { tagShortWords } from "../../src/patches/words";
import { DESK, LAPTOP, NARROWEST_DESK, PHONE } from "../../scripts/viewports.mjs";
import { test } from "../support/smoke/errorsTest";
import { previewUrl } from "../support/smoke/previewUrl";

/** Scouting's preview players (src/scouting/preview.ts): Salah undrafted, Rice an Arsenal player
 *  the reader's squad, at its Arsenal maximum, can't take. */
const SALAH = "Salah";
const RICE = "Rice";

test.describe("the draft room, on the dev server's preview", { tag: "@dev" }, () => {
  test.use({ viewport: DESK });

  test("refuses a player the squad can't hold, and drafts one it can", async ({ page }) => {
    await page.goto(previewUrl(DRAFT_PATH, "manager"));
    await expect(page.getByRole("region", { name: BOARD_TITLE, exact: true })).toBeVisible();
    const players = page.getByRole("region", { name: new RegExp(`^${PLAYERS_TITLE}`) });

    await players.getByRole("button", { name: selectLabel(RICE) }).click();
    const draftRice = page.getByRole("button", { name: draftPlayerWords(RICE) });
    await expect(draftRice).toBeDisabled();
    await expect(draftRice).toContainText(notLegalWords.clubFull);

    await players.getByRole("button", { name: selectLabel(SALAH) }).click();
    const draftSalah = page.getByRole("button", { name: draftPlayerWords(SALAH) });
    await expect(draftSalah).toBeEnabled();
    await draftSalah.click();
    // The pick went through: no problem is said. The preview saves no pick, so the board and the
    // squad stay as they were.
    await expect(page.getByRole("alert")).toHaveCount(0);
  });

  // A slow draft's clock and waits are the bar's longest words, and everyday team names still show whole.
  for (const viewport of [DESK, LAPTOP]) {
    test(`S04.88 shows both team names whole in a slow draft's title bar at ${viewport.width}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(previewUrl(`${DRAFT_PATH}?draft=slow`, "manager"));
      for (const head of [onTheClockHead, nextHead]) {
        const name = page.locator("dt").filter({ hasText: new RegExp(`^${head}$`) }).locator("xpath=following-sibling::dd[1]").locator("[title]");
        await expect(name).toBeVisible();
        expect(await name.evaluate((element) => element.scrollWidth - element.clientWidth), `${head}'s words cut`).toBe(0);
      }
    });
  }

  // S04.47: scrolled well down the list, the title bar stays at the top of the window, the list's
  // column heads under it, and the selected player's Draft button beside them, with the auto-pick
  // notice pinned in the bar too.
  for (const [named, path] of [
    ["", DRAFT_PATH],
    [" with the auto-pick notice", `${DRAFT_PATH}?autoPick=missed`],
  ] as const) {
    test(`S04.47 keeps the clock, the column heads and the Draft button on screen as he scrolls${named}`, async ({ page }) => {
      await page.goto(previewUrl(path, "manager"));
      const players = page.getByRole("region", { name: new RegExp(`^${PLAYERS_TITLE}`) });
      await players.getByRole("button", { name: selectLabel(SALAH) }).click();
      await scrollToFoot(page);
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(SCROLLED_WELL_DOWN);

      const title = page.getByRole("heading", { level: 1 });
      const clock = page.locator("dt").filter({ hasText: onTheClockHead }).locator("xpath=following-sibling::dd[1]").getByText(/^\d:\d\d$/);
      const heads = players.locator("thead");
      for (const shown of [title, clock, heads, page.getByRole("button", { name: draftPlayerWords(SALAH) })]) await expect(shown).toBeInViewport();
      // The heads sit under the title bar, none of them behind it.
      const bar = (await title.boundingBox())!;
      expect((await heads.boundingBox())!.y).toBeGreaterThanOrEqual(bar.y + bar.height);
    });

    // S13.10: the top bar's league list opens over the pinned title bar, so every league in it can
    // be pressed; a press on anything covering one would close the list instead (#4803). A trial
    // press checks nothing covers it without switching league.
    test(`S13.10 opens the league list over the draft room's title bar${named}`, async ({ page }) => {
      await page.goto(previewUrl(path, "manager"));
      await page.getByRole("button", { name: new RegExp(`^${currentLeagueLabel}`) }).click();
      const choices = await page.getByRole("list", { name: LEAGUES_TITLE }).getByRole("button").all();
      expect(choices.length).toBeGreaterThan(1);
      for (const choice of choices) await choice.click({ trial: true, timeout: HIT_TIMEOUT_MS });
    });
  }
});

test.describe("the draft room on the narrowest desk, on the dev server's preview", { tag: "@dev" }, () => {
  test.use({ viewport: NARROWEST_DESK });

  // S04.47: at 1024 the right-hand column stays beside the list, so the Draft button of a player
  // picked near the top is on screen, then and well down the list (#4803).
  test("S04.47 keeps the Draft button beside the list at 1024", async ({ page }) => {
    await page.goto(previewUrl(DRAFT_PATH, "manager"));
    const players = page.getByRole("region", { name: new RegExp(`^${PLAYERS_TITLE}`) });
    await players.getByRole("button", { name: selectLabel(SALAH) }).click();
    const draftSalah = page.getByRole("button", { name: draftPlayerWords(SALAH) });
    await expect(draftSalah).toBeInViewport();
    await scrollToFoot(page);
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(SCROLLED_WELL_DOWN);
    await expect(draftSalah).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    // The list's bar keeps its stats inside the list, never over the panel beside it.
    const list = (await players.boundingBox())!;
    const stats = (await players.getByRole("combobox", { name: statsLabel }).boundingBox())!;
    expect(stats.x + stats.width).toBeLessThanOrEqual(list.x + list.width);
  });
});

test.describe("the draft room on a phone, on the dev server's preview", { tag: "@dev" }, () => {
  test.use({ viewport: PHONE });

  test("S04.89 keeps All rounds and the scoring notice inside the title bar", async ({ page }) => {
    await page.goto(previewUrl(DRAFT_PATH, "manager"));
    const bar = page.getByRole("heading", { level: 1 }).locator("xpath=..");
    await expect(bar).toBeVisible();
    const foot = await bar.evaluate((element) => element.getBoundingClientRect().bottom);
    for (const held of [bar.getByRole("button", { name: wholeBoardWords }), bar.getByRole("button", { name: tagShortWords })]) {
      const box = (await held.boundingBox())!;
      expect(box.y + box.height).toBeLessThan(foot);
    }
  });

  test("S04.47 pins nothing, and doesn't scroll sideways", async ({ page }) => {
    await page.goto(previewUrl(DRAFT_PATH, "manager"));
    await expect(page.getByRole("region", { name: BOARD_TITLE, exact: true })).toBeVisible();
    await scrollToFoot(page);
    await expect(page.getByRole("heading", { level: 1 })).not.toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  });
});

/** How far down a scroll to the foot of the room's preview must reach to test what stays. */
const SCROLLED_WELL_DOWN = 200;
/** How long a press waits for its league to be uncovered before it fails, well under the test's own. */
const HIT_TIMEOUT_MS = 3000;

/** Scrolls the window to the foot of the page, the players list's last rows. */
const scrollToFoot = (page: Page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
