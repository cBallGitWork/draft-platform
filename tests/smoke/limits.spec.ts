// Every built screen (tests/support/smoke/builtScreens.ts) on the preview at the league limits
// (#2136: 20 teams, 30-character names, 25-man squads, from leagueLimits.ts), on the desk: it
// loads, with no error page, no sideways scroll and no console error (errorsTest.ts). Titles
// named after the league or a team are the limits' own, so any page title will do.

import { expect } from "@playwright/test";
import { HOME_PATH, TABLE_PATH } from "../../src/frame/menu";
import { signOutWords } from "../../src/frame/words";
import { limitsLeagueName, limitsTeamNames } from "../../src/shared/preview";
import { TABLE_TITLE } from "../../src/table/words";
import { DESK } from "../../scripts/viewports.mjs";
import { BUILT_SCREENS } from "../support/smoke/builtScreens";
import { test } from "../support/smoke/errorsTest";
import { expectPageSound } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

test.describe("dev server, signed out of Convex", { tag: "@dev" }, () => {
  test.describe(`each built screen at the league limits, at ${DESK.width} wide`, () => {
    test.use({ viewport: DESK });

    for (const [session, path] of BUILT_SCREENS) {
      test(`?preview=${session} at ${path} loads at the limits and doesn't scroll sideways`, async ({ page }) => {
        await page.goto(previewUrl(path, session, { atLimits: true }));
        await expect(page.getByRole("main").getByRole("heading", { level: 1 }).first()).toBeVisible();
        await expectPageSound(page);
      });
    }

    // The bar at its fullest (#3265): the longest league name, "99+" unread, the draft on and, for
    // whoever runs the league, the Commissioner tab. A second row pushes every page down by a tap.
    for (const session of ["manager", "commissioner", "adminInLeague"] as const) {
      test(`?preview=${session}: the top bar stays on one row, Sign out at its right end`, async ({ page }) => {
        await page.goto(previewUrl(HOME_PATH, session, { atLimits: true }));
        const signOut = page.getByRole("banner").getByRole("button", { name: signOutWords, exact: true });
        await expect(signOut).toBeVisible();
        await page.evaluate(() => document.fonts.ready);
        const bar = await page.getByRole("banner").evaluate((header) => ({ height: header.clientHeight, tap: parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--spacing-tap")) }));
        expect(bar.height, "the bar's height, against one row's").toBe(bar.tap);
        const box = (await signOut.boundingBox())!;
        expect(Math.round(box.x + box.width), "Sign out's right edge").toBe(DESK.width);
        // Cut to fit, the league's name is whole on hover.
        await expect(page.getByRole("banner").getByTitle(limitsLeagueName, { exact: true })).toBeVisible();
      });
    }

    test("the switch takes: the Table lists every one of the limits' twenty teams, by its full name", async ({ page }) => {
      await page.goto(previewUrl(TABLE_PATH, "manager", { atLimits: true }));
      const table = page.getByRole("region", { name: TABLE_TITLE, exact: true });
      for (const team of limitsTeamNames) await expect(table.getByRole("row").filter({ hasText: team })).toHaveCount(1);
    });
  });
});
