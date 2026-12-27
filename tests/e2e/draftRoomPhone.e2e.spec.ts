// The draft room on a phone, 390 wide (#4072): the players list runs hundreds of rows, so a tap on
// one deep in it must bring up his panel, its Draft button and then its Undo, on screen where the
// manager is, never under the whole list (S12.14: the whole of WCAG 2.1 AA, its reflow among it).

import { expect, test } from "@playwright/test";
import { MINUTE_MS } from "../../convex/shared/time";
import { PHONE } from "../../scripts/viewports.mjs";
import { draftPlayerWords, selectLabel, undoMyPickWords } from "../../src/draft/words";
import { boardOn, expectHisPick, inDraftRoom, startedDraft } from "../support/e2eDraft";
import { WAIT_MS } from "../support/e2eSignIn";

/** How far down the list the tapped row sits: well past the first screen. */
const ROWS_DOWN = 30;

test.afterEach(async ({ browser }) => {
  for (const context of browser.contexts()) await context.close();
});

test("S12.14: on a phone, a player tapped deep in the list is drafted and undone without scrolling to his panel", async ({ browser, request, baseURL }) => {
  test.setTimeout(3 * MINUTE_MS); // two sign-ins
  const seed = await startedDraft(browser, request, baseURL!);
  const { page } = await inDraftRoom(browser, baseURL!, seed.managers[0], PHONE);
  await expectHisPick(page, 1);

  const row = page.getByRole("button", { name: new RegExp(`^${selectLabel("")}`) }).nth(ROWS_DOWN);
  await row.scrollIntoViewIfNeeded({ timeout: WAIT_MS });
  const name = (await row.getAttribute("aria-label"))!.slice(selectLabel("").length);
  await row.click();

  // Checked before the press, which would scroll to it itself.
  const draft = page.getByRole("button", { name: draftPlayerWords(name) });
  await expect(draft).toBeInViewport({ timeout: WAIT_MS });
  await draft.click();
  await expect(boardOn(page).getByText(name)).toHaveCount(1, { timeout: WAIT_MS });

  const undo = page.getByRole("button", { name: undoMyPickWords });
  await expect(undo).toBeInViewport({ timeout: WAIT_MS });
});
