// Test mode's Settle bids on a real server (#3254): the Convex tests decide a waiting bid on the
// in-memory backend (tests/convex/admin/testModeWaivers.test.ts); this decides one on the throwaway
// server, through the panel the admin uses on staging (S20.26), on a drafted league of its own.

import { expect, test } from "@playwright/test";
import { wonBidWords } from "../../convex/mail/waiverLetterWords";
import { MAIL_PATH, MY_TEAM_SQUAD_PATH } from "../../src/frame/menu";
import { LETTERS_TITLE } from "../../src/mail/words";
import { openPanelLabel } from "../../src/myTeam/squad/words";
import { newDrafted, WAIT_MS } from "../support/e2eSignIn";
import { bidOnFirstReleased, escaped, settleBids, signedInPage } from "../support/e2eWaivers";

test("S20.26 S16.5: the admin's Settle bids names the run time it used, the bid's player joins the bidding team's squad, and Mail has the result", async ({ browser, request, baseURL }) => {
  test.slow(); // two people sign in, each through a caught email
  const league = await newDrafted();
  const page = await signedInPage(browser, request, baseURL!, league.managers[0]);
  const player = await bidOnFirstReleased(page);
  await settleBids(browser, request, baseURL!, league);

  await page.goto(MY_TEAM_SQUAD_PATH);
  await expect(page.getByRole("button", { name: openPanelLabel(player), exact: true })).toBeVisible({ timeout: WAIT_MS });
  await page.goto(MAIL_PATH);
  const wonBid = new RegExp(escaped(wonBidWords("", player).trim())); // "signed Saka with a bid", before the letter's time
  await expect(page.getByRole("region", { name: LETTERS_TITLE }).getByRole("button", { name: wonBid })).toBeVisible({ timeout: WAIT_MS });
});
