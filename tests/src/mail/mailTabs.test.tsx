// Mail's All | Needs you | Unread on the plate (spec/16 S16.3; docs/design/approved/mail/): which
// letters each lists, Needs you's doubtful or out starters, and every letter still waiting on the
// manager, however old (S16.25). The rest of the screen is mail.test.tsx.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { FlaggedStarter } from "../../../convex/home/yourGameweek";
import type { LetterSummary } from "../../../convex/mail/mail";
import { MAIL_PATH, MY_TEAM_PATH } from "../../../src/frame/menu";
import { quietHome, quietYours } from "../../support/src/home.harness";
import { manager, openApp } from "../../support/src/shell.harness";
import { doubtKindWords, leagueSenderWords, mailTabWords, mailTabsLabel } from "../../../src/mail/words";
import { nothingNeedsYouWords, noUnreadWords, starterNeedsYouWords } from "../../../src/shared/words";
import { letterButton, lettersPanel, letterShown, mailLetter, mailLetters } from "../../support/src/mailScreen.harness";

const tab = (name: string) => within(screen.getByRole("group", { name: mailTabsLabel })).getByRole("button", { name });

describe("All, Needs you and Unread", () => {
  it("S16.3: Mail splits All | Needs you | Unread, Needs you listing only the letters waiting on you", async () => {
    const offer: LetterSummary = { ...mailLetter(2, false, null, "trade"), needsYou: true };
    openApp(MAIL_PATH, manager, { letters: [mailLetter(3, false), offer, mailLetter(1, true)] });
    await lettersPanel();
    const tabs = within(screen.getByRole("group", { name: mailTabsLabel })).getAllByRole("button");
    expect(tabs.map((button) => button.textContent)).toEqual(Object.values(mailTabWords(2, 1)));
    await userEvent.click(tab(mailTabWords(2, 1).needsYou));
    expect(letterButton("Letter 2")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Letter 3/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Letter 1/ })).toBeNull();
  });

  it("S16.7: Needs you and its count list each doubtful or out starter first, as Home's Mail does, each opening Tactics", async () => {
    const offer: LetterSummary = { ...mailLetter(2, false, null, "trade"), needsYou: true };
    const flagged = (playerCode: number, name: string, availability: FlaggedStarter["availability"]) => ({ playerCode, name, availability, kickoff: null });
    const lineup = { gameweek: 1, set: true, starting: 11, flagged: [flagged(1, "Saka", "doubtful"), flagged(2, "Watkins", "out")], lastKickoff: null };
    const app = openApp(MAIL_PATH, manager, { letters: [mailLetter(3, false), offer], home: { leagueHome: { ...quietHome, yours: { ...quietYours, lineup } } } });
    await lettersPanel();
    // Its own small read, never the whole of league home.
    expect(app.home.useLeagueHome).not.toHaveBeenCalled();
    await userEvent.click(tab(mailTabWords(2, 3).needsYou));
    const rows = within(await lettersPanel()).getAllByRole("link").map((row) => row.textContent);
    expect(rows).toEqual([
      `${doubtKindWords}: ${leagueSenderWords}${starterNeedsYouWords("Saka", "doubtful")}`,
      `${doubtKindWords}: ${leagueSenderWords}${starterNeedsYouWords("Watkins", "out")}`,
    ]);
    expect(letterButton("Letter 2")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Letter 3/ })).toBeNull();

    await userEvent.click(screen.getByRole("link", { name: new RegExp(starterNeedsYouWords("Saka", "doubtful")) }));
    expect(app.path()).toBe(MY_TEAM_PATH);
  });

  it("S16.25: Needs you and its count also list a letter still waiting on a page not opened yet, which opens there", async () => {
    const offer: LetterSummary = { ...mailLetter(2, false, null, "trade"), needsYou: true };
    const oldOffer: LetterSummary = { ...mailLetter(0, true, null, "trade"), needsYou: true };
    openApp(MAIL_PATH, manager, { letters: [mailLetter(3, false), offer], waiting: [offer, oldOffer] });
    await lettersPanel();
    expect(screen.queryByRole("button", { name: /Letter 0/ })).toBeNull();
    await userEvent.click(tab(mailTabWords(2, 2).needsYou));
    expect(letterButton("Letter 2")).toBeTruthy();
    await userEvent.click(letterButton("Letter 0"));
    expect(letterShown("The text of letter 0.")).toBe(true);
  });

  it("S16.3: Needs you with nothing waiting says so", async () => {
    openApp(MAIL_PATH, manager, { letters: mailLetters });
    await lettersPanel();
    await userEvent.click(tab(mailTabWords(2, 0).needsYou));
    expect(screen.getByText(nothingNeedsYouWords)).toBeTruthy();
  });

  it("Unread lists only the unread, keeping the one opened there until another is", async () => {
    openApp(MAIL_PATH, manager, { letters: mailLetters });
    await lettersPanel();
    await userEvent.click(tab(mailTabWords(2, 0).unread));
    expect(tab(mailTabWords(2, 0).unread).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("button", { name: /Letter 1/ })).toBeNull();
    await userEvent.click(letterButton("Letter 3"));
    expect(letterButton("Letter 3")).toBeTruthy();

    await userEvent.click(tab(mailTabWords(2, 0).all));
    expect(letterButton("Letter 1")).toBeTruthy();
  });

  it("Unread with none unread says so", async () => {
    openApp(MAIL_PATH, manager, { letters: [mailLetter(1, true)] });
    await lettersPanel();
    await userEvent.click(tab(mailTabWords(0, 0).unread));
    expect(screen.getByText(noUnreadWords)).toBeTruthy();
  });
});
