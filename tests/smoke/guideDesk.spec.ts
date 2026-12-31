// On a laptop the Guide's open entry stays in view beside its sections, so an entry clicked far down
// the list keeps the reader's place there, its title on screen, and stays on screen as he scrolls on
// (S23.22; #4841). Fails on any console or page error (errorsTest.ts).

import { expect } from "@playwright/test";
import { TACTICS } from "../../convex/guide/firstEntries";
import { LISTED_FORMATIONS } from "../../convex/guide/formationEntries";
import { GUIDE_PATH } from "../../src/guide/paths";
import { presetsFoldWords, sectionsTitle } from "../../src/guide/words";
import { DESK } from "../../scripts/viewports.mjs";
import { test } from "../support/smoke/errorsTest";
import { expectTitleShown } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

/** How many formations Tactics' Formations fold lists. */
const presets = LISTED_FORMATIONS.filter(({ kind }) => kind === "preset").length;

test.describe("on a laptop, the Guide's list stays put and the entry stays in view (S23.22)", { tag: "@dev" }, () => {
  test.use({ viewport: DESK });

  test("S23.22: 4-5-1, far down Tactics' unfolded formations", async ({ page }) => {
    await page.goto(previewUrl(GUIDE_PATH, "manager"));
    const sections = page.getByRole("region", { name: sectionsTitle, exact: true });
    await sections.getByRole("button", { name: TACTICS, exact: true }).click();
    await sections.getByRole("button", { name: presetsFoldWords(presets), exact: true }).click();
    const formation = sections.getByRole("link", { name: "4-5-1", exact: true });
    await formation.scrollIntoViewIfNeeded();
    // Instant, unlike the wheel's smooth scroll, so the place read is where the page has stopped.
    const place = await page.evaluate(() => {
      window.scrollBy(0, 300);
      return window.scrollY;
    });
    expect(place).toBeGreaterThan(0);
    await formation.click();
    const entry = page.getByRole("region", { name: "4-5-1" }).last();
    await expectTitleShown(entry);
    expect(await page.evaluate(() => window.scrollY)).toBe(place);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expectTitleShown(entry);
  });
});
