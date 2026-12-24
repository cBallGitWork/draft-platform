// Regression case UI-109 (#2359, #2306): the live site's own address for a screen, opened directly
// and refreshed, loads the site, never the host's 404 (spec/20 The domain). Signed out, and only
// looking: nothing here signs in to the live site or changes anything on it (Craig, 24 Dec 2026,
// on #2359). tests/scripts/release.test.mjs checks the rewrite in vercel.json that serves it.

import { expect, test } from "@playwright/test";
import { MY_TEAM_SQUAD_PATH } from "../../src/frame/menu";
import { signInWords } from "../../src/signIn/words";

test("UI-109, S20.18 (spec/20 The domain): the after-release check opens /team/squad opened directly and refreshed loads the site, never the host's 404", async ({ page }) => {
  // Signed out, the site moves him on to sign in, so the refresh is the address asked for again.
  for (const open of ["opened", "refreshed"]) {
    const response = await page.goto(MY_TEAM_SQUAD_PATH);
    expect(response!.status(), `${MY_TEAM_SQUAD_PATH} ${open}`).toBe(200);
    // Signed out, the site's own page asks for an email: its sign-in, not the host's error.
    await expect(page.getByLabel(signInWords.emailLabel)).toBeVisible();
  }
});
