// Regression case UI-084 (#2352, #2305): on the throwaway server, a manager sits on the table while
// the commissioner writes to the league (spec/16), and without a reload the manager's Mail tab
// counts one more unread letter (spec/12, S12.53). Named to run after J1 (signInJourney): each
// email may ask for ASKS_PER_HOUR links an hour, so the manager is the one J1 asks for only once
// (managers[0] is draftRoom's and signIn's), leaving room for a retry.

import { expect, test, type Page } from "@playwright/test";
import { MAIL_PATH, TABLE_PATH } from "../../src/frame/menu";
import { mainMenuLabel } from "../../src/frame/words";
import { MAIL_TITLE, sendToWords, sentWords, unreadTabLabel, WRITE_TITLE, writeLabels } from "../../src/mail/words";
import { e2eSeed, freshPage, signInByCaughtEmail } from "../support/e2eSignIn";

/** "A few seconds": how long the new letter may take to reach an open page. */
const LIVE_MS = 10_000;

/** Mail's tab in the menu, named "Mail" with nothing unread and "Mail, 3 unread" with some. */
const mailTab = (page: Page) => page.getByRole("navigation", { name: mainMenuLabel }).getByRole("link", { name: new RegExp(`^${MAIL_TITLE}(,|$)`) });

/** How Mail's tab ends once its unread count has loaded, carrying the count. */
const UNREAD_END = /(\d+) unread$/;

/** The unread count Mail's tab shows once it has loaded. The tab says plain "Mail" until then, and the
 *  seeded manager always has unread letters, so the count is read only after the label carries one. */
async function unreadOn(page: Page): Promise<number> {
  await expect(mailTab(page)).toHaveAttribute("aria-label", UNREAD_END, { timeout: LIVE_MS });
  const name = await mailTab(page).getAttribute("aria-label");
  return Number(name!.match(UNREAD_END)![1]);
}

test("UI-084, S12.53: a manager on the table sees Mail's unread count go up by one, without a reload, when the commissioner writes to the league", async ({ page, browser, request, baseURL }) => {
  test.slow(); // two people sign in, each through a caught email
  const [, , manager] = e2eSeed.managers;
  await signInByCaughtEmail(page, request, baseURL!, manager);
  await page.goto(TABLE_PATH);
  const before = await unreadOn(page);
  let reloaded = false;
  page.on("load", () => (reloaded = true));

  const commissioner = await freshPage(browser, baseURL!);
  await signInByCaughtEmail(commissioner, request, baseURL!, e2eSeed.commissioner);
  await commissioner.goto(MAIL_PATH);
  await commissioner.getByRole("button", { name: WRITE_TITLE }).click();
  await commissioner.getByRole("textbox", { name: writeLabels.subject }).fill("Draft night");
  await commissioner.getByRole("textbox", { name: writeLabels.body }).fill("Thursday at eight. Don't be late.");
  await commissioner.getByRole("button", { name: sendToWords(e2eSeed.leagueName) }).click();
  await expect(commissioner.getByText(sentWords(e2eSeed.leagueName))).toBeVisible();

  await expect(mailTab(page)).toHaveAttribute("aria-label", unreadTabLabel(MAIL_TITLE, before + 1), { timeout: LIVE_MS });
  expect(page.url()).toMatch(new RegExp(`${TABLE_PATH}$`));
  expect(reloaded).toBe(false);
});
