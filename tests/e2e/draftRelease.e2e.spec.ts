// Regression case UI-139 (#2359, #2306): on the throwaway server, a release goes out while the
// manager is on the clock in the draft room. The new-version bar shows, Draft sends nothing, and
// once he presses Reload he makes his pick before his clock runs out (spec/12, S12.13; spec/04).
// The release is faked on the page's websocket (tests/support/e2eRelease.ts).

import { expect, test } from "@playwright/test";
import { SECOND_MS } from "../../convex/shared/time";
import { DRAFT_PATH } from "../../src/frame/menu";
import { newVersionWords, reloadWords } from "../../src/shared/words";
import { draftButton, expectHisPick, expectOnTheClock, secondsLeft, selectFirstPlayer, startedDraft } from "../support/e2eDraft";
import { fakeRelease } from "../support/e2eRelease";
import { signInByCaughtEmail } from "../support/e2eSignIn";

/** His pick, as Convex names it on the wire. */
const MAKE_PICK = "draft/draftPicks:makePick";

test("UI-139, S12.13: a release mid-draft on his pick shows the bar, Draft sends nothing, and after Reload he picks before his clock runs out", async ({ page, browser, request, baseURL }) => {
  test.setTimeout(3 * 60 * SECOND_MS); // two sign-ins and a draft
  const seed = await startedDraft(browser, request, baseURL!);
  const fake = await fakeRelease(page);
  await signInByCaughtEmail(page, request, baseURL!, seed.managers[0]);
  await page.goto(DRAFT_PATH);
  await expectHisPick(page, 1);
  const name = await selectFirstPlayer(page);

  fake.release();
  const bar = page.getByRole("alert").filter({ hasText: newVersionWords });
  await expect(bar).toBeVisible();
  await draftButton(page, name).click();
  await expect(page.getByText(newVersionWords)).toHaveCount(2); // the bar's, and the pick's answer
  expect(fake.mutations()).not.toContain(MAKE_PICK);
  await expectHisPick(page, 1);

  await bar.getByRole("button", { name: reloadWords }).click();
  await expectHisPick(page, 1);
  await expect(bar).toHaveCount(0);
  expect(await secondsLeft(page)).toBeGreaterThan(0);
  await draftButton(page, await selectFirstPlayer(page)).click();
  await expectOnTheClock(page, 2);
  expect(fake.mutations().filter((call) => call === MAKE_PICK)).toHaveLength(1);
});
