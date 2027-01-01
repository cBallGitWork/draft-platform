// The checks every page the smoke run opens must pass (tests/smoke/builtScreens.spec.ts), which the
// random clicker (tests/clicker/) runs after each of its steps too: no error page and no sideways
// scroll. The console and outside-request checks are errorsTest.ts's.

import { expect, type Locator, type Page } from "@playwright/test";
import { tapsUnderTapSize } from "../../../scripts/tap-targets.mjs";
import { ERROR_PAGE_TITLE } from "../../../src/frame/words";

/** Fails if the page shows the app's error page or is wider than its window. */
export async function expectPageSound(page: Page) {
  await expect(page.getByRole("heading", { name: ERROR_PAGE_TITLE })).toHaveCount(0);
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, "the page's width, against the window's").toBeLessThanOrEqual(innerWidth);
}

/** Fails if any tap on the page is under the tap size (scripts/tap-targets.mjs): the phone's check. */
export async function expectTapsBigEnough(page: Page) {
  const { tapSize, small } = await page.evaluate(tapsUnderTapSize);
  expect(small, `taps under ${tapSize}px`).toEqual([]);
}

/** The page fits the phone and every tap on it is big enough for a thumb. */
export async function expectFitsThePhone(page: Page) {
  await expectPageSound(page);
  await expectTapsBigEnough(page);
}

/** The opened panel's title is on the phone's screen straight after the tap (#4519). */
export const expectTitleShown = (panel: Locator) => expect(panel.getByRole("heading").first()).toBeInViewport();

/** Presses the button, then fails if anywhere it was now has something else to press, as a second
 *  press in the same place would press that. */
export async function expectNothingUnderASecondPress(page: Page, button: Locator, shown: Locator) {
  await button.scrollIntoViewIfNeeded();
  const was = (await button.boundingBox())!;
  await button.click();
  await expect(shown).toBeVisible();
  const under = await page.evaluate(({ x, y, width, height }) => {
    const ends = (from: number, size: number) => [from + 1, from + size / 2, from + size - 1];
    return ends(x, width).flatMap((left) => ends(y, height).flatMap((top) => document.elementFromPoint(left, top)?.closest("button, a, select")?.textContent ?? []));
  }, was);
  expect(under, "what a second press would press").toEqual([]);
}
