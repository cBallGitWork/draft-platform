// A classic league's Tactics tab in a real browser on the dev server's preview (#2626; spec/22, The
// lineup): Mbeumo, on the bench, can't come on for Haaland, the only forward (S22.9); for Rogers he
// can, and the move saves itself. Fails on any console or page error (errorsTest.ts).

import { expect } from "@playwright/test";
import { FIXED_NOW } from "../../scripts/fixedClock.mjs";
import { DESK } from "../../scripts/viewports.mjs";
import { FIRST_RULES, lineLimitsOf } from "../../convex/rules/firstRules";
import { MY_TEAM_PATH } from "../../src/frame/menu";
import { classicOnPitchLabel, classicRefusalWords } from "../../src/myTeam/tactics/classic/words";
import { pitchLabel, savedWords, selectionTableLabel, swapLabel } from "../../src/myTeam/tactics/words";
import { test } from "../support/smoke/errorsTest";
import { previewUrl } from "../support/smoke/previewUrl";

const MBEUMO = "Mbeumo";
const HAALAND = "Haaland";
const ROGERS = "Rogers";

test.describe("a classic lineup, on the dev server's preview", { tag: "@dev" }, () => {
  test.use({ viewport: DESK });

  test("refuses a swap past a position's limit, then saves one inside them", async ({ page }) => {
    await page.goto(previewUrl(MY_TEAM_PATH, "manager", { classic: true }));
    const pitch = page.getByRole("group", { name: pitchLabel });
    const mbeumo = page.getByRole("table", { name: selectionTableLabel }).getByRole("button", { name: MBEUMO, exact: true });
    await mbeumo.dragTo(pitch.getByRole("button", { name: new RegExp(HAALAND) }));
    const refusal = classicRefusalWords({ kind: "tooFew", line: "FWD", limit: lineLimitsOf(FIRST_RULES).FWD.minimum }, MBEUMO, HAALAND);
    await expect(page.getByText(refusal)).toBeVisible();

    await mbeumo.click();
    await pitch.getByRole("button", { name: swapLabel(MBEUMO, ROGERS) }).click();
    await expect(pitch.getByRole("button", { name: classicOnPitchLabel(MBEUMO, "AM") })).toBeVisible();
    await expect(pitch.getByRole("button", { name: new RegExp(ROGERS) })).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: savedWords(FIXED_NOW) })).toBeVisible();
  });
});
