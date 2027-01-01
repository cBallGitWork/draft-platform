// A drafted manager's Tactics (spec/20, S20.17; #3879): the run's league of bots is drafted before the
// tests start (convex/e2e/draftedLeague.ts), so a bot signed in has a full squad and eleven on the
// pitch, the lineup the switch tests (#2522) and lineup week (#2291) start from. Regression cases
// TC-056 and TC-061 (#2344) in a real browser, each below it in tacticsSaving.test.tsx and
// otherTeam.test.tsx. Each bot signs in once here, inside ASKS_PER_HOUR with a retry.

import { expect, test, type Page } from "@playwright/test";
import { STARTER_COUNT } from "../../convex/lineup/lineup";
import { MY_TEAM_PATH } from "../../src/frame/menu";
import { figureLoadingWords } from "../../src/shared/words";
import { ownedByWords } from "../../src/playerCard/words";
import { pitchLabel, playerCardLabel, savedWords, selectionTableLabel } from "../../src/myTeam/tactics/words";
import { e2eSeed, freshPage, signInByCaughtEmail, WAIT_MS } from "../support/e2eSignIn";

/** How long Bob stays cut off with his swap unsaved. */
const CUT_OFF_MS = 3_000;
/** The saved line's words before its time: "Line-up saved". */
const SAVED_LINE = new RegExp(`^${savedWords(0).replace(/ \S+$/, "")} `);

const pitchOn = (page: Page) => page.getByRole("group", { name: pitchLabel });
const selectionOn = (page: Page) => page.getByRole("table", { name: selectionTableLabel });
/** Who stands where: each block on the pitch by its name, which says who and in which cell. */
const lineupOn = async (page: Page) => (await pitchOn(page).getByRole("button").evaluateAll((blocks) => blocks.map((block) => block.getAttribute("aria-label")))).sort();

/** Its eleven on the pitch, each with his next match, which his block's name says too: the squad's figures have landed. */
async function elevenShown(page: Page) {
  await expect(pitchOn(page).getByRole("button")).toHaveCount(STARTER_COUNT, { timeout: WAIT_MS });
  await expect(selectionOn(page).getByText(figureLoadingWords)).toHaveCount(0, { timeout: WAIT_MS });
}

/** `email` signed in on Tactics, its eleven on the pitch. */
async function onTactics(page: Page, siteUrl: string, email: string) {
  await signInByCaughtEmail(page, page.context().request, siteUrl, email);
  await page.goto(MY_TEAM_PATH);
  await elevenShown(page);
}

test("S20.17: a manager of the drafted seeded league sees eleven starters on Tactics", async ({ page, baseURL }) => {
  await onTactics(page, baseURL!, e2eSeed.drafted.managers[0]);
});

test("TC-056, S05.64: Bob swaps as his network drops; the pitch never says saved until he is back and the save lands, and it holds on a reload", async ({ page, baseURL }) => {
  await onTactics(page, baseURL!, e2eSeed.drafted.managers[1]);
  // Each block's name says his next match too, which loads after the eleven.
  await expect(pitchOn(page).getByRole("button", { name: /\([HA]\)/ }).first()).toBeVisible({ timeout: WAIT_MS });
  const before = await lineupOn(page);

  await page.context().setOffline(true);
  // The last man on the bench, swapped with the first starter lit for him.
  await selectionOn(page).locator("th button").last().click();
  await pitchOn(page).getByRole("button", { name: /(^|, )Swap / }).first().click();
  const swapped = await lineupOn(page);
  expect(swapped).not.toEqual(before);
  await page.waitForTimeout(CUT_OFF_MS);
  await expect(page.getByText(SAVED_LINE)).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.context().setOffline(false);

  await expect(page.getByText(SAVED_LINE)).toBeVisible({ timeout: WAIT_MS });
  await page.reload();
  await elevenShown(page);
  expect(await lineupOn(page)).toEqual(swapped);
});

test("TC-061, S12.35: Ann opens Bob's team and finds no tactics, and no move, preset or plan control", async ({ page, browser, baseURL }) => {
  test.slow(); // two people sign in, each through a caught email
  const [, , ann, bob] = e2eSeed.drafted.managers;
  // Bob's team, as its link from one of his players' cards names it.
  await onTactics(page, baseURL!, bob);
  const name = selectionOn(page).locator("th button").first();
  const playerName = (await name.textContent())!;
  await name.click();
  await page.getByRole("link", { name: playerCardLabel(playerName) }).click();
  const owner = page.getByText(ownedByWords, { exact: true }).locator("xpath=..").getByRole("link");
  const bobsTeam = (await owner.getAttribute("href", { timeout: WAIT_MS }))!;

  const annsPage = await freshPage(browser, baseURL!);
  await signInByCaughtEmail(annsPage, annsPage.context().request, baseURL!, ann);
  await annsPage.goto(bobsTeam);
  const main = annsPage.getByRole("main");
  await expect(main.getByRole("table")).toBeVisible({ timeout: WAIT_MS });
  await expect(main.getByRole("group", { name: pitchLabel })).toHaveCount(0);
  await expect(main.getByRole("table", { name: selectionTableLabel })).toHaveCount(0);
  await expect(main.getByRole("button")).toHaveCount(0);
  await expect(main.getByRole("link", { name: /tactics/i })).toHaveCount(0);
});
