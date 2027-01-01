// My team's Tactics tab in a real browser on the dev server's preview (#1665; spec/05, Moving
// players): Haaland, up front in the preview's 4-2-3-1 (src/myTeam/tactics/preview.ts), is picked
// up and swapped with Watkins on the bench; the move saves itself, the pitch shows Watkins in his
// place and Haaland on the bench, and the line under the toolbar says when it saved, on the smoke
// run's fixed clock. Fails on any console or page error (errorsTest.ts).

import { expect } from "@playwright/test";
import { MY_TEAM_PATH, MY_TEAM_SQUAD_PATH } from "../../src/frame/menu";
import { squadTableLabel } from "../../src/myTeam/squad/words";
import { flaggedMarkLabel, onPitchWords, pitchLabel, savedWords, selectionTableLabel, swapLabel } from "../../src/myTeam/tactics/words";
import { FIXED_NOW } from "../../scripts/fixedClock.mjs";
import { DESK } from "../../scripts/viewports.mjs";
import { test } from "../support/smoke/errorsTest";
import { previewUrl } from "../support/smoke/previewUrl";

/** The preview's striker and the striker on its bench. */
const HAALAND = "Haaland";
const WATKINS = "Watkins";
/** Up front, where Haaland starts. */
const UP_FRONT = { area: "attack", lane: "centre" } as const;
test.describe("the lineup, on the dev server's preview", { tag: "@dev" }, () => {
  test.use({ viewport: DESK });

  test("swaps a starter with a bench player, saves, and the pitch shows it", async ({ page }) => {
    await page.goto(previewUrl(MY_TEAM_PATH, "manager"));
    const pitch = page.getByRole("group", { name: pitchLabel });
    // His block's name opens with the words it shows, his among them, and ends with his place.
    const onPitch = (name: string) => pitch.getByRole("button", { name: new RegExp(`\\b${name}\\b.*, ${onPitchWords(["ST"], UP_FRONT.area, UP_FRONT.lane)}$`) });
    await expect(onPitch(HAALAND)).toBeVisible();

    await page.getByRole("table", { name: selectionTableLabel }).getByRole("button", { name: HAALAND, exact: true }).click();
    await page.getByRole("button", { name: swapLabel(HAALAND, WATKINS) }).first().click();

    await expect(onPitch(WATKINS)).toBeVisible();
    await expect(onPitch(HAALAND)).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: savedWords(FIXED_NOW) })).toBeVisible();
  });

  // Latibeaudiere carries every tag a name can at once in the preview's long names.
  for (const [tab, path, table] of [["Tactics", MY_TEAM_PATH, selectionTableLabel], ["Squad", MY_TEAM_SQUAD_PATH, squadTableLabel("")]] as const) {
    test(`S06.27: on ${tab}, a man with several tags never widens the table past its panel`, async ({ page }) => {
      await page.goto(previewUrl(path, "manager", { longNames: true }));
      const shown = page.getByRole("table", { name: table });
      await expect(shown.getByTitle(flaggedMarkLabel("CB", 4))).toBeVisible();
      const { tableRight, panelRight } = await shown.evaluate((element) => ({
        tableRight: element.getBoundingClientRect().right,
        panelRight: element.closest("section")!.getBoundingClientRect().right,
      }));
      expect(tableRight).toBeLessThanOrEqual(panelRight);
    });
  }
});
