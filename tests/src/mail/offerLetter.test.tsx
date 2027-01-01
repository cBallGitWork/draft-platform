// A trade offer letter open on Mail (#2970; docs/design/approved/mail, The open letter): while the
// offer is open, You get and You give, the note, Closes with its countdown, and Review only when the
// league reviews trades; once it isn't, the letter's own words.

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import type { LetterOffer } from "../../../convex/trades/letterOffer";
import { MAIL_PATH } from "../../../src/frame/menu";
import { closesWords, reviewRuleWords, reviewWords, youGetWords, youGiveWords } from "../../../src/shared/trade/words";
import { mailLetter } from "../../support/src/mailScreen.harness";
import { league, manager, openApp } from "../../support/src/shell.harness";
import { PALMER, SAKA, screenOffer } from "../../support/src/trades.harness";

const offerLetter = mailLetter(2, true, null, "trade", { offer: screenOffer().offerId });
/** Palmer for the manager's Saka, offered to him, closing in 4 days and 2 hours. */
const offer = (rest: Partial<LetterOffer> = {}): LetterOffer => ({
  youGet: [PALMER],
  youGive: [SAKA],
  pickYouGet: null,
  pickYouGive: null,
  note: "Saka for Palmer, straight swap.",
  closes: { gameweek: 10, at: Date.now() + 4 * DAY_MS + 2 * HOUR_MS + 30 * MINUTE_MS },
  reviewer: "commissioner",
  toYou: true,
  leagueId: league.leagueId,
  ...rest,
});
const openLetter = (rest: Partial<LetterOffer> | null) => {
  openApp(`${MAIL_PATH}?letter=${offerLetter.letterId}`, manager, { letters: [offerLetter], offer: rest === null ? null : offer(rest) });
  return screen.findByRole("article");
};
/** The open letter's fact under `label`. */
const fact = (letter: HTMLElement, label: string) => within(letter).getByText(label).nextElementSibling?.textContent;

describe("a trade offer letter (S16.2, S16.5)", () => {
  it("S16.2 S16.5: lays the open offer out from the reader's side, with the note, the close and its countdown, and the review", async () => {
    const letter = await openLetter({});
    expect(within(letter).getByText(youGetWords).parentElement?.textContent).toContain("Palmer");
    expect(within(letter).getByText(youGiveWords).parentElement?.textContent).toContain("Saka");
    expect(within(letter).getByText("“Saka for Palmer, straight swap.”")).toBeTruthy();
    expect(fact(letter, closesWords)).toMatch(/GW10 deadline.* in 4d 2h$/);
    // The glossary's words since 18 Nov 2026, the picture's "Commissioner veto" before it.
    expect(fact(letter, reviewWords)).toBe(reviewRuleWords("commissioner", true));
    expect(within(letter).queryByText(offerLetter.body)).toBeNull();
  });

  it("S08.53: still shows the players' names alone, no points or form", async () => {
    const letter = await openLetter({});
    expect(within(letter).queryByRole("table")).toBeNull();
    expect(within(letter).queryByRole("list")).toBeNull();
  });

  it("S16.2 S16.5: has no Review row when the league doesn't review trades", async () => {
    const letter = await openLetter({ reviewer: null });
    expect(within(letter).queryByText(reviewWords)).toBeNull();
  });

  it("S16.2 S16.8: keeps only its own words once the offer is answered or closed", async () => {
    const letter = await openLetter(null);
    expect(within(letter).getByText(offerLetter.body)).toBeTruthy();
    expect(within(letter).queryByText(youGetWords)).toBeNull();
  });
});
