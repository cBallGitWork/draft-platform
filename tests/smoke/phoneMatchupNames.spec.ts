// The teams' names on Matchup on a phone, 390 wide, on the dev server's preview (#4755): the name
// over the second line-up opens its team, and before a game starts a name long enough to wrap keeps
// its colour behind every line, inside its half.

import { expect } from "@playwright/test";
import { MATCHUP_PATH } from "../../src/frame/menu";
import { otherTeamPath } from "../../src/myTeam/paths";
import { previewOpponent } from "../../src/shared/previewDraw";
import { limitsTeamNames, previewGameweek, proLeague } from "../../src/shared/preview";
import { PHONE } from "../../scripts/viewports.mjs";
import { test } from "../support/smoke/errorsTest";
import { expectPageSound, expectTapsBigEnough } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

/** How far a box may sit past another's edge, for sub-pixel rounding. */
const ROUNDING = 0.5;

test.describe("the teams' names on Matchup on a phone, on the dev server's preview", { tag: "@dev" }, () => {
  test.use({ viewport: PHONE });

  test("S12.68 S12.14: tapping the second line-up's name opens that team on the phone", async ({ page }) => {
    await page.goto(previewUrl(MATCHUP_PATH, "manager"));
    const name = page.getByRole("heading", { name: previewOpponent, exact: true }).getByRole("link", { name: previewOpponent, exact: true });
    const to = new URL((await name.getAttribute("href"))!, page.url()).pathname;
    expect(to.startsWith(otherTeamPath(proLeague.leagueId, ""))).toBe(true);
    await name.click();
    await expect(page).toHaveURL((url) => url.pathname === to);
  });

  // The limits' names run to thirty letters, so each takes two lines in its half.
  test("S12.27 S12.14: a long name in a gameweek not begun keeps its colour behind all of it on the phone", async ({ page }) => {
    await page.goto(previewUrl(`${MATCHUP_PATH}?gameweek=${previewGameweek + 1}`, "manager", { atLimits: true }));
    // Both sides' names, the preview manager's on his claret; a team at the limits may have none.
    const links = page.getByRole("paragraph").filter({ has: page.getByRole("link", { name: limitsTeamNames[0], exact: true }) }).getByRole("link");
    await expect(links).toHaveCount(2);
    await expect(links.first().locator("..")).toHaveAttribute("data-team-colour", "claret");
    for (const name of await links.all()) {
      const coloured = name.locator("..");
      const box = (await coloured.boundingBox())!;
      const link = (await name.boundingBox())!;
      const column = (await coloured.locator("..").boundingBox())!;
      // Two lines of the name, at least.
      expect(link.height).toBeGreaterThan(30);
      expect(link.x).toBeGreaterThanOrEqual(box.x - ROUNDING);
      expect(link.y).toBeGreaterThanOrEqual(box.y - ROUNDING);
      expect(link.x + link.width).toBeLessThanOrEqual(box.x + box.width + ROUNDING);
      expect(link.y + link.height).toBeLessThanOrEqual(box.y + box.height + ROUNDING);
      expect(box.x).toBeGreaterThanOrEqual(column.x - ROUNDING);
      expect(box.x + box.width).toBeLessThanOrEqual(column.x + column.width + ROUNDING);
    }
    await expectPageSound(page);
    await expectTapsBigEnough(page);
  });
});
