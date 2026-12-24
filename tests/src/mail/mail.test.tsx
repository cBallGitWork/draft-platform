// The Mail screen (#26, spec/16; docs/design/approved/mail/): the top bar's league's letters under
// their days, newest first, the one selected open beside them, which marks it read; and All, Needs
// you and Unread on the plate. Write to the league is writeToLeague.test.tsx.

import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import type { FlaggedStarter } from "../../../convex/home/yourGameweek";
import type { LetterSummary } from "../../../convex/mail/mail";
import { UNREAD_COUNTED } from "../../../convex/mail/mailLimits";
import { MAIL_PATH, MY_TEAM_PATH, TRADES_PATH } from "../../../src/frame/menu";
import { settingsPath } from "../../../src/leagueSettings/paths";
import { quietHome, quietYours } from "../../support/src/home.harness";
import { mainMenuLabel } from "../../../src/frame/words";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { LEAGUES_TITLE } from "../../../src/leagues/words";
import { commissioner, league, manager, newcomer, openApp, yourLeaguesHeading } from "../../support/src/shell.harness";
import { MAIL_TITLE, doubtKindWords, fromWords, kindPlaceholderLabel, leagueSenderWords, letterKindWords, letterLinkWords, letterTime, loadingWords, mailTabWords, mailTabsLabel, noLetterOpenWords, unreadFigure, noLettersWords, olderLettersWords } from "../../../src/mail/words";
import { nothingNeedsYouWords, noUnreadWords, starterNeedsYouWords } from "../../../src/shared/words";
import { foldedGlyph } from "../../../src/shared/controls/words";
import { letterLink } from "../../../src/mail/paths";
import { letterButton, lettersPanel, letterShown, mailLetter, mailLetters, twoUnread } from "../../support/src/mailScreen.harness";

const tab = (name: string) => within(screen.getByRole("group", { name: mailTabsLabel })).getByRole("button", { name });

