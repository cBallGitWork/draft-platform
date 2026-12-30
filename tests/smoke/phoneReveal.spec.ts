// On a phone, what a tap opens on My team's Transactions, Trades, the Guide and Scouting's Leaders
// drops under the lists it was tapped in, so it is scrolled to, its title on screen (#4711, after
// #4519's screens in phoneJobs.spec.ts). Fails on any console or page error (errorsTest.ts).

import { expect } from "@playwright/test";
import { GUIDE_PATH, guideSearchFor, keyOf, TERM_ENTRIES, termEntryIn } from "../../src/guide/paths";
import { previewGuide } from "../../src/guide/preview";
import { sectionsTitle } from "../../src/guide/words";
import { MY_TEAM_TRANSACTIONS_PATH, SCOUTING_PATH, TRADES_PATH } from "../../src/frame/menu";
import { claimPanelTitle, claimsTableLabel, selectClaimLabel } from "../../src/myTeam/claims/words";
import { previewManOf } from "../../src/scouting/movedMen/preview";
import { previewWoodReportAt } from "../../src/scouting/scouts/preview";
import { readNamedLabel, reportTitle } from "../../src/scouting/scouts/words";
import { scoutingTabsLabel, scoutingTabWords } from "../../src/scouting/words";
import { previewOfferToYou } from "../../src/trades/preview";
import { offersTableLabel, offerToYouTitle } from "../../src/trades/words";
import { FIXED_NOW } from "../../scripts/fixedClock.mjs";
import { PHONE } from "../../scripts/viewports.mjs";
import { test } from "../support/smoke/errorsTest";
import { expectTitleShown } from "../support/smoke/pageChecks";
import { previewUrl } from "../support/smoke/previewUrl";

/** The preview's report on Wood, written a day after his scout was sent, on the smoke run's clock. */
const woodReportAt = previewWoodReportAt(FIXED_NOW);

test.describe("on a phone, what a tap opens is scrolled to (#4711)", { tag: "@dev" }, () => {
  test.use({ viewport: PHONE });

  test("S12.14: the second bid's panel on My team's Transactions", async ({ page }) => {
    await page.goto(previewUrl(MY_TEAM_TRANSACTIONS_PATH, "manager"));
    // The second bid, near the top, its panel under every bid and the whole history.
    const eze = previewManOf("Eze");
    await page.getByRole("table", { name: claimsTableLabel }).getByRole("button", { name: selectClaimLabel(eze.name, eze.club.shortName), exact: true }).click();
    await expectTitleShown(page.getByRole("region", { name: claimPanelTitle(2), exact: true }));
  });

  test("S12.14: the second trade offer's panel on Trades", async ({ page }) => {
    await page.goto(previewUrl(TRADES_PATH, "manager"));
    // To review first, then the offer to him, its panel under Offers, Closed offers and Finished trades.
    await page.getByRole("table", { name: offersTableLabel }).getByRole("rowheader").nth(1).getByRole("button").click();
    await expectTitleShown(page.getByRole("region", { name: offerToYouTitle(previewOfferToYou.fromTeamName), exact: true }));
  });

  test("S12.14 S23.10: an entry tapped in the Guide's sections", async ({ page }) => {
    await page.goto(previewUrl(GUIDE_PATH, "manager"));
    const second = page.getByRole("region", { name: sectionsTitle, exact: true }).getByRole("link").nth(1);
    const title = (await second.textContent())!;
    await second.click();
    await expectTitleShown(page.getByRole("region", { name: title }).last());
  });

  test("S12.14 S19.1: a scout's report Read on Scouting's Leaders", async ({ page }) => {
    await page.goto(previewUrl(SCOUTING_PATH, "manager"));
    await page.getByRole("group", { name: scoutingTabsLabel }).getByRole("button", { name: scoutingTabWords.statRace, exact: true }).click();
    await page.getByRole("button", { name: readNamedLabel("Wood", woodReportAt), exact: true }).click();
    await expectTitleShown(page.getByRole("region", { name: reportTitle("Wood") }));
  });

  test("S12.14: a scout's report its letter's link opens in Scouting", async ({ page }) => {
    await page.goto(previewUrl(`${SCOUTING_PATH}?report=${woodReportAt}`, "manager"));
    await expectTitleShown(page.getByRole("region", { name: reportTitle("Wood") }));
  });

  test("S16.2: the offer a letter's link names opens in Trades (#4837)", async ({ page }) => {
    await page.goto(previewUrl(`${TRADES_PATH}?offer=${previewOfferToYou.offerId}`, "manager"));
    await expectTitleShown(page.getByRole("region", { name: offerToYouTitle(previewOfferToYou.fromTeamName), exact: true }));
  });

  test("S23.11: the entry a term's hover link names opens in the Guide (#4837)", async ({ page }) => {
    const bestRole = termEntryIn(previewGuide.useSections()!, TERM_ENTRIES.bestRole)!;
    await page.goto(previewUrl(`${GUIDE_PATH}?${new URLSearchParams(guideSearchFor(keyOf(bestRole)))}`, "manager"));
    await expectTitleShown(page.getByRole("region", { name: bestRole.title }).last());
  });

  test("S12.14: Trades and the Guide opened with nothing named stay at the top (#4837)", async ({ page }) => {
    await page.goto(previewUrl(TRADES_PATH, "manager"));
    await expect(page.getByRole("table", { name: offersTableLabel })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await page.goto(previewUrl(GUIDE_PATH, "manager"));
    await expect(page.getByRole("region", { name: sectionsTitle, exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});
