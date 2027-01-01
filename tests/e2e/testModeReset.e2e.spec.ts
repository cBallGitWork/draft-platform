// Test mode's league reset on a real server (spec/20, S20.26; #3240): a drafted league of the test's
// own, reset by the admin from the Test tab, opens its draft room fresh: the same teams and managers
// on the board, the same rounds, no picks, and a draft its commissioner can start again. The Convex
// cases hold what each table keeps (tests/convex/admin/testMode.test.ts); this holds it end to end,
// so staging's bots' season is never reset to check it by hand.

import { expect, test, type Page } from "@playwright/test";
import { MINUTE_MS } from "../../convex/shared/time";
import { DRAFT_WAIT_MS } from "../../scripts/e2e.mjs";
import { ADMIN_TEST_PATH } from "../../src/admin/paths";
import { leagueResetWords, resetLeagueAsked, resetLeagueWords } from "../../src/admin/testTab/words";
import { BOARD_TITLE, clockHead, roundsShownWords, startNowWords, stateWords, theOrderRoundsWords } from "../../src/draft/words";
import { DRAFT_PATH } from "../../src/frame/menu";
import { expectTakenToReport } from "../support/e2eDraft";
import { e2eSeed, freshPage, newDrafted, signInByCaughtEmail, WAIT_MS } from "../support/e2eSignIn";

const boardOn = (page: Page) => page.getByRole("region", { name: BOARD_TITLE });
/** The board's column heads: each team, then its manager. */
const teamHeads = (page: Page) => boardOn(page).getByRole("columnheader").allInnerTexts();
/** The board's cells, and those showing only their slot ("1.01"): a pick to come. */
const cells = (page: Page) => boardOn(page).getByRole("cell");
const slotsToCome = (page: Page) => cells(page).filter({ hasText: /^\d+\.\d\d$/ });
/** The draft's state beside the page's title. */
const stateShown = (page: Page, state: string) => page.getByText(state, { exact: true });

/** The number of rounds the board's aside gives, "Rounds 1 to 3 of 15" or "The order, rounds 1 to 3 of 15". */
async function roundsOf(page: Page): Promise<number> {
  const of = new RegExp(`^(${roundsShownWords(0, 0, 0).split(" ")[0]}|${theOrderRoundsWords(0, 0, 0).split(",")[0]}).* of (\\d+)$`);
  const aside = boardOn(page).getByText(of);
  await expect(aside).toBeVisible({ timeout: WAIT_MS });
  return Number((await aside.innerText()).match(of)![2]);
}

test("S20.26: test mode's reset opens a drafted league's draft room fresh, the same teams and rounds, no picks, and its draft starts again", async ({ page, browser, request, baseURL }) => {
  test.setTimeout(6 * MINUTE_MS); // a league drafted twice, each draft run to its end, and two sign-ins
  const league = await newDrafted();

  // Before: the draft is over, every slot on the board picked.
  await signInByCaughtEmail(page, request, baseURL!, league.commissioner);
  await page.goto(DRAFT_PATH);
  await expect(stateShown(page, stateWords.over)).toBeVisible({ timeout: WAIT_MS });
  await expect(cells(page).first()).toBeVisible();
  await expect(slotsToCome(page)).toHaveCount(0);
  const teams = await teamHeads(page);
  expect(teams).toHaveLength(league.managers.length + 1); // the round's column, then a team each
  const rounds = await roundsOf(page);

  // The admin resets it from the Test tab.
  const admin = await freshPage(browser, baseURL!);
  await signInByCaughtEmail(admin, request, baseURL!, e2eSeed.admin);
  await admin.goto(ADMIN_TEST_PATH);
  await admin.getByRole("button", { name: league.leagueName, exact: true }).click({ timeout: WAIT_MS });
  await admin.getByRole("button", { name: resetLeagueWords, exact: true }).click();
  await admin.getByRole("button", { name: resetLeagueAsked(league.leagueName).yes, exact: true }).click();
  await expect(admin.getByText(leagueResetWords(league.leagueName), { exact: true })).toBeVisible({ timeout: WAIT_MS });
  await admin.context().close();

  // After: not started, the same teams and rounds, no picks, and the commissioner can start it.
  await page.reload();
  await expect(stateShown(page, stateWords.waiting)).toBeVisible({ timeout: WAIT_MS });
  expect(await teamHeads(page)).toEqual(teams);
  expect(await roundsOf(page)).toBe(rounds);
  await expect(page.locator("dt").filter({ hasText: new RegExp(`^${clockHead}$`) })).toBeVisible();
  await expect(cells(page).first()).toBeVisible();
  expect(await slotsToCome(page).count()).toBe(await cells(page).count());

  // Started again, its bots back on auto-pick pick it to its end, which takes the room to its report
  // (S04.84); the room opened again holds every slot picked once more.
  await page.getByRole("button", { name: startNowWords }).click();
  await expectTakenToReport(page, DRAFT_WAIT_MS);
  await page.goto(DRAFT_PATH);
  await expect(stateShown(page, stateWords.over)).toBeVisible({ timeout: WAIT_MS });
  await expect(slotsToCome(page)).toHaveCount(0);
});