describe("the letters", () => {
  it("are listed in the order the server sends them, newest first, dated, with the unread ones marked", async () => {
    openApp(MAIL_PATH, manager, { topBar: twoUnread, letters: mailLetters });
    const rows = within(await lettersPanel()).getAllByRole("button").map((row) => row.textContent);

    expect(rows[0]).toContain("commish, the commissioner");
    expect(rows[0]).toContain("Unread: ");
    expect(rows[0]).toContain("Letter 3");
    expect(rows[0]).toContain("1pm");
    expect(rows[1]).toContain(`Unread: ${leagueSenderWords}Letter 2`);
    expect(rows[2]).toContain(`${leagueSenderWords}Letter 1`);
    expect(rows[2]).not.toContain("Unread");
  });

  it("stand under the day each came, newest day first", async () => {
    const sameDay = { ...mailLetter(2, true), letterId: "letter-2b" as Id<"letters">, subject: "Letter 2b", at: mailLetters[1].at - 60_000 };
    openApp(MAIL_PATH, manager, { letters: [...mailLetters.slice(0, 2), sameDay, mailLetters[2]] });
    const days = within(await lettersPanel()).getAllByRole("heading", { level: 3 }).map((day) => day.textContent);
    expect(days).toEqual(["Tue 13 Oct", "Mon 12 Oct", "Sun 11 Oct"]);
  });

  it("are the top bar's league's, asked for by that league (S16.1); someone in none asks for every one", async () => {
    const app = openApp(MAIL_PATH, manager, { letters: mailLetters });
    await lettersPanel();
    expect(app.mail.useLetters).toHaveBeenLastCalledWith(league.leagueId);
    cleanup();
    const outside = openApp(MAIL_PATH, newcomer, { letters: mailLetters });
    await lettersPanel();
    expect(outside.mail.useLetters).toHaveBeenLastCalledWith(null);
  });

  it("one the address names opens with the page, marked read if it was unread (a screen's Mail widget links there)", async () => {
    const app = openApp(`${MAIL_PATH}?letter=letter-2`, manager, { topBar: twoUnread, letters: mailLetters });
    await lettersPanel();
    expect(letterShown("The text of letter 2.")).toBe(true);
    expect(letterShown("The text of letter 3.")).toBe(false);
    expect(app.mail.open).toHaveBeenCalledTimes(1);
    expect(app.mail.open).toHaveBeenCalledWith("letter-2");
  });

  it("the top bar's next job, pressed on Mail, opens the letter it marks read, whatever was open", async () => {
    const { to, search } = letterLink("letter-2" as Id<"letters">);
    const app = openApp(MAIL_PATH, manager, { letters: mailLetters, topBar: { unreadMail: 2, next: { path: to, search, job: "Letter 2", place: "Mail" } } });
    await lettersPanel();
    await userEvent.click(letterButton("Letter 1"));
    await userEvent.click(within(screen.getByRole("banner")).getByRole("link", { name: /Letter 2/ }));
    expect(app.mail.open).toHaveBeenCalledWith("letter-2");
    expect(letterShown("The text of letter 2.")).toBe(true);
    // The address still names letter 2, and another can be opened over it.
    await userEvent.click(letterButton("Letter 1"));
    expect(letterShown("The text of letter 1.")).toBe(true);
  });

  it("one the address names that is already read is opened without asking anything", async () => {
    const app = openApp(`${MAIL_PATH}?letter=letter-1`, manager, { topBar: twoUnread, letters: mailLetters });
    await lettersPanel();
    expect(letterShown("The text of letter 1.")).toBe(true);
    expect(app.mail.open).not.toHaveBeenCalled();
  });

  it("opening an unread one shows its text and marks it read; opening a read one asks nothing", async () => {
    const app = openApp(MAIL_PATH, manager, { topBar: twoUnread, letters: mailLetters });
    await lettersPanel();
    expect(letterShown("The text of letter 3.")).toBe(false);
    expect(letterShown(noLetterOpenWords)).toBe(true);

    await userEvent.click(letterButton("Letter 3"));
    expect(letterShown("The text of letter 3.")).toBe(true);
    expect(letterButton("Letter 3").getAttribute("aria-current")).toBe("true");
    expect(app.mail.open).toHaveBeenCalledWith("letter-3");

    await userEvent.click(letterButton("Letter 1"));
    expect(letterShown("The text of letter 1.")).toBe(true);
    expect(letterShown("The text of letter 3.")).toBe(false);
    expect(letterButton("Letter 3").getAttribute("aria-current")).toBeNull();
    expect(app.mail.open).toHaveBeenCalledTimes(1);
  });

  it("the open one is beside the list, its plate saying who it's from, its subject over its text", async () => {
    openApp(MAIL_PATH, manager, { letters: mailLetters });
    await lettersPanel();
    await userEvent.click(letterButton("Letter 3"));
    const open = screen.getByRole("region", { name: new RegExp(`^${letterKindWords.commissioner}:\\s*${fromWords(mailLetters.find(({ subject }) => subject === "Letter 3")!.sender)}$`) });
    expect(within(open).getByRole("heading", { level: 3 }).textContent).toBe("Letter 3");
    expect(within(open).getByText("The text of letter 3.")).toBeTruthy();
    expect(within(open).getByText("Tue 13 Oct, 1pm")).toBeTruthy();
  });

  it("each row carries its letter's kind; one filed before letters held a kind, the kind's placeholder (#1030)", async () => {
    openApp(MAIL_PATH, manager, { letters: mailLetters });
    await lettersPanel();
    expect(within(letterButton("Letter 3")).getByText(letterKindWords.commissioner)).toBeTruthy();
    expect(within(letterButton("Letter 2")).getByText(letterKindWords.trade)).toBeTruthy();
    expect(within(letterButton("Letter 1")).getByRole("img", { name: kindPlaceholderLabel })).toBeTruthy();
    expect(letterButton("Letter 1").textContent).toBe(`${leagueSenderWords}Letter 1${letterTime(mailLetter(1, true).at)}`);

    await userEvent.click(letterButton("Letter 1"));
    expect(screen.getByRole("region", { name: fromWords({ by: "league" }) })).toBeTruthy();
  });

  it("the open one ends with its one link, to where it shows; a league's settings for everyone in it (S16.2, S16.10, S03.12)", async () => {
    const rules = { to: "settings", leagueId: league.leagueId } as const;
    const letters = [mailLetter(3, true, null, "trade", { to: "trades" }), mailLetter(2, true, null, "commissioner", rules), mailLetter(1, true)];
    openApp(MAIL_PATH, manager, { letters });
    await lettersPanel();
    const openOne = async (subject: string) => {
      await userEvent.click(letterButton(subject));
      return screen.getByRole("article");
    };

    const trade = within(await openOne("Letter 3")).getByRole("link", { name: `${letterLinkWords.trades} ${foldedGlyph}` });
    expect(trade.getAttribute("href")).toBe(TRADES_PATH);
    expect(within(await openOne("Letter 1")).queryByRole("link")).toBeNull();
    for (const reader of [manager, commissioner]) {
      cleanup();
      openApp(MAIL_PATH, reader, { letters });
      await lettersPanel();
      const settings = within(await openOne("Letter 2")).getByRole("link", { name: `${letterLinkWords.settings} ${foldedGlyph}` });
      expect(settings.getAttribute("href")).toBe(settingsPath(league.leagueId));
    }
    cleanup();

    openApp(MAIL_PATH, newcomer, { letters });
    await lettersPanel();
    expect(within(await openOne("Letter 2")).queryByRole("link")).toBeNull();
  });

  it("with none, says so", async () => {
    openApp(MAIL_PATH, manager);
    expect(await screen.findByText(noLettersWords)).toBeTruthy();
  });

  it("while they load, says that", async () => {
    openApp(MAIL_PATH, manager, { mailLoading: true });
    expect((await screen.findByRole("status")).textContent).toBe(loadingWords);
  });

  it("S16.1: Older, at the letters' foot while a page lies under them, opens it; with none, it isn't there", async () => {
    const older = vi.fn();
    openApp(MAIL_PATH, manager, { letters: mailLetters, olderLetters: older });
    await userEvent.click(within(await lettersPanel()).getByRole("button", { name: olderLettersWords }));
    expect(older).toHaveBeenCalledOnce();
    cleanup();
    openApp(MAIL_PATH, manager, { letters: mailLetters });
    expect(within(await lettersPanel()).queryByRole("button", { name: olderLettersWords })).toBeNull();
  });
});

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
    const lineup = { set: true, flagged: [flagged(1, "Saka", "doubtful"), flagged(2, "Watkins", "out")] };
    const app = openApp(MAIL_PATH, manager, { letters: [mailLetter(3, false), offer], home: { leagueHome: { ...quietHome, yours: { ...quietYours, lineup } } } });
    await lettersPanel();
    // Its own small read, never the whole of league home.
    expect(app.home.useLeagueHome).not.toHaveBeenCalled();
    await userEvent.click(tab(mailTabWords(2, 3).needsYou));
    const rows = within(await lettersPanel()).getAllByRole("link").map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringMatching(new RegExp(`^${doubtKindWords}.*${starterNeedsYouWords("Saka", "doubtful")}$`)),
      expect.stringMatching(new RegExp(`^${doubtKindWords}.*${starterNeedsYouWords("Watkins", "out")}$`)),
    ]);
    expect(letterButton("Letter 2")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Letter 3/ })).toBeNull();

    await userEvent.click(screen.getByRole("link", { name: new RegExp(starterNeedsYouWords("Saka", "doubtful")) }));
    expect(app.path()).toBe(MY_TEAM_PATH);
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

