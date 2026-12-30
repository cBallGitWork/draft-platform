// The draft room on a phone, 390 wide (#4072): the players list runs hundreds of rows, so a tap on
// one deep in it must bring up his panel, its Draft button and then its Undo, on screen where the
// manager is, never under the whole list (S12.14: the whole of WCAG 2.1 AA, its reflow among it).

import { expect, test, type Page } from "@playwright/test";
import { MINUTE_MS } from "../../convex/shared/time";
import { PHONE } from "../../scripts/viewports.mjs";
import { closePanelLabel, draftPlayerWords, selectLabel, undoMyPickWords } from "../../src/draft/words";
import { boardOn, expectHisPick, inDraftRoom, startedDraft } from "../support/e2eDraft";
import { WAIT_MS } from "../support/e2eSignIn";

/** How far down the list the tapped row sits: well past the first screen. */
const ROWS_DOWN = 30;

/** A phone on its side: shorter than the panel, so the panel scrolls inside itself. */
const PHONE_ON_ITS_SIDE = { width: PHONE.height, height: PHONE.width };

/** Taps the row `ROWS_DOWN` into the list, and gives the player's name. */
async function tapDeepRow(page: Page): Promise<string> {
  const row = page.getByRole("button", { name: new RegExp(`^${selectLabel("")}`) }).nth(ROWS_DOWN);
  await row.scrollIntoViewIfNeeded({ timeout: WAIT_MS });
  const name = (await row.getAttribute("aria-label"))!.slice(selectLabel("").length);
  await row.click();
  return name;
}

test.afterEach(async ({ browser }) => {
  for (const context of browser.contexts()) await context.close();
});

test("S12.14: on a phone, a player tapped deep in the list is drafted and undone without scrolling to his panel", async ({ browser, request, baseURL }) => {
  test.setTimeout(3 * MINUTE_MS); // two sign-ins
  const seed = await startedDraft(browser, request, baseURL!);
  const { page } = await inDraftRoom(browser, baseURL!, seed.managers[0], PHONE);
  await expectHisPick(page, 1);

  const name = await tapDeepRow(page);

  // Checked before the press, which would scroll to it itself.
  const draft = page.getByRole("button", { name: draftPlayerWords(name) });
  await expect(draft).toBeInViewport({ timeout: WAIT_MS });
  await draft.click();
  await expect(boardOn(page).getByText(name)).toHaveCount(1, { timeout: WAIT_MS });

  const undo = page.getByRole("button", { name: undoMyPickWords(name) });
  await expect(undo).toBeInViewport({ timeout: WAIT_MS });
});

test("S12.14: on a phone on its side, the panel's top stays on screen and its Draft button is reached within it", async ({ browser, request, baseURL }) => {
  test.setTimeout(3 * MINUTE_MS); // two sign-ins
  const seed = await startedDraft(browser, request, baseURL!);
  const { page } = await inDraftRoom(browser, baseURL!, seed.managers[0], PHONE_ON_ITS_SIDE);
  await expectHisPick(page, 1);

  const name = await tapDeepRow(page);
  const close = page.getByRole("button", { name: closePanelLabel, exact: true });
  await expect(close).toBeInViewport({ timeout: WAIT_MS });

  const draft = page.getByRole("button", { name: draftPlayerWords(name) });
  await draft.scrollIntoViewIfNeeded({ timeout: WAIT_MS });
  await expect(draft).toBeInViewport();
});
