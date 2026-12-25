// Regression cases BG-205, BG-206 and BG-207 (#2300, #2328) in a browser: each letter's one link
// (S16.2), and the Needs you and Unread views on Mail and on Home's Mail panel (S16.3). Each test
// drafts a league of its own (`newDrafted`), so its offer and its bid leave the run's drafted league
// as Tactics' test reads it, and its sign-ins stay inside ASKS_PER_HOUR. Offers and bids are made on
// screen, as a manager makes them, and the bids settled as the admin settles them in test mode, as
// the throwaway server's timed jobs are off; for the same reason the deadline letters are filed as a
// day before the next deadline by asking the server (convex/e2e/runJobNow.ts). The Convex cases stay
// (tests/convex/mail/needsYou.test.ts).

import { expect, test, type APIRequestContext, type Browser, type Locator, type Page } from "@playwright/test";
import { pickColoursLetter } from "../../convex/mail/letterWords";
import { convex } from "../../scripts/e2e.mjs";
import { ADMIN_TEST_PATH } from "../../src/admin/paths";
import { nextWaiverRunDoneWords, nextWaiverRunWords } from "../../src/admin/testTab/words";
import { HOME_PATH, MAIL_PATH, MY_TEAM_TRANSACTIONS_PATH, SCOUTING_PATH, TRADES_NEW_PATH, TRADES_PATH } from "../../src/frame/menu";
import { mailViewLabel } from "../../src/home/words";
import { letterLinkWords, LETTERS_TITLE, MAIL_TITLE, mailTabsLabel, openOfferWords, unreadWords } from "../../src/mail/words";
import { claimWords, whoGoesLabel, withdrawWords } from "../../src/playerCard/words";
import { availabilityLabel, availabilityWords } from "../../src/scouting/words";
import { needsYouWords } from "../../src/shared/words";
import { acceptWords, acceptYesWords, reviewerWords, sendOfferWords } from "../../src/trades/words";
import { e2eSeed, freshPage, newDrafted, signInByCaughtEmail, WAIT_MS, type DraftedSeed } from "../support/e2eSignIn";
import { commissionerReleases, firstStarterName, onTactics } from "../support/e2eSquads";

/** In a letter's row, after its kind and sender and before its time: the offer letter's subject,
 *  "Lions offered Tigers a trade"; the commissioner's review letter's, "Stop the trade between…?";
 *  a won bid's, "Lions won the bid for Saka". */
const OFFER_SUBJECT = /offered .* a trade/;
const REVIEW_SUBJECT = /Stop the trade between /;
const WON_BID_SUBJECT = /won the bid for /;
/** Asked of every seeded manager, as none has saved his team's colours (S12.33). */
const PICK_COLOURS = pickColoursLetter("", false).subject;
/** The deadline letter's, "GW5 locks Sat 2 Jan, 11am": in Needs you only while his eleven has an
 *  empty slot, a doubt or a man out (S16.9). */
const DEADLINE_SUBJECT = /GW\d+ locks /;
/** What the Test tab says once the bids are settling, "Bids settling as at Wed 30 Dec, 6pm…". */
const SETTLING = new RegExp(`^${nextWaiverRunDoneWords(0).split(" as at ")[0]}`);

/** A page of its own, signed in as `email`. */
async function signedIn(browser: Browser, request: APIRequestContext, baseURL: string, email: string): Promise<Page> {
  const page = await freshPage(browser, baseURL);
  await signInByCaughtEmail(page, request, baseURL, email);
  return page;
}

/** On New offer, the first player of each squad ticked and the offer sent to the first team it
 *  offers, the league's next team after his own: the second manager's (the order the teams joined). */
async function offerFirstPlayers(page: Page): Promise<void> {
  await page.goto(TRADES_NEW_PATH);
  await expect(page.getByRole("checkbox").first()).toBeVisible({ timeout: WAIT_MS });
  const [mine, theirs] = await page.getByRole("table").all();
  await mine.getByRole("checkbox").first().check();
  await theirs.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: sendOfferWords }).click();
  await expect(page).toHaveURL(new RegExp(`${TRADES_PATH}$`), { timeout: WAIT_MS });
}

/** On Scouting, a bid on the first released player, naming the first of his squad to drop. */
async function bidOnFirstReleased(page: Page): Promise<void> {
  await page.goto(SCOUTING_PATH);
  await page.getByRole("radiogroup", { name: availabilityLabel }).getByText(availabilityWords.onWaivers, { exact: true }).click();
  await page.getByRole("row").nth(1).click();
  const drop = page.getByLabel(whoGoesLabel);
  await expect(drop).toBeVisible({ timeout: WAIT_MS });
  await drop.selectOption({ index: 1 });
  await page.getByRole("button", { name: claimWords, exact: true }).click();
  await expect(page.getByRole("button", { name: withdrawWords, exact: true })).toBeVisible({ timeout: WAIT_MS });
}

/** The admin, signed in once for the file: each email may ask for ASKS_PER_HOUR links an hour. */
let admin: Page | undefined;

/** The league's bids settled as at its next run time, as the admin settles them from test mode's
 *  Test tab (S20.27). */
async function settleBids(browser: Browser, request: APIRequestContext, baseURL: string, { leagueName }: DraftedSeed): Promise<void> {
  admin ??= await signedIn(browser, request, baseURL, e2eSeed.admin);
  await admin.goto(ADMIN_TEST_PATH);
  await admin.getByRole("button", { name: leagueName, exact: true }).click();
  await admin.getByRole("button", { name: nextWaiverRunWords, exact: true }).click();
  await expect(admin.getByText(SETTLING)).toBeVisible({ timeout: WAIT_MS });
}