describe("who reads the letters (#211)", () => {
  it("another screen never asks for them, so a letter filed doesn't re-send them all to it", async () => {
    const app = openApp(LEAGUES_PATH, manager, { topBar: twoUnread, letters: mailLetters });
    expect(await yourLeaguesHeading()).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mail, 2 unread" })).toBeTruthy();
    expect(app.mail.useLetters).not.toHaveBeenCalled();
  });

  it("Mail asks for them", async () => {
    const app = openApp(MAIL_PATH, manager, { topBar: twoUnread, letters: mailLetters });
    await lettersPanel();
    expect(app.mail.useLetters).toHaveBeenCalled();
  });
});

describe("the unread count", () => {
  it("is the same on Mail's plate and in the menu", async () => {
    openApp(MAIL_PATH, manager, { topBar: twoUnread, letters: mailLetters });
    await lettersPanel();
    expect(tab(mailTabWords(2, 0).unread)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mail, 2 unread" })).toBeTruthy();
  });

  it("sits on the title plate beside the heading, not in it", async () => {
    openApp(MAIL_PATH, manager, { topBar: twoUnread, letters: mailLetters });
    const title = await screen.findByRole("heading", { level: 1, name: MAIL_TITLE });
    expect(screen.getByRole("region", { name: MAIL_TITLE })).toBeTruthy();
    expect(title.parentElement?.contains(tab(mailTabWords(2, 0).unread))).toBe(true);
    expect(title.textContent).toBe(MAIL_TITLE);
  });

  it(`past ${UNREAD_COUNTED}, shows ${UNREAD_COUNTED}+`, async () => {
    const unread = Array.from({ length: UNREAD_COUNTED + 1 }, (_, index) => mailLetter(index + 1, false));
    openApp(MAIL_PATH, manager, { topBar: { unreadMail: UNREAD_COUNTED + 1, next: null }, letters: unread });
    await lettersPanel();
    expect(tab(`Unread (${UNREAD_COUNTED}+)`)).toBeTruthy();
    expect(screen.getByRole("link", { name: `Mail, ${UNREAD_COUNTED}+ unread` })).toBeTruthy();
  });
});

describe("someone in no league, as a manager removed from their last one is (spec/13)", () => {
  it("sees Mail and its count on the top bar, opens it, and reads a letter", async () => {
    const app = openApp(LEAGUES_PATH, newcomer, { topBar: twoUnread, letters: mailLetters });
    await userEvent.click(await screen.findByRole("link", { name: "Mail, 2 unread" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Mail" })).toBeTruthy();
    expect(app.path()).toBe(MAIL_PATH);
    const main = screen.getByRole("navigation", { name: mainMenuLabel });
    expect(within(main).getAllByRole("link").map((tab) => tab.textContent)).toEqual([LEAGUES_TITLE, `${MAIL_TITLE} ${unreadFigure(twoUnread.unreadMail)}`]);
    await userEvent.click(letterButton("Letter 3"));
    expect(letterShown("The text of letter 3.")).toBe(true);
    expect(app.mail.open).toHaveBeenCalledWith("letter-3");
  });

  it("opening Mail's address stays on Mail, and the top bar goes back to their leagues", async () => {
    const app = openApp(MAIL_PATH, newcomer, { topBar: twoUnread, letters: mailLetters });
    expect(await screen.findByRole("heading", { level: 1, name: "Mail" })).toBeTruthy();
    expect(app.path()).toBe(MAIL_PATH);

    await userEvent.click(screen.getByRole("link", { name: LEAGUES_TITLE }));
    expect(await yourLeaguesHeading()).toBeTruthy();
    expect(app.path()).toBe(LEAGUES_PATH);
  });
});
