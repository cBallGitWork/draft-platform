// Regression journey J4, lineup week (#2291): Bob switches formation, saves a preset and changes a
// starter's role on Tactics, and all three are still there once the page reloads (#1025). His
// league's deadline then passes and locks the gameweek: Tactics moves on to the next, his lineup
// carried over and the gameweek locked showing as points. A release while his tab is open shows
// the Reload bar (#2203). The league is drafted for this test alone (scripts/e2e.mjs
// `draftedLeague`), as its deadline passing would lock the run's league for the tests after it.

import { expect, test, type Page } from "@playwright/test";
import { STARTER_COUNT } from "../../convex/lineup/lineup";
import { convex, draftedLeague } from "../../scripts/e2e.mjs";
import { MINUTE_MS } from "../../convex/shared/time";
import { MY_TEAM_PATH } from "../../src/frame/menu";
import { deadlineHead } from "../../src/myTeam/header/words";
import { playAsWords } from "../../src/myTeam/tactics/roleCard/words";
import { planNameLabel, saveWords } from "../../src/myTeam/tactics/formationWindow/words";
import { gameweekPointsColumn, pitchLabel, presetLabel, presetsWords, savePresetWords, savedWords, selectionTableLabel, whoseRoleWords } from "../../src/myTeam/tactics/words";
import { newVersionWords, reloadWords } from "../../src/shared/words";
import { timeOfDayWords } from "../../src/shared/when/words";
import { fakeRelease } from "../support/e2eRelease";
import { signInByCaughtEmail, WAIT_MS } from "../support/e2eSignIn";

/** The line a save leaves, whatever time it landed. */
const SAVED_START = savedWords(0).split(timeOfDayWords(0))[0];
/** A starter's Role ▾, its name ending in whose role it is (`roleLabel`). */
const ROLE_BUTTON = new RegExp(`, .+${whoseRoleWords("")}$`);

const squadTable = (page: Page) => page.getByRole("table", { name: selectionTableLabel });
const starters = (page: Page) => page.getByRole("group", { name: pitchLabel }).getByRole("button");
const formationKeys = (page: Page) => page.getByRole("radiogroup", { name: presetLabel, exact: true });
const presetKeys = (page: Page) => page.getByRole("radiogroup", { name: presetsWords, exact: true });
const formationOn = (page: Page, formation: string) => formationKeys(page).getByRole("radio", { name: formation, exact: true });
/** The gameweek My team's header gives a deadline for. */
async function gameweekShown(page: Page): Promise<number> {
  const head = page.getByText(/^GW\d+ deadline$/);
  await expect(head).toBeVisible({ timeout: WAIT_MS });
  const gameweek = Number((await head.textContent())!.match(/\d+/)![0]);
  expect(await head.textContent()).toBe(deadlineHead(gameweek));
  return gameweek;
}

async function onTactics(page: Page) {
  await page.goto(MY_TEAM_PATH);
  await expect(squadTable(page)).toBeVisible({ timeout: WAIT_MS });
  await expect(starters(page)).toHaveCount(STARTER_COUNT, { timeout: WAIT_MS });
}

test("S05.36 S05.12 S05.45 S05.25 S12.13: Bob's formation, preset and role hold on a reload, lock at the deadline, and a release shows the Reload bar", async ({ page, request, baseURL }) => {
  test.setTimeout(5 * MINUTE_MS); // a league drafted, a sign-in, three saves, three reloads and a deadline's minute
  const league = await draftedLeague();
  const bob = league.managers[1];
  const release = await fakeRelease(page);
  await signInByCaughtEmail(page, request, baseURL!, bob);
  await onTactics(page);
  const gameweek = await gameweekShown(page);

  // The first Formation key not pressed in.
  const keys = formationKeys(page).getByRole("radio");
  await expect(keys.first()).toBeAttached();
  let formation: string | null = null;
  for (const key of await keys.all()) {
    if (!(await key.isChecked())) {
      formation = (await key.locator("..").textContent())!.trim();
      break;
    }
  }
  expect(formation).not.toBeNull();
  await formationKeys(page).getByText(formation!, { exact: true }).click();
  await expect(page.getByText(SAVED_START)).toBeVisible({ timeout: WAIT_MS });
  await expect(formationOn(page, formation!)).toBeChecked();

  const plan = "Lineup week"; // each attempt's league is its own, so a retry never meets it
  await page.getByRole("button", { name: savePresetWords }).first().click();
  await page.getByLabel(planNameLabel).fill(plan);
  await page.getByRole("button", { name: saveWords, exact: true }).click();
  await expect(presetKeys(page).getByRole("radio", { name: plan, exact: true })).toBeAttached({ timeout: WAIT_MS });

  // The first starter's role, changed on his role card to the first it offers that he isn't playing.
  const roleButton = squadTable(page).getByRole("button", { name: ROLE_BUTTON }).first();
  const whose = (await roleButton.getAttribute("aria-label"))!.replace(/^[^,]+, /, "");
  await roleButton.click();
  const card = page.getByRole("region", { name: /'s role$/ });
  const role = (await card.locator('button[aria-pressed="false"]').first().textContent())!.trim();
  await card.getByRole("button", { name: role, exact: true }).click();
  await card.getByRole("button", { name: playAsWords(role) }).click();
  const hisRole = page.getByRole("button", { name: `${role}, ${whose}`, exact: true });
  await expect(hisRole).toBeVisible({ timeout: WAIT_MS });
  // A move clears the saved line, and its save brings it back.
  await expect(page.getByText(SAVED_START)).toBeVisible({ timeout: WAIT_MS });

  await page.reload();
  await onTactics(page);
  await expect(hisRole).toBeVisible();
  await expect(formationOn(page, formation!)).toBeChecked();
  await expect(presetKeys(page).getByRole("radio", { name: plan, exact: true })).toBeAttached();

  // The deadline passes: the gameweek locks with his lineup, and Tactics moves on to the next with it.
  const begun = Number(await convex(["run", "e2e/runJobNow:passNextDeadline", JSON.stringify({ leagueId: league.leagueId })]));
  expect(begun).toBe(gameweek);
  // The open tab moves on by itself, within the minute its reads go by.
  await expect(page.getByText(deadlineHead(gameweek + 1), { exact: true })).toBeVisible({ timeout: MINUTE_MS + WAIT_MS });
  await page.reload();
  await onTactics(page);
  expect(await gameweekShown(page)).toBe(gameweek + 1);
  await expect(squadTable(page).getByText(gameweekPointsColumn(gameweek).short, { exact: true })).toBeVisible();
  await expect(formationOn(page, formation!)).toBeChecked();
  await expect(hisRole).toBeVisible();

  // A release goes out while his tab is open.
  release.release();
  const bar = page.getByRole("alert").filter({ hasText: newVersionWords });
  await expect(bar).toBeVisible({ timeout: WAIT_MS });
  await bar.getByRole("button", { name: reloadWords }).click();
  await expect(bar).toHaveCount(0);
  await expect(starters(page)).toHaveCount(STARTER_COUNT, { timeout: WAIT_MS });
});
