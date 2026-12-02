// The after-release check's judgement of the site's reply (tests/live/releaseCheck.ts), on a page
// whose reply is the hour's sign-in link limit: run by hand against the live site at its limit,
// the check would spend that hour's links, so this is its stand-in (UI-196; #2308). Its judgement
// of the main screens too (S20.22), on the dev server's preview manager and an error page.

import { expect, test } from "@playwright/test";
import { ERROR_PAGE_TITLE } from "../../src/frame/words";
import { replyWords } from "../../src/signIn/words";
import { expectLinkSent, expectScreenShown, inALeague, MAIN_SCREENS, NO_LINK_SENT, screenFailedWords } from "../live/releaseCheck";
import { previewUrl } from "../support/smoke/previewUrl";

test.describe("the after-release check", { tag: "@dev" }, () => {
  test("UI-196, S20.18: with the hour's sign-in link limit reached, the check goes red, naming the limit", async ({ page }) => {
    await page.setContent(`<p role="status">${replyWords.tryLater}</p>`);
    const failure = await expectLinkSent(page.getByRole("status")).then(
      () => null,
      (error: Error) => error,
    );
    expect(failure?.message, "the check passed on the limit's reply").toContain(NO_LINK_SENT);
  });

  test("S20.18: with a link on its way, the check passes on", async ({ page }) => {
    await page.setContent(`<p role="status">${replyWords.checkYourEmail}</p>`);
    await expectLinkSent(page.getByRole("status"));
  });

  test("S20.22: a manager's table and matchup open, and the check passes them", async ({ page }) => {
    await page.goto(previewUrl("/", "manager"));
    expect(await inALeague(page), "the check took the manager for someone in no league").toBe(true);
    for (const screen of MAIN_SCREENS) {
      await page.goto(previewUrl(screen.path, "manager"));
      await expectScreenShown(page, screen);
    }
  });

  test("S20.22: a main screen showing the error page in its place turns the check red, naming it", async ({ page }) => {
    const [screen] = MAIN_SCREENS;
    await page.setContent(`<h1>${ERROR_PAGE_TITLE}</h1>`);
    const failure = await expectScreenShown(page, screen).then(
      () => null,
      (error: Error) => error,
    );
    expect(failure?.message, "the check passed the error page").toContain(screenFailedWords(screen.path));
  });
});