/** Mail's letters list, in the tab open: each letter a button naming who sent it and its subject. */
const lettersOn = (page: Page) => page.getByRole("region", { name: LETTERS_TITLE });

/** Mail switched to the tab whose words start `tab` ("Needs you (2)"); the letters it lists. */
async function mailTab(page: Page, tab: string): Promise<Locator> {
  await page.getByRole("group", { name: mailTabsLabel }).getByRole("button", { name: new RegExp(`^${tab}`) }).click();
  return lettersOn(page);
}

/** Opens Mail, then the letter about `subject`, and follows its one link. */
async function followLetter(page: Page, subject: RegExp, linkWords: string): Promise<void> {
  await page.goto(MAIL_PATH);
  const letter = lettersOn(page).getByRole("button", { name: subject });
  await expect(letter).toBeVisible({ timeout: WAIT_MS });
  await letter.click();
  await page.getByRole("link", { name: new RegExp(`^${linkWords}`) }).click();
}

/** Passes once Trades is open with an offer, or a trade in review, selected. */
async function onTradesWithOneSelected(page: Page): Promise<void> {
  await expect(page).toHaveURL(new RegExp(`${TRADES_PATH}\\?offer=`));
  await expect(page.getByRole("table").locator("button[aria-current=true]")).toBeVisible({ timeout: WAIT_MS });
}

test("BG-205 S16.2 S08.2: the offer letter opens Trades with the offer selected, and the commissioner's review letter the trade in review", async ({ browser, request, baseURL }) => {
  test.slow(); // three people sign in, each through a caught email
  const league = await newDrafted();
  const [offering, offered] = league.managers;
  await offerFirstPlayers(await signedIn(browser, request, baseURL!, offering));

  const page = await signedIn(browser, request, baseURL!, offered);
  await followLetter(page, OFFER_SUBJECT, openOfferWords);
  await onTradesWithOneSelected(page);
  await page.getByRole("button", { name: acceptWords, exact: true }).click();
  await page.getByRole("button", { name: acceptYesWords, exact: true }).click();
  await expect(page.getByRole("cell", { name: reviewerWords.commissioner })).toBeVisible({ timeout: WAIT_MS }); // waiting on his review

  const commissioner = await signedIn(browser, request, baseURL!, league.commissioner);
  await followLetter(commissioner, REVIEW_SUBJECT, openOfferWords);
  await onTradesWithOneSelected(commissioner);
});

test("BG-206 S16.2 S16.10: a won bid's letter, with nothing to do, opens My team's Transactions, where the bid shows", async ({ browser, request, baseURL }) => {
  test.slow(); // two people sign in, each through a caught email
  const league = await newDrafted();
  const page = await signedIn(browser, request, baseURL!, league.managers[0]);
  await bidOnFirstReleased(page);
  await settleBids(browser, request, baseURL!, league);

  await followLetter(page, WON_BID_SUBJECT, letterLinkWords.transactions);
  await expect(page).toHaveURL(new RegExp(`${MY_TEAM_TRANSACTIONS_PATH}$`));
});

test("BG-207 S16.3 S16.9 S12.15: Needs you holds the offer, the deadline letter and the colours to pick, never the won bid; Unread holds every unread letter; on Mail and on Home's Mail panel", async ({ browser, request, baseURL }) => {
  test.slow(); // two people sign in, each through a caught email
  const league = await newDrafted();
  await convex(["run", "e2e/runJobNow:fileDeadlineLetters", JSON.stringify({ leagueId: league.leagueId })]);
  const [offering, offered] = league.managers;
  await offerFirstPlayers(await signedIn(browser, request, baseURL!, offering));
  const page = await signedIn(browser, request, baseURL!, offered);
  await bidOnFirstReleased(page);
  await settleBids(browser, request, baseURL!, league);
  // The draft left his eleven whole, so his keeper is released: a slot empty, his lineup needs him.
  await onTactics(page);
  const commissioner = await signedIn(browser, request, baseURL!, league.commissioner);
  await commissionerReleases(commissioner, await firstStarterName(page));

  await page.goto(MAIL_PATH);
  await expect(lettersOn(page).getByRole("button", { name: WON_BID_SUBJECT })).toBeVisible({ timeout: WAIT_MS });
  let list = await mailTab(page, needsYouWords);
  await expect(list.getByRole("button", { name: OFFER_SUBJECT })).toBeVisible();
  await expect(list.getByRole("button", { name: PICK_COLOURS })).toBeVisible();
  await expect(list.getByRole("button", { name: DEADLINE_SUBJECT })).toBeVisible();
  await expect(list.getByRole("button", { name: WON_BID_SUBJECT })).toHaveCount(0);
  list = await mailTab(page, unreadWords);
  for (const subject of [OFFER_SUBJECT, PICK_COLOURS, DEADLINE_SUBJECT, WON_BID_SUBJECT]) await expect(list.getByRole("button", { name: subject })).toBeVisible();

  await page.goto(HOME_PATH);
  const panel = page.getByRole("region", { name: new RegExp(`^${MAIL_TITLE}`) });
  await expect(panel.getByRole("link", { name: OFFER_SUBJECT })).toBeVisible({ timeout: WAIT_MS }); // open on Needs you
  await expect(panel.getByRole("link", { name: PICK_COLOURS })).toBeVisible();
  await expect(panel.getByRole("link", { name: DEADLINE_SUBJECT })).toBeVisible();
  await expect(panel.getByRole("link", { name: WON_BID_SUBJECT })).toHaveCount(0);
  await panel.getByRole("radiogroup", { name: mailViewLabel }).getByText(new RegExp(`^${unreadWords}`)).click(); // his newest unread, the won bid first
  for (const subject of [WON_BID_SUBJECT, OFFER_SUBJECT]) await expect(panel.getByRole("link", { name: subject })).toBeVisible();
});
