// The table and fixtures (#1029), in a real browser on the dev server's preview: the League tab's
// table, a score in Fixtures opening its matchup, and the Cup tab's empty eight-team bracket. Fails
// on any console or page error (errorsTest.ts).

import { expect } from "@playwright/test";
import { MATCHUP_PATH, TABLE_PATH } from "../../src/frame/menu";
import { SCORING_TAB_TITLE } from "../../src/scoring/words";
import { tableTabLink } from "../../src/table/paths";
import { CUP_TITLE, cupRounds, FIXTURES_TITLE, TABLE_PAGE_TITLE, TABLE_TITLE, tableTabsLabel, tableTabWords, type TableTab } from "../../src/table/words";
import { test } from "../support/smoke/errorsTest";
import { previewUrl } from "../support/smoke/previewUrl";

/** A knockout's ties: one fewer than its teams, two to the power of its rounds (7 for eight teams). */
const CUP_TIES = 2 ** cupRounds.length - 1;

test.describe("the table and fixtures, on the dev server's preview", { tag: "@dev" }, () => {
  test("shows the League tab's table, opens a score's matchup, and shows the Cup tab's empty bracket", async ({ page }) => {
    const tab = (which: TableTab) =>
      page.getByRole("group", { name: tableTabsLabel }).getByRole("button", { name: tableTabWords[which], exact: true });

    await page.goto(previewUrl(TABLE_PATH, "manager"));
    await expect(page.getByRole("heading", { level: 1, name: TABLE_PAGE_TITLE })).toBeVisible();
    await expect(tab("league")).toHaveAttribute("aria-pressed", "true");
    const region = (name: string) => page.getByRole("region", { name, exact: true });
    await expect(region(TABLE_TITLE).getByRole("row")).not.toHaveCount(0);

    await tab("cup").click();
    const cup = region(CUP_TITLE);
    await expect(cup.getByRole("img")).toHaveCount(CUP_TIES);
    for (const round of cupRounds) await expect(cup.getByRole("heading", { name: round, exact: true })).toBeVisible();
    await expect(region(TABLE_TITLE)).toHaveCount(0);

    await tab("league").click();
    const fixtures = region(FIXTURES_TITLE);
    // The preview's matchups open on the gameweek being played, which has scores.
    const score = fixtures.getByRole("listitem").first().getByRole("link");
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
});
