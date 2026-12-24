// Regression case UI-103 (#2359, #2306; docs/design/flow.md:72): on the throwaway server, the invite
// link the commissioner copies from Invites, opened in a private window by someone signed in who
// isn't in the league, opens the league's join page at /join/<token> (spec/13, Joining).
// tests/smoke/linksAndRoutes.spec.ts has the preview's version, its manager standing in.

import { expect, test } from "@playwright/test";
import { inviteLinkWords, joinPageWords } from "../../src/joining/words";
import { invitesPath } from "../../src/joining/paths";
import { joinPath } from "../../convex/joining/joiningShared";
import { freshPage, newSeed, signInByCaughtEmail } from "../support/e2eSignIn";

test("UI-103, S02.1 (spec/13 Joining): the invite link copied from Invites opens the join page at /join/<token> for someone signed in who isn't in the league", async ({ page, browser, request, baseURL }) => {
  test.slow(); // two people sign in, each through a caught email
  const [league, elsewhere] = await Promise.all([newSeed(), newSeed()]);
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signInByCaughtEmail(page, request, baseURL!, league.commissioner);
  await page.goto(invitesPath(league.leagueId));
  await page.getByText(inviteLinkWords.on).click();
  await page.getByRole("button", { name: inviteLinkWords.copy }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(await page.getByLabel(inviteLinkWords.label).inputValue());
  const { pathname } = new URL(copied);
  expect(pathname.startsWith(joinPath(""))).toBe(true);

  // The private window: a browser of its own, signed in as a manager of another league.
  const newcomer = await freshPage(browser, baseURL!);
  await signInByCaughtEmail(newcomer, request, baseURL!, elsewhere.managers[0]);
  await newcomer.goto(copied);
  await expect(newcomer).toHaveURL((url) => url.pathname === pathname);
  await expect(newcomer.getByRole("heading", { level: 1, name: joinPageWords.title })).toBeVisible();
  await expect(newcomer.getByRole("main")).toContainText(league.leagueName);
  await expect(newcomer.getByRole("button", { name: joinPageWords.ask })).toBeVisible();
});
