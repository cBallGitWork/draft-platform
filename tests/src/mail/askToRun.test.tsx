// Asking to be commissioner from Mail (spec/01 S01.2, S01.3, S01.7, S01.8; #2661, #3175): a
// commissioner's letter in a league with none ends in the ask, and once asked says so; while
// another's vote runs it says that, and the letter asking for a vote has For and Against.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MAIL_PATH } from "../../../src/frame/menu";
import { askToRunWords, askedToRunWords, voteRunningWords } from "../../../src/shared/words";
import { askVoteWords, votedWords } from "../../../src/mail/words";
import { league, manager, openApp } from "../../support/src/shell.harness";
import { letterButton, lettersPanel, mailLetter } from "../../support/src/mailScreen.harness";

const offering = (asked: boolean, voteRunning = false) => ({ ...mailLetter(1, true, null, "draft"), askToRun: { leagueId: league.leagueId, asked, voteRunning } });
const askingForVote = (mine: "for" | "against" | null) => ({ ...mailLetter(1, true, null, "commissioner"), askVote: { leagueId: league.leagueId, mine } });

describe("a commissioner's letter in a league with none", () => {
  it("S01.2 ends in the ask to be commissioner, which asks for the letter's league (S01.3)", async () => {
    const app = openApp(MAIL_PATH, manager, { letters: [offering(false)] });
    await lettersPanel();
    await userEvent.click(letterButton("Letter 1"));
    await userEvent.click(screen.getByRole("button", { name: askToRunWords }));
    expect(app.mail.askToBeCommissioner).toHaveBeenCalledExactlyOnceWith(league.leagueId);
  });

  it("S01.3 once asked, says so in place of the button", async () => {
    openApp(MAIL_PATH, manager, { letters: [offering(true)] });
    await lettersPanel();
    await userEvent.click(letterButton("Letter 1"));
    expect(screen.getByText(askedToRunWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: askToRunWords })).toBeNull();
  });

  it("S01.3 shows why the ask was refused", async () => {
    const app = openApp(MAIL_PATH, manager, { letters: [offering(false)] });
    app.mail.askToBeCommissioner.mockResolvedValueOnce("This league already has a commissioner.");
    await lettersPanel();
    await userEvent.click(letterButton("Letter 1"));
    await userEvent.click(screen.getByRole("button", { name: askToRunWords }));
    expect((await screen.findByRole("alert")).textContent).toBe("This league already has a commissioner.");
  });

  it("S01.2 a letter that doesn't offer it has no button", async () => {
    openApp(MAIL_PATH, manager, { letters: [mailLetter(1, true, null, "draft")] });
    await lettersPanel();
    await userEvent.click(letterButton("Letter 1"));
    expect(screen.queryByRole("button", { name: askToRunWords })).toBeNull();
  });
});

describe("an ask to be commissioner the league is voting on", () => {
  it("S01.7 while another manager's vote runs, the letter says so with no button", async () => {
    openApp(MAIL_PATH, manager, { letters: [offering(false, true)] });
    await lettersPanel();
    await userEvent.click(letterButton("Letter 1"));
    expect(screen.getByText(voteRunningWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: askToRunWords })).toBeNull();
  });

  it("S01.8 the letter asking for a vote has For and Against, which vote in the letter's league", async () => {
    const app = openApp(MAIL_PATH, manager, { letters: [askingForVote(null)] });
    await lettersPanel();
    await userEvent.click(letterButton("Letter 1"));
    await userEvent.click(screen.getByRole("button", { name: askVoteWords.against }));
    expect(app.mail.voteOnAsk).toHaveBeenCalledExactlyOnceWith(league.leagueId, "against");
  });

  it("S01.8 once voted, the letter shows only the reader's own vote", async () => {
    openApp(MAIL_PATH, manager, { letters: [askingForVote("for")] });
    await lettersPanel();
    await userEvent.click(letterButton("Letter 1"));
    expect(screen.getByText(votedWords("for"))).toBeTruthy();
    expect(screen.getByRole("button", { name: askVoteWords.for }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: askVoteWords.against }).getAttribute("aria-pressed")).toBe("false");
  });

  it("S01.8 a vote the server refuses says why", async () => {
    const app = openApp(MAIL_PATH, manager, { letters: [askingForVote(null)] });
    app.mail.voteOnAsk.mockResolvedValueOnce("There's no commissioner vote on.");
    await lettersPanel();
    await userEvent.click(letterButton("Letter 1"));
    await userEvent.click(screen.getByRole("button", { name: askVoteWords.for }));
    expect((await screen.findByRole("alert")).textContent).toBe("There's no commissioner vote on.");
  });
});
