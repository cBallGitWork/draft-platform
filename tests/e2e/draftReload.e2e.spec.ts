// Regression case UI-107 (#2359, #2306): on the throwaway server, a manager on the clock reloads the
// draft room with 40 seconds left. He is back on the same pick, the clock still counted from the
// server's, and his pick then made once: none lost, none made twice (spec/04, S04.21; spec/12).

import { expect, test } from "@playwright/test";
import { SECOND_MS } from "../../convex/shared/time";
import { DRAFT_PATH } from "../../src/frame/menu";
import { draftButton, expectHisPick, expectOnTheClock, secondsLeft, selectFirstPlayer, startedDraft } from "../support/e2eDraft";
import { signInByCaughtEmail } from "../support/e2eSignIn";

/** The time left on his clock when he reloads, as the case has it. */
const RELOAD_AT_SECONDS = 40;
/** How far the clock may read from the time left before the reload, less the time it took. */
const CLOCK_SLACK_SECONDS = 2;

test("UI-107, S04.21: a reload on the clock with 40s left keeps his pick on the clock and the server's time, and his pick is then made once", async ({ page, browser, request, baseURL }) => {
  test.setTimeout(4 * 60 * SECOND_MS); // two sign-ins, then 50 seconds of his clock
  const seed = await startedDraft(browser, request, baseURL!);
  await signInByCaughtEmail(page, request, baseURL!, seed.managers[0]);
  await page.goto(DRAFT_PATH);
  await expectHisPick(page, 1);
  await expect.poll(() => secondsLeft(page), { timeout: 2 * 60 * SECOND_MS, intervals: [SECOND_MS] }).toBeLessThanOrEqual(RELOAD_AT_SECONDS);

  const before = await secondsLeft(page);
  const reloadedAt = Date.now();
  await page.reload();
  await expectHisPick(page, 1);
  const after = await secondsLeft(page);
  const took = Math.ceil((Date.now() - reloadedAt) / SECOND_MS);
  expect(after).toBeLessThanOrEqual(before);
  expect(after).toBeGreaterThanOrEqual(before - took - CLOCK_SLACK_SECONDS);

  const name = await selectFirstPlayer(page);
  await draftButton(page, name).click();
  await expectOnTheClock(page, 2);
  await page.reload();
  await expectOnTheClock(page, 2);
});
