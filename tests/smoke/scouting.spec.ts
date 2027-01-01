// Scouting's Players tab in a real browser on the dev server's preview (#1028; the approved
// picture): it opens on free agents, the name box finds a player as it is typed, a row opens his
// panel, and Compare with your [position] puts him beside the preview manager's own player. Fails
// on any console or page error (errorsTest.ts).

import { expect } from "@playwright/test";
import { DESK, JUST_PAST_PHONE, LAPTOP, NARROWEST_DESK, PHONE } from "../../scripts/viewports.mjs";
import { SCOUTING_PATH } from "../../src/frame/menu";
import { confirmSignWords, pickUpWords, whoGoesLabel } from "../../src/playerCard/words";
import { previousPageWords } from "../../src/shared/controls/words";
import { COMPARE_YOURS_TITLE, compareTakeWords, compareWithYourWords, nameLabel, PLAYERS_TITLE, positionLabel, selectPlayerLabel } from "../../src/scouting/words";
import { test } from "../support/smoke/errorsTest";
import { expectNothingUnderASecondPress, expectPageSound } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

/** How many players a page holds. */
const PLAYERS_PAGE = 17;

test.describe("Scouting's Players tab, on the dev server's preview", { tag: "@dev" }, () => {
  test("opens on free agents, finds by name, opens a player's panel and compares him with yours", async ({ page }) => {
    await page.goto(previewUrl(SCOUTING_PATH, "manager"));
    const list = page.getByRole("region", { name: PLAYERS_TITLE });

    // Free agents first (src/scouting/preview.ts): Salah is one; Saka is the preview manager's, James on waivers.
    await expect(list.getByRole("link", { name: "Salah", exact: true })).toBeVisible();
    await expect(list.getByRole("link", { name: "Saka", exact: true })).toHaveCount(0);
    await expect(list.getByRole("link", { name: "James", exact: true })).toHaveCount(0);

    await page.getByLabel(nameLabel).fill("sal");
    await expect(list.getByRole("link", { name: "Rice", exact: true })).toHaveCount(0);
    await expect(list.getByRole("link", { name: "Salah", exact: true })).toBeVisible();

    // Salah's main position is W, where the preview manager holds Saka.
    await list.getByRole("button", { name: selectPlayerLabel("Salah", "W") }).click();
    await page.getByRole("button", { name: compareWithYourWords("W", "Saka") }).click();
    const compare = page.getByRole("region", { name: COMPARE_YOURS_TITLE });
    await expect(compare.getByRole("columnheader", { name: /^Salah/ })).toBeVisible();
    await expect(compare.getByRole("columnheader", { name: /^Saka/ })).toBeVisible();
    await expect(compare.getByRole("button", { name: compareTakeWords("pickUp", "Salah", null) })).toBeVisible();
  });

  // The question once took the Drop list's line, so Get a scout report moved up to where Sign was.
  for (const viewport of [PHONE, LAPTOP, DESK]) {
    test(`S08.59: pressing Sign twice sends no scout, ${viewport.width} wide`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(previewUrl(SCOUTING_PATH, "manager"));
      await page.getByRole("button", { name: selectPlayerLabel("Raya", "GK") }).click();
      await page.getByLabel(whoGoesLabel).selectOption({ label: "Saka" });
      await expectNothingUnderASecondPress(page, page.getByRole("button", { name: pickUpWords, exact: true }), page.getByText(confirmSignWords("Raya", "Saka")));
    });
  }

  test("turns to the next page of players and back", async ({ page }) => {
    await page.goto(previewUrl(SCOUTING_PATH, "manager"));
    const list = page.getByRole("region", { name: PLAYERS_TITLE });
    await expect(list.getByRole("rowheader")).toHaveCount(PLAYERS_PAGE);
    await list.getByRole("button", { name: /^Next/ }).click();
    await expect(list.getByRole("link", { name: "Salah", exact: true })).toHaveCount(0);
    await list.getByRole("button", { name: previousPageWords(PLAYERS_PAGE) }).click();
    await expect(list.getByRole("link", { name: "Salah", exact: true })).toBeVisible();
  });

  // The random clicker found the page 1082 wide at 1064 (nightly-51036010580-1): the compare table
  // scrolls sideways in its own panel, never the page.
  test("compares two players in a small laptop's window without widening the page", async ({ page }) => {
    await page.setViewportSize(NARROWEST_DESK);
    await page.goto(previewUrl(SCOUTING_PATH, "manager"));
    await page.getByRole("button", { name: selectPlayerLabel("Salah", "W") }).click();
    await page.getByRole("button", { name: compareWithYourWords("W", "Saka") }).click();
    await expect(page.getByRole("region", { name: COMPARE_YOURS_TITLE }).getByRole("table")).toBeVisible();
    await expectPageSound(page);
  });

  // The desk's tight controls kept a list's padding at 8px, so its arrow sat on its words (#4536);
  // the name box, a plain text box, keeps its 8px.
  test("keeps room for the arrow at the end of the Position filter on the desk (#4536)", async ({ page }) => {
    await page.goto(previewUrl(SCOUTING_PATH, "manager"));
    await expect(page.getByLabel(positionLabel, { exact: true })).toHaveCSS("padding-right", "24px");
    await expect(page.getByLabel(nameLabel)).toHaveCSS("padding-right", "8px");
  });

  // Replaying that seed on later code found the page 661 wide at 642 (#3475): from Tailwind's sm,
  // where the list's figures come back, the list scrolls sideways in its own panel, never the page.
  test("lists players in a window just past the phone's without widening the page", async ({ page }) => {
    await page.setViewportSize(JUST_PAST_PHONE);
    await page.goto(previewUrl(SCOUTING_PATH, "manager"));
    await expect(page.getByRole("region", { name: PLAYERS_TITLE }).getByRole("rowheader")).toHaveCount(PLAYERS_PAGE);
    await expectPageSound(page);
  });
});
