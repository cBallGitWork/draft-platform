// League home's Mail panel, top of the left column (spec/12 S12.15; spec/16 S16.3, S16.7): All |
// Needs you | Unread as Mail has them, open on Needs you. The rest of the board is board.test.tsx's.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { FlaggedStarter } from "../../../convex/home/yourGameweek";
import type { LetterSummary } from "../../../convex/mail/mail";
import { MAIL_PATH, MY_TEAM_PATH } from "../../../src/frame/menu";
import { leagueSenderWords, letterKindWords, senderWords } from "../../../src/mail/words";
import { loadingWords, MAIL_TITLE } from "../../../src/home/words";
import { mailLoadingWords } from "../../../src/myTeam/squad/words";
import { allWords, needsYouCountWords, needsYouWords, noUnreadWords, nothingNeedsYouWords, starterNeedsYouWords, unreadCountWords } from "../../../src/shared/words";
import { quietYours } from "../../support/src/home.harness";
import { withHome } from "../../support/src/homeScreen.harness";
import { mailLetter } from "../../support/src/mailScreen.harness";
import { manager, panel } from "../../support/src/shell.harness";

describe("Mail", () => {
  const letter: LetterSummary = { ...mailLetter(1, false), subject: "Draft night", body: "Friday at eight." };
  const offer: LetterSummary = { ...mailLetter(2, false, null, "trade"), subject: "Trade offer: Rice for Palmer", needsYou: true };
  const flagged = (playerCode: number, name: string, availability: FlaggedStarter["availability"]) => ({ playerCode, name, availability, kickoff: null });
  const lineup = { gameweek: 1, set: true, starting: 11, flagged: [flagged(1, "Saka", "doubtful"), flagged(2, "Watkins", "out")], lastKickoff: null };
  /** A starter's row: who says it and its kind, then the words. */
  const starterRow = (name: string, availability: FlaggedStarter["availability"]) => expect.stringMatching(new RegExp(`^${leagueSenderWords}.*${letterKindWords.lineup}.*${starterNeedsYouWords(name, availability)}`));
  const needsYouTab = (mail: HTMLElement) => within(mail).getByRole("radio", { name: new RegExp(`^${needsYouWords}`) }) as HTMLInputElement;

  it("S12.15 S16.7: opens on Needs you: each doubtful or out starter, opening Tactics, then each letter waiting on you, opening Mail", async () => {
    const app = withHome({ yours: { ...quietYours, lineup } }, { mail: { letters: [letter], unreadLetters: [letter, offer], unread: 2, needsYou: [offer], cameToNothing: [] } });
    const mail = await panel(MAIL_TITLE);
    expect(needsYouTab(mail).checked).toBe(true);
    expect(needsYouTab(mail).labels?.[0].textContent).toBe(needsYouCountWords(3));
    const rows = within(mail).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual([starterRow("Saka", "doubtful"), starterRow("Watkins", "out"), expect.stringContaining(offer.subject)]);
    expect(within(mail).queryByText(letter.subject)).toBeNull();

    await userEvent.click(within(mail).getByRole("link", { name: new RegExp(starterNeedsYouWords("Saka", "doubtful")) }));
    expect(app.path()).toBe(MY_TEAM_PATH);
  });

  it("S16.3: a letter waiting on you opens in Mail, and All lists the newest letters", async () => {
    const app = withHome({}, { mail: { letters: [letter], unreadLetters: [letter, offer], unread: 2, needsYou: [offer], cameToNothing: [] } });
    const mail = await panel(MAIL_TITLE);
    await userEvent.click(within(mail).getByRole("radio", { name: allWords }));
    expect(within(mail).queryByText(offer.subject)).toBeNull();
    await userEvent.click(within(mail).getByRole("link", { name: /Draft night/ }));
    expect(app.path()).toBe(MAIL_PATH);
  });

  it("a letter's row says who sent it, its kind and its subject, never its text", async () => {
    withHome({}, { mail: { letters: [], unreadLetters: [offer], unread: 1, needsYou: [offer], cameToNothing: [] } });
    const [row] = within(await panel(MAIL_TITLE)).getAllByRole("listitem");
    expect(within(row).getByText(senderWords(offer.sender))).toBeTruthy();
    expect(within(row).getByText(letterKindWords.trade)).toBeTruthy();
    expect(within(row).getByText(offer.subject, { exact: false })).toBeTruthy();
    expect(row.textContent).not.toContain(offer.body);
  });

  it("S16.3: Home's Mail splits All | Needs you | Unread, Unread listing only the unread letters", async () => {
    const read: LetterSummary = { ...mailLetter(3, true), subject: "Waivers ran" };
    withHome({}, { mail: { letters: [letter, read], unreadLetters: [letter], unread: 1, needsYou: [], cameToNothing: [] } });
    const mail = await panel(MAIL_TITLE);
    const labels = within(mail).getAllByRole("radio").map((radio) => (radio as HTMLInputElement).labels?.[0].textContent);
    expect(labels).toEqual([allWords, needsYouCountWords(0), unreadCountWords(1)]);
    await userEvent.click(within(mail).getByRole("radio", { name: unreadCountWords(1) }));
    expect(within(mail).getByText(letter.subject)).toBeTruthy();
    expect(within(mail).queryByText(read.subject)).toBeNull();
  });

  it("S16.3: Unread lists the unread letters older than the newest few", async () => {
    const newest = [5, 4, 3].map((number) => mailLetter(number, true));
    withHome({}, { mail: { letters: newest, unreadLetters: [letter], unread: 1, needsYou: [], cameToNothing: [] } });
    const mail = await panel(MAIL_TITLE);
    await userEvent.click(within(mail).getByRole("radio", { name: unreadCountWords(1) }));
    expect(within(mail).getAllByRole("listitem")).toHaveLength(1);
    expect(within(mail).getByText(letter.subject)).toBeTruthy();
  });

  it("S16.3: Unread with nothing unread says so", async () => {
    withHome({}, { mail: { letters: [{ ...letter, read: true }], unreadLetters: [], unread: 0, needsYou: [], cameToNothing: [] } });
    const mail = await panel(MAIL_TITLE);
    await userEvent.click(within(mail).getByRole("radio", { name: unreadCountWords(0) }));
    expect(within(mail).getByText(noUnreadWords)).toBeTruthy();
  });

  it("S12.15: with nothing waiting, Needs you says so", async () => {
    withHome({}, { mail: { letters: [letter], unreadLetters: [letter], unread: 1, needsYou: [], cameToNothing: [] } });
    const mail = await panel(MAIL_TITLE);
    expect(needsYouTab(mail).labels?.[0].textContent).toBe(needsYouCountWords(0));
    expect(within(mail).getByText(nothingNeedsYouWords)).toBeTruthy();
  });

  describe("letters saying a bid failed or an offer closed (S16.27)", () => {
    const failed: LetterSummary = { ...mailLetter(4, false, null, "waivers"), subject: "Your bid for Pino failed" };
    const closed: LetterSummary = { ...mailLetter(3, false, null, "trade"), subject: "Offer closed: Delap for Jackson" };

    it("S16.27: with nothing waiting, Needs you counts none and says nothing needs you, then lists them", async () => {
      const app = withHome({}, { mail: { letters: [letter], unreadLetters: [letter], unread: 3, needsYou: [], cameToNothing: [failed, closed] } });
      const mail = await panel(MAIL_TITLE);
      expect(within(mail).getAllByRole("listitem").map((row) => row.textContent)).toEqual([expect.stringContaining(failed.subject), expect.stringContaining(closed.subject)]);
      expect(needsYouTab(mail).labels?.[0].textContent).toBe(needsYouCountWords(0));
      const says = within(mail).getByText(nothingNeedsYouWords);
      expect(says.compareDocumentPosition(within(mail).getByText(failed.subject, { exact: false })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      await userEvent.click(within(mail).getByRole("link", { name: new RegExp(failed.subject) }));
      expect(app.path()).toBe(MAIL_PATH);
    });

    it("S16.27: they stand under what waits on you, which alone is counted", async () => {
      withHome({ yours: { ...quietYours, lineup } }, { mail: { letters: [letter], unreadLetters: [letter], unread: 3, needsYou: [offer], cameToNothing: [failed] } });
      const mail = await panel(MAIL_TITLE);
      expect(within(mail).getAllByRole("listitem").map((row) => row.textContent)).toEqual([
        starterRow("Saka", "doubtful"),
        starterRow("Watkins", "out"),
        expect.stringContaining(offer.subject),
        expect.stringContaining(failed.subject),
      ]);
      expect(needsYouTab(mail).labels?.[0].textContent).toBe(needsYouCountWords(3));
    });
  });

  describe("while the letters load", () => {
    it("S12.15: Needs you says they are loading, not that nothing waits", async () => {
      const app = withHome({});
      app.home.useLatestMail.mockReturnValue(undefined);
      const mail = await panel(MAIL_TITLE);
      expect(within(mail).getByText(mailLoadingWords)).toBeTruthy();
      expect(within(mail).queryByText(nothingNeedsYouWords)).toBeNull();
    });

    it("S16.7: Needs you still lists the doubtful and out starters", async () => {
      const app = withHome({ yours: { ...quietYours, lineup } });
      app.home.useLatestMail.mockReturnValue(undefined);
      const rows = within(await panel(MAIL_TITLE)).getAllByRole("listitem");
      expect(rows.map((row) => row.textContent)).toEqual([starterRow("Saka", "doubtful"), starterRow("Watkins", "out")]);
    });
  });

  it("keeps the board up, and All chosen, while the next minute's league home loads (#1534)", async () => {
    const app = withHome({}, { mail: { letters: [letter], unreadLetters: [letter], unread: 1, needsYou: [], cameToNothing: [] } });
    await userEvent.click(within(await panel(MAIL_TITLE)).getByRole("radio", { name: allWords }));

    app.home.useLeagueHome.mockReturnValue(undefined);
    app.becomes({ ...manager });
    await waitFor(() => expect(app.home.useLeagueHome).toHaveLastReturnedWith(undefined));

    expect(screen.queryByText(loadingWords)).toBeNull();
    expect((within(await panel(MAIL_TITLE)).getByRole("radio", { name: allWords }) as HTMLInputElement).checked).toBe(true);
  });
});
