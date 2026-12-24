// Regression journey J1, sign in (#2289): on the throwaway server, through the fake world's caught
// emails, every way a sign-in link goes right and wrong (spec/02), and where it lands (spec/12).

import { expect, test, type Browser, type Page } from "@playwright/test";
import { inviteLinkWords, joinPageWords, signInToJoinWords } from "../../src/joining/words";
import { invitesPath } from "../../src/joining/paths";
import { MY_TEAM_PATH } from "../../src/frame/menu";
import { signOutWords } from "../../src/frame/words";
import { unreadTabLabel } from "../../src/mail/words";
import { MAIL_TITLE } from "../../src/shared/words";
import { linkProblemWords, replyWords } from "../../src/signIn/words";
import { ASKS_PER_HOUR } from "../../convex/signIn/signInLinks";
import { SEEDED_DOMAIN } from "../../convex/shared/testManagers";
import { convex } from "../../scripts/e2e.mjs";
import { askForLink, caughtEmails, caughtLink, e2eSeed, WAIT_MS } from "../support/e2eSignIn";

const [, ann, bea, cal] = e2eSeed.managers;

/** An address on nobody's allowed list, new to each call. */
const unlisted = (who: string) => `${who}-${Date.now().toString(36)}@${SEEDED_DOMAIN}`;

/** A page in a browser of its own, signed in as nobody. */
async function freshPage(browser: Browser, baseURL: string): Promise<Page> {
  return await (await browser.newContext({ baseURL })).newPage();
}

const signedIn = (page: Page) => expect(page.getByRole("button", { name: signOutWords })).toBeVisible({ timeout: WAIT_MS });
const linkExpired = (page: Page) => expect(page.getByText(linkProblemWords.expired)).toBeVisible({ timeout: WAIT_MS });

test("S02.1, S12.53: Ann asks for a link, opens the caught one and lands on My team, Mail showing its unread count; S02.2, S02.7: the same link opened again says it has expired", async ({ page, browser, request, baseURL }) => {
  await page.goto("/");
  const since = await askForLink(page, ann);
  await expect(page.getByText(replyWords.checkYourEmail)).toBeVisible();
  const link = await caughtLink(request, ann, since, baseURL!);

  await page.goto(link);
  await signedIn(page);
  await expect(page).toHaveURL(new RegExp(`${MY_TEAM_PATH}$`));
  await expect(page.getByRole("link", { name: new RegExp(`^${unreadTabLabel(MAIL_TITLE, 1).replace(/1/, "\\d+")}$`) })).toBeVisible();

  const again = await freshPage(browser, baseURL!);
  await again.goto(link);
  await linkExpired(again);
  await expect(again.getByRole("button", { name: signOutWords })).toHaveCount(0);
});

test("S02.1: an email not on the list gets the same reply and no link", async ({ page, request }) => {
  const email = unlisted("stranger");
  await page.goto("/");
  await askForLink(page, email);
  // The reply comes once the ask is done, a listed email's link sent by then.
  await expect(page.getByText(replyWords.checkYourEmail)).toBeVisible();
  expect((await caughtEmails(request)).filter(({ to }) => to?.includes(email))).toEqual([]);
});

test("S02.2, S02.7: a link opened after its hour says it has expired", async ({ page, request, baseURL }) => {
  await page.goto("/");
  const since = await askForLink(page, bea);
  const link = await caughtLink(request, bea, since, baseURL!);
  expect(Number(await convex(["run", "e2e/expireSignInLinks:expireSignInLinks", JSON.stringify({ email: bea })]))).toBeGreaterThan(0);

  await page.goto(link);
  await linkExpired(page);
  await expect(page.getByRole("button", { name: signOutWords })).toHaveCount(0);
});

test(`S02.5: a ${ASKS_PER_HOUR + 1}th link in an hour gets "try again later"`, async ({ page }) => {
  await page.goto("/");
  for (let ask = 1; ask <= ASKS_PER_HOUR; ask++) {
    await askForLink(page, cal);
    await expect(page.getByText(replyWords.checkYourEmail)).toBeVisible();
  }
  await askForLink(page, cal);
  await expect(page.getByText(replyWords.tryLater)).toBeVisible();
});

test("S02.1: an invite link opened signed out keeps the join through sign-in, for an email not on the list", async ({ page, browser, request, baseURL }) => {
  await page.goto("/");
  await page.goto(await caughtLink(request, e2eSeed.commissioner, await askForLink(page, e2eSeed.commissioner), baseURL!));
  await signedIn(page);
  await page.goto(invitesPath(e2eSeed.leagueId));
  await page.getByText(inviteLinkWords.on).click();
  const inviteLink = await page.getByLabel(inviteLinkWords.label).inputValue();

  const newcomer = unlisted("newcomer");
  const joiner = await freshPage(browser, baseURL!);
  await joiner.goto(inviteLink);
  await expect(joiner.getByText(signInToJoinWords)).toBeVisible({ timeout: WAIT_MS });
  const since = await askForLink(joiner, newcomer);
  await joiner.goto(await caughtLink(request, newcomer, since, baseURL!));
  await signedIn(joiner);
  await expect(joiner).toHaveURL(inviteLink);
  await expect(joiner.getByRole("button", { name: joinPageWords.ask })).toBeVisible();
});
