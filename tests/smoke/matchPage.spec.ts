// The match page between the phone and the desk, on the dev server's preview (#3942: the random
// clicker found the page 674 wide at 648, Nottingham Forest's name too long for its half of the
// scoreboard). Fails on any console or page error (errorsTest.ts).

import { expect } from "@playwright/test";
import { previewMatch } from "../../src/competition/matchPreview";
import { matchPath } from "../../src/competition/paths";
import { SCORE_LABEL } from "../../src/competition/words";
import { DESK } from "../../scripts/viewports.mjs";
import { test } from "../support/smoke/errorsTest";
import { expectPageSound } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

const { home, away } = previewMatch;
const davis = 455084;

test.describe("the match page at 648 wide, on the dev server's preview", { tag: "@dev" }, () => {
  test.use({ viewport: DESK });

  // S12.14: WCAG 2.1 AA's reflow, so the page never scrolls sideways, a player's panel open.
  test("S12.14: the match page stays inside the window at 648 with a player open, the desk keeping both names", async ({ page }) => {
    await page.goto(previewUrl(`${matchPath(previewMatch.fixtureCode)}?player=${davis}`, "manager"));
    const scoreboard = page.getByRole("region", { name: SCORE_LABEL });
    await expect(scoreboard.getByRole("link", { name: away.name, exact: true })).toBeVisible();
    await expect(scoreboard.getByRole("link", { name: home.name, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "McAtee", exact: true }).first().click();
    await page.setViewportSize({ width: 648, height: DESK.height });
    await expectPageSound(page);
  });
});
