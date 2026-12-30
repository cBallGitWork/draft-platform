// On a laptop the Guide's open entry sits beside its sections, at the top of the page, so an entry
// clicked far down the list is still on screen, its title showing (#4841). Fails on any console or
// page error (errorsTest.ts).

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

test.describe("on a laptop, the Guide's entry clicked is on screen (#4841)", { tag: "@dev" }, () => {
  test.use({ viewport: DESK });

  test("S23.10: 4-5-1, far down Tactics' unfolded formations", async ({ page }) => {
    await page.goto(previewUrl(GUIDE_PATH, "manager"));
    const sections = page.getByRole("region", { name: sectionsTitle, exact: true });
    await sections.getByRole("button", { name: TACTICS, exact: true }).click();
    await sections.getByRole("button", { name: presetsFoldWords(presets), exact: true }).click();
    const formation = sections.getByRole("link", { name: "4-5-1", exact: true });
    await formation.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 300);
    await formation.click();
    await expectTitleShown(page.getByRole("region", { name: "4-5-1" }).last());
  });
});
