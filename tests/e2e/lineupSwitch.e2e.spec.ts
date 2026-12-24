// The lineup switch (#1025; #2522): a drafted manager picks another formation on Tactics and saves the
// shape as a preset, and both are still there once the page reloads. Every move saves itself
// (src/myTeam/tactics/useLineupEdits.ts), so the save waited for is the line it leaves.

import { expect, test, type Page } from "@playwright/test";
import { STARTER_COUNT } from "../../convex/lineup/lineup";
import { MY_TEAM_PATH } from "../../src/frame/menu";
import { timeOfDayWords } from "../../src/shared/when/words";
import { deletePlanLabel, groupsLabel, planNameLabel, saveWords, YOUR_PRESETS } from "../../src/myTeam/tactics/formationWindow/words";
import { allFormationsWords, pitchLabel, presetLabel, presetsWords, savePresetWords, savedWords } from "../../src/myTeam/tactics/words";
import { e2eSeed, signInByCaughtEmail, WAIT_MS } from "../support/e2eSignIn";

/** The line a save leaves, whatever time it landed. */
const SAVED_START = savedWords(0).split(timeOfDayWords(0))[0];

const starters = (page: Page) => page.getByRole("group", { name: pitchLabel }).getByRole("button");
const formationKeys = (page: Page) => page.getByRole("radiogroup", { name: presetLabel, exact: true });
/** The toolbar's Presets keys, never the formation window's Your presets. */
const presetKeys = (page: Page) => page.getByRole("radiogroup", { name: presetsWords, exact: true });

test("S05.36 S05.12: a switched formation and a saved preset are still saved after a reload", async ({ page, request, baseURL }, testInfo) => {
  test.slow(); // a sign-in, two saves, a reload and a delete, the first on a dev server still building the page
  // Another bot than tactics.e2e.spec.ts's, so neither test starts from the other's lineup.
  await signInByCaughtEmail(page, request, baseURL!, e2eSeed.drafted.managers[1]);
  await page.goto(MY_TEAM_PATH);
  await expect(starters(page)).toHaveCount(STARTER_COUNT, { timeout: WAIT_MS });

  // The first Formation key not pressed in: a shape the eleven don't stand in yet.
  const keys = formationKeys(page).getByRole("radio");
  await expect(keys.first()).toBeAttached();
  let picked: string | null = null;
  for (const key of await keys.all()) {
    if (!(await key.isChecked())) {
      picked = (await key.locator("..").textContent())!.trim();
      break;
    }
  }
  expect(picked).not.toBeNull();
  await formationKeys(page).getByText(picked!, { exact: true }).click();
  await expect(page.getByText(SAVED_START)).toBeVisible({ timeout: WAIT_MS });
  // The switch keeps the players: the bench fills the slots the starters leave (S05.36).
  await expect(starters(page)).toHaveCount(STARTER_COUNT);
  await expect(formationKeys(page).getByRole("radio", { name: picked!, exact: true })).toBeChecked();

  // A name of this attempt's own, so a retry never meets the one before's (S05.13 would ask to replace it).
  const plan = `Switch ${testInfo.repeatEachIndex}-${testInfo.retry}`;
  await page.getByRole("button", { name: savePresetWords }).first().click();
  await page.getByLabel(planNameLabel).fill(plan);
  await page.getByRole("button", { name: saveWords, exact: true }).click();
  await expect(presetKeys(page).getByRole("radio", { name: plan, exact: true })).toBeAttached({ timeout: WAIT_MS });

  await page.reload();
  await expect(starters(page)).toHaveCount(STARTER_COUNT, { timeout: WAIT_MS });
  await expect(formationKeys(page).getByRole("radio", { name: picked!, exact: true })).toBeChecked();
  await expect(presetKeys(page).getByRole("radio", { name: plan, exact: true })).toBeAttached();

  // Deleted again, so the next run still has room under the five a manager keeps (S05.13).
  await page.getByRole("button", { name: allFormationsWords }).click();
  await page.getByRole("navigation", { name: groupsLabel }).getByRole("button", { name: YOUR_PRESETS }).click();
  await page.getByRole("button", { name: deletePlanLabel(plan) }).click();
  await expect(page.getByRole("button", { name: deletePlanLabel(plan) })).toHaveCount(0, { timeout: WAIT_MS });
});
