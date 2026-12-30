// Trades on an e2e run (tests/e2e/): offers made, answered and reviewed on screen, as managers and
// the commissioner make them (spec/08, Trades), and a review's 24 hours ended by asking the server
// (convex/e2e/runJobNow.ts `endTradeReviews`), as the throwaway server can't wait for its timer.

import { expect, type Page } from "@playwright/test";
import { tradeBlockedLetter, tradeMadeLetter, type TradeWords } from "../../convex/mail/tradeLetterWords";
import { convex } from "../../scripts/e2e.mjs";
import { MAIL_PATH, MY_TEAM_SQUAD_PATH, TRADES_NEW_PATH, TRADES_PATH } from "../../src/frame/menu";
import { LETTERS_TITLE } from "../../src/mail/words";
import { openPanelLabel } from "../../src/myTeam/squad/words";
import { acceptQuestion, acceptWords, acceptYesWords, offersTableLabel, sendCounterWords, sendOfferWords } from "../../src/trades/words";
import { WAIT_MS, type DraftedSeed } from "./e2eSignIn";
import { escaped } from "./e2eWaivers";

/** Stands for a team's name in words built to match any team's. */
const ANY_TEAM = "\u0001";
const anyTeams: TradeWords = { fromTeamName: ANY_TEAM, toTeamName: ANY_TEAM, gives: [], gets: [], note: null };
/** `words` as a regular expression, each ANY_TEAM in them matching any team's name. */
const withAnyTeam = (words: string) => new RegExp(words.split(ANY_TEAM).map(escaped).join(".+"));

/** The whole league's letter when a trade goes through, "Lions and Tigers traded", and when one is
 *  stopped in review, "The trade between Lions and Tigers was stopped" (spec/08; spec/16). */
export const TRADED_SUBJECT = withAnyTeam(tradeMadeLetter(anyTeams, []).subject);
export const STOPPED_SUBJECT = withAnyTeam(tradeBlockedLetter(anyTeams, { kind: "vote" }).subject);

/** On New offer, a squad table's rows and the name in the `nth`: the manager's own squad is table
 *  0, the team he trades with table 1. A row's header holds the name, then the club. */
const tables = (page: Page) => page.getByRole("table");
const playerRows = (page: Page, table: number) => tables(page).nth(table).getByRole("row").filter({ has: page.getByRole("checkbox") });
const nameIn = async (page: Page, table: number, nth: number) =>
  (await playerRows(page, table).nth(nth).getByRole("rowheader").locator(".font-semibold").textContent({ timeout: WAIT_MS }))!.trim();

/** Where a sent offer or counter lands: Trades with the offer just sent selected (#4515). */
const SENT_OFFER_URL = new RegExp(`${TRADES_PATH}\\?offer=`);

/** The players an offer moves, by name: those the offering team gives and gets. */
export type Swap = { gives: string[]; gets: string[] };

/** On New offer, the first player of each squad ticked and the offer sent to the first team it
 *  offers, the league's next team after his own: the second manager's (the order the teams joined).
 *  Says who it moves. */
export async function offerFirstPlayers(page: Page): Promise<Swap> {
  await page.goto(TRADES_NEW_PATH);
  await expect(page.getByRole("checkbox").first()).toBeVisible({ timeout: WAIT_MS });
  const swap = { gives: [await nameIn(page, 0, 0)], gets: [await nameIn(page, 1, 0)] };
  for (const table of [0, 1]) await playerRows(page, table).first().getByRole("checkbox").check();
  await page.getByRole("button", { name: sendOfferWords }).click();
  await expect(page).toHaveURL(SENT_OFFER_URL, { timeout: WAIT_MS });
  return swap;
}

/** On Trades, the only offer or trade in review in the manager's Offers table selected. */
export async function selectOnlyOffer(page: Page): Promise<void> {
  await page.goto(TRADES_PATH);
  const rows = page.getByRole("table", { name: offersTableLabel }).getByRole("button");
  await expect(rows).toHaveCount(1, { timeout: WAIT_MS });
  await rows.click();
}

/** The selected offer accepted through Accept's confirm, which names who comes in and who goes
 *  (S08.42); `swap` is the offer from the accepting manager's side. */
export async function acceptSelected(page: Page, { gives, gets }: Swap): Promise<void> {
  await page.getByRole("button", { name: acceptWords, exact: true }).click();
  await expect(page.getByText(withAnyTeam(acceptQuestion(ANY_TEAM, gets, gives)))).toBeVisible({ timeout: WAIT_MS });
  await page.getByRole("button", { name: acceptYesWords, exact: true }).click();
}

/** On the Counter-offer the selected offer opened, the offering team's `nth` player ticked as well,
 *  and the counter sent; `offer` and what it says are from the countering manager's side. */
export async function counterAskingFor(page: Page, offer: Swap, nth: number): Promise<Swap> {
  await expect(page.getByRole("button", { name: sendCounterWords })).toBeVisible({ timeout: WAIT_MS });
  const more = await nameIn(page, 1, nth);
  await playerRows(page, 1).nth(nth).getByRole("checkbox").check();
  await page.getByRole("button", { name: sendCounterWords }).click();
  await expect(page).toHaveURL(SENT_OFFER_URL, { timeout: WAIT_MS });
  return { gives: offer.gives, gets: [...offer.gets, more] };
}

/** The league's trades in review ended now, as their 24 hours' timers would end them. */
export const endTradeReviews = ({ leagueId }: DraftedSeed) => convex(["run", "e2e/runJobNow:endTradeReviews", JSON.stringify({ leagueId })]);

/** Passes once My team's Squad holds each of `has` and none of `hasNot`. */
export async function squadIs(page: Page, has: readonly string[], hasNot: readonly string[]): Promise<void> {
  await page.goto(MY_TEAM_SQUAD_PATH);
  for (const name of has) await expect(page.getByRole("button", { name: openPanelLabel(name), exact: true })).toBeVisible({ timeout: WAIT_MS });
  for (const name of hasNot) await expect(page.getByRole("button", { name: openPanelLabel(name), exact: true })).toHaveCount(0);
}

/** Passes once the manager's Mail lists a letter about `subject`. */
export async function mailHas(page: Page, subject: RegExp): Promise<void> {
  await page.goto(MAIL_PATH);
  await expect(page.getByRole("region", { name: LETTERS_TITLE }).getByRole("button", { name: subject })).toBeVisible({ timeout: WAIT_MS });
}
