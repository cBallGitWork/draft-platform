// Bids on an e2e run (tests/e2e/): a manager bids on screen, as he does, and the admin settles the
// league's bids from test mode's Test tab (S20.26), as the throwaway server's timed jobs are off.

import { expect, type APIRequestContext, type Browser, type Page } from "@playwright/test";
import { ADMIN_TEST_PATH } from "../../src/admin/paths";
import { nextWaiverRunDoneWords, nextWaiverRunWords } from "../../src/admin/testTab/words";
import { SCOUTING_PATH } from "../../src/frame/menu";
import { claimWords, whoGoesLabel, withdrawWords } from "../../src/playerCard/words";
import { availabilityLabel, availabilityWords } from "../../src/scouting/words";
import { whenWords } from "../../src/shared/when/words";
import { e2eSeed, freshPage, signInByCaughtEmail, WAIT_MS, type DraftedSeed } from "./e2eSignIn";

/** `words` as a regular expression that matches them as they are. */
export const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** What the Test tab says once the bids are settling, naming the run time it used: "Bids settling
 *  as at Wed 30 Dec, 6pm. Results in a moment.", never that the league has no settle times. */
const [SETTLING_HEAD, SETTLING_TAIL] = nextWaiverRunDoneWords(0).split(whenWords(0));
export const SETTLING = new RegExp(`^${escaped(SETTLING_HEAD)}.+${escaped(SETTLING_TAIL)}$`);

/** A page of its own, signed in as `email`. */
export async function signedInPage(browser: Browser, request: APIRequestContext, baseURL: string, email: string): Promise<Page> {
  const page = await freshPage(browser, baseURL);
  await signInByCaughtEmail(page, request, baseURL, email);
  return page;
}

/** On Scouting, a bid on the first released player, naming the first of his squad to drop; says
 *  the name the bid is on, as Scouting and Squad show it. */
export async function bidOnFirstReleased(page: Page): Promise<string> {
  await page.goto(SCOUTING_PATH);
  await page.getByRole("radiogroup", { name: availabilityLabel }).getByText(availabilityWords.onWaivers, { exact: true }).click();
  const row = page.getByRole("row").nth(1);
  const name = (await row.locator("th").getByRole("link").textContent({ timeout: WAIT_MS }))!.trim(); // his name alone, without the chips beside it
  await row.click();
  const drop = page.getByLabel(whoGoesLabel);
  await expect(drop).toBeVisible({ timeout: WAIT_MS });
  await drop.selectOption({ index: 1 });
  await page.getByRole("button", { name: claimWords, exact: true }).click();
  await expect(page.getByRole("button", { name: withdrawWords, exact: true })).toBeVisible({ timeout: WAIT_MS });
  return name;
}

/** The admin, signed in once for a file: each email may ask for ASKS_PER_HOUR links an hour. */
let admin: Page | undefined;

/** The league's bids settled as at its next run time, as the admin settles them from test mode's
 *  Test tab (S20.26): passes once the tab names the run time it used. */
export async function settleBids(browser: Browser, request: APIRequestContext, baseURL: string, { leagueName }: DraftedSeed): Promise<void> {
  admin ??= await signedInPage(browser, request, baseURL, e2eSeed.admin);
  await admin.goto(ADMIN_TEST_PATH);
  await admin.getByRole("button", { name: leagueName, exact: true }).click();
  await admin.getByRole("button", { name: nextWaiverRunWords, exact: true }).click();
  await expect(admin.getByText(SETTLING)).toBeVisible({ timeout: WAIT_MS });
}
