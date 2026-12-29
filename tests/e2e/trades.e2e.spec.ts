// A trade on screen, start to end (#4073; spec/08, Trades): accepted, countered, voted down and
// blocked, as managers and the commissioner do it, on a drafted league of each test's own. The
// rules are tested on the server (tests/convex/trades/); these are the screens a manager uses. A
// drafted league reviews trades by the commissioner's veto, its first rule; the league vote is
// chosen on League settings, and counts once the next deadline has passed (S03.11). A review's 24
// hours are ended by asking the server, as the throwaway server's timers can't be waited for.

import { expect, test } from "@playwright/test";
import { convex } from "../../scripts/e2e.mjs";
import { COMMISSIONER_SETTINGS_PATH, TRADES_PATH } from "../../src/frame/menu";
import { savedWords, tradeReviewLabel, tradeReviewWords } from "../../src/leagueSettings/words";
import { gameweekWords, saveWords } from "../../src/rules/words";
import {
  againstWords,
  blockWords,
  blockYesWords,
  closedTableLabel,
  closedWhyWords,
  counterWords,
  finishedTableLabel,
  votedAgainstWords,
} from "../../src/trades/words";
import { newDrafted, WAIT_MS } from "../support/e2eSignIn";
import {
  acceptSelected,
  counterAskingFor,
  endTradeReviews,
  mailHas,
  offerFirstPlayers,
  selectOnlyOffer,
  squadIs,
  STOPPED_SUBJECT,
  TRADED_SUBJECT,
} from "../support/e2eTrades";
import { escaped, signedInPage } from "../support/e2eWaivers";

/** What League settings says once a change is saved, "Saved. The new settings apply from Gameweek 5…". */
const SAVED = new RegExp(`^${escaped(savedWords(1).split(gameweekWords(1))[0]!)}`);

test("S08.42 S08.43: one manager offers, the other accepts, and once the review ends both squads change and Finished trades lists it", async ({ browser, request, baseURL }) => {
  test.slow(); // two people sign in, each through a caught email
  const league = await newDrafted();
  const [offering, offered] = league.managers;
  const offerer = await signedInPage(browser, request, baseURL!, offering);
  const swap = await offerFirstPlayers(offerer);

  const answerer = await signedInPage(browser, request, baseURL!, offered);
  await selectOnlyOffer(answerer);
  await acceptSelected(answerer, { gives: swap.gets, gets: swap.gives });
  await endTradeReviews(league);

  await squadIs(offerer, swap.gets, swap.gives);
  await squadIs(answerer, swap.gives, swap.gets);
  await mailHas(offerer, TRADED_SUBJECT);
  await offerer.goto(TRADES_PATH);
  await expect(offerer.getByRole("table", { name: finishedTableLabel }).getByText(swap.gets[0]!)).toBeVisible({ timeout: WAIT_MS });
});

test("S08.42: one manager counters, the first accepts the counter, the first offer shows as countered, and the squads change as the counter says", async ({ browser, request, baseURL }) => {
  test.slow(); // two people sign in, each through a caught email
  const league = await newDrafted();
  const [offering, offered] = league.managers;
  const offerer = await signedInPage(browser, request, baseURL!, offering);
  const offer = await offerFirstPlayers(offerer);

  const counterer = await signedInPage(browser, request, baseURL!, offered);
  await selectOnlyOffer(counterer);
  await counterer.getByRole("link", { name: counterWords, exact: true }).click();
  const counter = await counterAskingFor(counterer, { gives: offer.gets, gets: offer.gives }, 1);
  await selectOnlyOffer(offerer);
  // Both read the countering team's name (#4466): the offerer's row is with it.
  const offerersClosed = offerer.getByRole("table", { name: closedTableLabel });
  const countering = (await offerersClosed.getByRole("rowheader").first().textContent({ timeout: WAIT_MS }))!;
  const countered = closedWhyWords({ why: "countered", fromTeamName: "", toTeamName: countering });
  for (const side of [offerer, counterer]) {
    await expect(side.getByRole("table", { name: closedTableLabel }).getByText(countered)).toBeVisible({ timeout: WAIT_MS });
  }
  await acceptSelected(offerer, { gives: counter.gets, gets: counter.gives });
  await endTradeReviews(league);

  await squadIs(offerer, counter.gives, counter.gets);
  await squadIs(counterer, counter.gets, counter.gives);
});

test("S08.4: in a league that votes, the other managers vote against, each sees only his own vote, the trade is stopped, the squads stay and both sides are told", async ({ browser, request, baseURL }) => {
  test.slow(); // five people sign in, each through a caught email
  const league = await newDrafted();
  const commissioner = await signedInPage(browser, request, baseURL!, league.commissioner);
  await commissioner.goto(`${COMMISSIONER_SETTINGS_PATH}#trades`);
  await commissioner.getByRole("radiogroup", { name: tradeReviewLabel }).getByText(tradeReviewWords.vote, { exact: true }).click();
  await commissioner.getByRole("button", { name: saveWords, exact: true }).click();
  await expect(commissioner.getByText(SAVED)).toBeVisible({ timeout: WAIT_MS });
  await convex(["run", "e2e/runJobNow:passNextDeadline", JSON.stringify({ leagueId: league.leagueId })]); // the vote counts from the next deadline (S03.11)

  const [offering, offered, ...voting] = league.managers;
  const offerer = await signedInPage(browser, request, baseURL!, offering);
  const swap = await offerFirstPlayers(offerer);
  const answerer = await signedInPage(browser, request, baseURL!, offered);
  await selectOnlyOffer(answerer);
  await acceptSelected(answerer, { gives: swap.gets, gets: swap.gives });

  for (const email of voting) {
    const voter = await signedInPage(browser, request, baseURL!, email);
    await selectOnlyOffer(voter);
    await voter.getByRole("button", { name: againstWords, exact: true }).click();
    await expect(voter.getByText(votedAgainstWords, { exact: true })).toBeVisible({ timeout: WAIT_MS });
  }
  await endTradeReviews(league);

  await squadIs(offerer, swap.gives, swap.gets);
  await squadIs(answerer, swap.gets, swap.gives);
  for (const side of [offerer, answerer]) await mailHas(side, STOPPED_SUBJECT);
});

test("S08.2: under a veto, the commissioner stops an accepted trade from To review behind a confirm, the squads stay and both sides are told", async ({ browser, request, baseURL }) => {
  test.slow(); // three people sign in, each through a caught email
  const league = await newDrafted();
  const [offering, offered] = league.managers;
  const offerer = await signedInPage(browser, request, baseURL!, offering);
  const swap = await offerFirstPlayers(offerer);
  const answerer = await signedInPage(browser, request, baseURL!, offered);
  await selectOnlyOffer(answerer);
  await acceptSelected(answerer, { gives: swap.gets, gets: swap.gives });

  const commissioner = await signedInPage(browser, request, baseURL!, league.commissioner);
  await selectOnlyOffer(commissioner);
  await commissioner.getByRole("button", { name: blockWords, exact: true }).click();
  await commissioner.getByRole("button", { name: blockYesWords, exact: true }).click();

  for (const side of [offerer, answerer]) await mailHas(side, STOPPED_SUBJECT);
  await squadIs(offerer, swap.gives, swap.gets);
  await squadIs(answerer, swap.gets, swap.gives);
  await offerer.goto(TRADES_PATH);
  await expect(offerer.getByRole("table", { name: closedTableLabel }).getByText(closedWhyWords({ why: "blocked", fromTeamName: "", toTeamName: "" }))).toBeVisible({ timeout: WAIT_MS });
});
