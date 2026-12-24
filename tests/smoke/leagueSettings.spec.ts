// League settings' League tab in a real browser, on the phone and on the desk, where a test in jsdom
// can't see how wide a box is drawn: the co-commissioner's email shows whole (spec/01 S01.10;
// docs/design/approved/settings/1440-league-unsaved.png).

import { expect } from "@playwright/test";
import { DESK, PHONE } from "../../scripts/viewports.mjs";
import { COMMISSIONER_SETTINGS_PATH } from "../../src/frame/menu";
import { byEmailWords, coCommissionerEmailLabel, coCommissionerLabel, leagueTitle } from "../../src/leagueSettings/words";
import { test } from "../support/smoke/errorsTest";
import { expectPageSound } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

const EMAIL = "sam.okafor@example.com";

test.describe("dev server, signed out of Convex", { tag: "@dev" }, () => {
  for (const viewport of [PHONE, DESK]) {
    test.describe(`the League tab, at ${viewport.width} wide`, () => {
      test.use({ viewport });

      test("S01.10: a co-commissioner's email shows whole in its box", async ({ page }) => {
        await page.goto(previewUrl(COMMISSIONER_SETTINGS_PATH, "commish"));
        const main = page.getByRole("main");
        await main.getByRole("button", { name: leagueTitle, exact: true }).click();
        await main.getByRole("combobox", { name: coCommissionerLabel }).selectOption({ label: byEmailWords });
        const box = main.getByRole("textbox", { name: coCommissionerEmailLabel });
        await box.fill(EMAIL);
        expect(await box.evaluate((input) => input.scrollWidth - input.clientWidth)).toBeLessThanOrEqual(0);
        await expectPageSound(page);
      });
    });
  }
});
