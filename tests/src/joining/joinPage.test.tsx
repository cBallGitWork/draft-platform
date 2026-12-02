// A league's invite link, opened (#73 story 3; spec/02, spec/13 Joining): signed out it goes
// through sign-in and back; signed in it asks to join and shows the request waiting.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { joinPath, linkOffWords } from "../../../convex/joining/joiningShared";
import { SIGN_IN_PATH } from "../../../src/signIn/paths";
import { signInWords } from "../../../src/signIn/words";
import { LINK_REPLY, newcomer, openApp, visitor } from "../../support/src/shell.harness";
import { LEAGUE_NAME } from "../../support/convex/leagues.harness";
import type { JoinPageData } from "../../../src/joining/seam";
import { joinPageWords, signInToJoinWords } from "../../../src/joining/words";
import { noCommissionerWords } from "../../../src/leagues/words";

const TOKEN = "the-token";
const SHOWN = { leagueName: LEAGUE_NAME, commissionerEmail: "sam@example.com", teams: 3, maxTeams: 8 };
const openLink = (joinPage: JoinPageData, session = newcomer) => openApp(joinPath(TOKEN), session, { joining: { joinPage } });

describe("a signed-out visitor opening the invite link", () => {
  it("is sent to sign in, which says the link brings them back to ask to join", async () => {
    const app = openLink({ ...SHOWN, standing: "mayAsk" }, visitor);
    expect(await screen.findByText(signInToJoinWords)).toBeTruthy();
    expect(app.path()).toBe(SIGN_IN_PATH);
    expect(new URLSearchParams(app.search()).get("join")).toBe(TOKEN);
  });

  it("asks for a sign-in link that leads back to the invite link, and is told the reply", async () => {
    const app = openLink({ ...SHOWN, standing: "mayAsk" }, visitor);
    await userEvent.type(await screen.findByRole("textbox", { name: signInWords.emailLabel }), "ann@example.com");
    await userEvent.click(screen.getByRole("button", { name: signInWords.send }));

    expect((await screen.findByRole("status")).textContent).toBe(LINK_REPLY);
    expect(app.joining.signInToJoin).toHaveBeenCalledWith(TOKEN, "ann@example.com");
    expect(app.auth.requestSignInLink).not.toHaveBeenCalled();
  });

  it("once signed in, is back at the invite link", async () => {
    const app = openLink({ ...SHOWN, standing: "mayAsk" }, visitor);
    await screen.findByText(signInToJoinWords);
    app.becomes(newcomer);
    expect(await screen.findByRole("button", { name: joinPageWords.ask })).toBeTruthy();
    expect(app.path()).toBe(joinPath(TOKEN));
  });
});

it("a visitor opening the plain sign-in page sees no word of joining", async () => {
  openApp(SIGN_IN_PATH, visitor);
  await screen.findByRole("textbox", { name: signInWords.emailLabel });
  expect(screen.queryByText(signInToJoinWords)).toBeNull();
});

describe("someone signed in opening the invite link", () => {
  it("sees the league, who runs it and how full it is, beside how joining goes, and asks to join (#1497)", async () => {
    const app = openLink({ ...SHOWN, standing: "mayAsk" });
    expect(await screen.findByRole("heading", { level: 1, name: joinPageWords.title })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: LEAGUE_NAME })).toBeTruthy();
    const facts = [...document.querySelectorAll("dt")].map((term) => [term.textContent, term.nextElementSibling?.textContent]);
    expect(facts).toEqual([
      [joinPageWords.commissioner, "sam@example.com"],
      [joinPageWords.teams, "3 of 8 teams"],
    ]);
    expect(screen.getByRole("region", { name: joinPageWords.joiningTitle }).textContent).toContain(joinPageWords.joining);
    await userEvent.click(screen.getByRole("button", { name: joinPageWords.ask }));
    expect(app.joining.askToJoin).toHaveBeenCalledWith(TOKEN);
  });

  it("S01.1: a league made with no commissioner says so, never a blank row (#2725)", async () => {
    openLink({ ...SHOWN, commissionerEmail: null, standing: "mayAsk" });
    const term = await screen.findByText(joinPageWords.commissioner, { selector: "dt" });
    expect(term.nextElementSibling?.textContent).toBe(noCommissionerWords);
  });

  it("is told why asking was refused", async () => {
    const app = openLink({ ...SHOWN, standing: "mayAsk" });
    app.joining.askToJoin.mockResolvedValue(linkOffWords);
    await userEvent.click(await screen.findByRole("button", { name: joinPageWords.ask }));
    expect((await screen.findByRole("alert")).textContent).toBe(linkOffWords);
  });

  it("having asked, sees the request waiting for the commissioner", async () => {
    openLink({ ...SHOWN, standing: "waiting" });
    expect((await screen.findByRole("status")).textContent).toBe(joinPageWords.waiting(LEAGUE_NAME));
    expect(screen.queryByRole("button", { name: joinPageWords.ask })).toBeNull();
  });

  it("having asked, hears the request is waiting: the status line was in the page, empty, before asking (#631)", async () => {
    const served: { joinPage: JoinPageData } = { joinPage: { ...SHOWN, standing: "mayAsk" } };
    const app = openApp(joinPath(TOKEN), newcomer, { joining: served });
    await screen.findByRole("button", { name: joinPageWords.ask });
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("");

    app.joining.askToJoin.mockImplementation(async () => {
      served.joinPage = { ...SHOWN, standing: "waiting" };
      return null;
    });
    await userEvent.click(screen.getByRole("button", { name: joinPageWords.ask }));
    app.becomes(newcomer); // drawn again, as the server's new answer would
    expect(await screen.findByText(joinPageWords.waiting(LEAGUE_NAME))).toBe(status);
  });

  it("already in the league, is told their team", async () => {
    openLink({ ...SHOWN, standing: "inLeague", teamName: "Team 3" });
    expect(await screen.findByText(joinPageWords.inLeague(LEAGUE_NAME,"Team 3"))).toBeTruthy();
  });

  it("once it was replaced or switched off, is told it no longer works", async () => {
    openLink(null);
    expect(await screen.findByText(linkOffWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: joinPageWords.ask })).toBeNull();
  });

  it("on the sign-in page with the invite link's token, is sent back to the invite link", async () => {
    const app = openApp(`${SIGN_IN_PATH}?join=${TOKEN}`, newcomer, { joining: { joinPage: { ...SHOWN, standing: "mayAsk" } } });
    expect(await screen.findByRole("button", { name: joinPageWords.ask })).toBeTruthy();
    expect(app.path()).toBe(joinPath(TOKEN));
  });
});

describe("while the server answers", () => {
  it("says the link is loading, to screen readers too", async () => {
    openApp(joinPath(TOKEN), newcomer, { joining: {} });
    await screen.findByRole("heading", { level: 1, name: joinPageWords.title });
    expect(screen.getByRole("status").textContent).toBe(joinPageWords.loading);
  });
});
