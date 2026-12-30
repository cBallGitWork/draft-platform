// The table and fixtures (#1029), in a real browser on the dev server's preview: the League tab's
// table, with no Cup tab until cups are built, points for kept on a phone, and a score in Fixtures opening its matchup. Fails
// on any console or page error (errorsTest.ts).

import { expect } from "@playwright/test";
import { DESK, PHONE } from "../../scripts/viewports.mjs";
import { MATCHUP_PATH, TABLE_PATH } from "../../src/frame/menu";
import { SCORING_TAB_TITLE } from "../../src/scoring/words";
import { columnHeadName } from "../../src/shared/controls/words";
import { tableTabLink } from "../../src/table/paths";
import { columns, FIXTURES_TITLE, TABLE_PAGE_TITLE, TABLE_TITLE, tableTabsLabel, tableTabWords, type TableTab } from "../../src/table/words";
import { test } from "../support/smoke/errorsTest";
import { expectPageSound } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

test.describe("the table and fixtures, on the dev server's preview", { tag: "@dev" }, () => {
  test("S12.64: shows the League tab's table with no Cup tab, and opens a score's matchup", async ({ page }) => {
    const tab = (which: TableTab) =>
      page.getByRole("group", { name: tableTabsLabel }).getByRole("button", { name: tableTabWords[which], exact: true });

    await page.goto(previewUrl(TABLE_PATH, "manager"));
    await expect(page.getByRole("heading", { level: 1, name: TABLE_PAGE_TITLE })).toBeVisible();
    await expect(tab("league")).toHaveAttribute("aria-pressed", "true");
    const region = (name: string) => page.getByRole("region", { name, exact: true });
    await expect(region(TABLE_TITLE).getByRole("row")).not.toHaveCount(0);

    await expect(page.getByRole("group", { name: tableTabsLabel }).getByRole("button", { name: "Cup", exact: true })).toHaveCount(0);

    const fixtures = region(FIXTURES_TITLE);
    // The preview's matchups open on the gameweek being played, which has scores. Each team's
    // name in the row opens its team too (S12.68), so the score is the link named for its score.
    const score = fixtures.getByRole("listitem").first().getByRole("link", { name: /^\d+–\d+, / });
    await expect(score).toHaveText(/\d–/);
    await score.click();
    await expect(page).toHaveURL((url) => url.pathname === MATCHUP_PATH && url.searchParams.has("gameweek"));
  });

  test("S12.19: opens on Scoring from its address and lights the stat picked, and Back undoes a tab", async ({ page }) => {
    const { search } = tableTabLink("scoring");
    await page.goto(previewUrl(`${TABLE_PATH}?tab=${search.tab}`, "manager"));
    const scoring = page.getByRole("region", { name: SCORING_TAB_TITLE, exact: true });
    const assists = scoring.getByRole("button", { name: "Assists", exact: true });
    await assists.click();
    await expect(assists).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("region", { name: "Assists", exact: true })).toBeVisible();
    await page.getByRole("group", { name: tableTabsLabel }).getByRole("button", { name: tableTabWords.league, exact: true }).click();
    await expect(page.getByRole("region", { name: TABLE_TITLE, exact: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL((url) => url.searchParams.get("tab") === search.tab);
    await expect(scoring).toBeVisible();
  });

  for (const viewport of [PHONE, DESK]) {
    test(`S03.8: the League table shows F, the first tie-break, at ${viewport.width} wide, and +/- only from the sm width up`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(previewUrl(TABLE_PATH, "manager"));
      const table = page.getByRole("region", { name: TABLE_TITLE, exact: true });
      const head = (column: keyof typeof columns) => table.getByRole("columnheader", { name: columnHeadName(columns[column]), exact: true });
      await expect(head("pointsFor")).toBeVisible();
      if (viewport === PHONE) await expect(head("difference")).toBeHidden();
      else await expect(head("difference")).toBeVisible();
      await expectPageSound(page);
    });
  }
});
