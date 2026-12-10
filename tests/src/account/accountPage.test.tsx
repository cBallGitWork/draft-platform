// A manager's Account page (spec/25): reached from the top bar beside Sign out (S25.1), where he
// changes his one display name (S25.2); the server's refusals (S25.3) show as it words them; and he
// switches the on the clock and waiver results emails off or on (S25.4); and he deletes his account
// after two are you sures (S25.8), unless he still runs a league (S25.10).

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { displayNameRefusals } from "../../../convex/signIn/displayNameWords";
import { ACCOUNT_PATH } from "../../../src/account/paths";
import type { SwitchableEmail } from "../../../convex/signIn/emailSwitches";
import { deleteAccountRefusals } from "../../../convex/signIn/accountWords";
import { emailChangeRefusals } from "../../../convex/signIn/emailChangeWords";
import { EMAIL_CHANGE_PARAM } from "../../../convex/signIn/nextPath";
import {
  ACCOUNT_TITLE,
  accountLinkWords,
  changeEmailWords,
  deleteAccountWords,
  emailChangedWords,
  displayNameLabel,
  emailSwitchWords,
  emailsTitle,
  linkSentWords,
  nameSavedWords,
  newEmailLabel,
  saveNameWords,
  sendLinkWords,
  switchFailedWords,
} from "../../../src/account/words";
import { TABLE_PATH } from "../../../src/frame/menu";
import { signOutWords } from "../../../src/frame/words";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { manager, newcomer, openApp } from "../../support/src/shell.harness";

const nameBox = () => screen.getByRole("textbox", { name: displayNameLabel });

describe("S25.1: the Account page, from the top bar beside Sign out", () => {
  it("a manager's top bar has Account just before Sign out, and it opens the page", async () => {
    const app = openApp(TABLE_PATH, manager);
    const account = await screen.findByRole("link", { name: accountLinkWords });
    expect(account.nextElementSibling).toBe(screen.getByRole("button", { name: signOutWords }));
    await userEvent.click(account);
    expect(app.path()).toBe(ACCOUNT_PATH);
    expect(screen.getByRole("heading", { level: 1, name: ACCOUNT_TITLE })).toBeTruthy();
  });

  it("someone in no league has it too", async () => {
    const app = openApp(LEAGUES_PATH, newcomer);
    await userEvent.click(await screen.findByRole("link", { name: accountLinkWords }));
    expect(app.path()).toBe(ACCOUNT_PATH);
  });
});

describe("S25.2: he changes his one display name there", () => {
  it("the box holds his name, and Save sends what he typed and says it's saved", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    expect((await screen.findByRole("textbox", { name: displayNameLabel }) as HTMLInputElement).value).toBe(manager.displayName);
    await userEvent.clear(nameBox());
    await userEvent.type(nameBox(), "Gaffer");
    await userEvent.click(screen.getByRole("button", { name: saveNameWords }));
    expect(app.auth.changeDisplayName).toHaveBeenCalledWith("Gaffer");
    expect(screen.getByText(nameSavedWords).getAttribute("role")).toBe("status");
  });

  it("S25.3: a name the server refuses says why, and nothing is said saved", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    app.auth.changeDisplayName.mockResolvedValue(displayNameRefusals.taken("bob"));
    await userEvent.clear(await screen.findByRole("textbox", { name: displayNameLabel }));
    await userEvent.type(nameBox(), "bob");
    await userEvent.click(screen.getByRole("button", { name: saveNameWords }));
    expect(await screen.findByText(displayNameRefusals.taken("bob"))).toBeTruthy();
    expect(screen.queryByText(nameSavedWords)).toBeNull();
  });
});

describe("S25.4: a switch each for on the clock and waiver results", () => {
  const tick = (kind: SwitchableEmail) => screen.getByRole("checkbox", { name: emailSwitchWords[kind] }) as HTMLInputElement;
  const ticks = () => [tick("onTheClock").checked, tick("waiverResults").checked];

  it("both are ticked to start, and unticking one switches that email off", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    await screen.findByRole("group", { name: emailsTitle });
    expect(ticks()).toEqual([true, true]);
    await userEvent.click(tick("onTheClock"));
    expect(app.auth.switchEmail).toHaveBeenCalledWith("onTheClock", false);
    expect(ticks()).toEqual([false, true]);
  });

  it("one he switched off shows unticked, and ticking it switches it back on", async () => {
    const app = openApp(ACCOUNT_PATH, { ...manager, emailsOff: ["waiverResults"] });
    await screen.findByRole("group", { name: emailsTitle });
    expect(ticks()).toEqual([true, false]);
    await userEvent.click(tick("waiverResults"));
    expect(app.auth.switchEmail).toHaveBeenCalledWith("waiverResults", true);
    expect(ticks()).toEqual([true, true]);
  });

  it("a switch that fails says so and stays as it was", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    app.auth.switchEmail.mockResolvedValue(switchFailedWords);
    await screen.findByRole("group", { name: emailsTitle });
    await userEvent.click(tick("onTheClock"));
    expect(await screen.findByText(switchFailedWords)).toBeTruthy();
    expect(ticks()).toEqual([true, true]);
  });
});

describe("S25.5: he changes his email there, a link going to the new one (S25.6)", () => {
  const asksFor = async (email: string) => {
    await userEvent.click(await screen.findByRole("button", { name: changeEmailWords }));
    await userEvent.type(screen.getByLabelText(newEmailLabel), email);
    await userEvent.click(screen.getByRole("button", { name: sendLinkWords }));
  };

  it("S25.5 S25.6 his email shows, and Send link asks for the address he typed and says where the link went", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    expect(await screen.findByText(manager.email)).toBeTruthy();
    await asksFor("new@example.com");
    expect(app.auth.changeEmail).toHaveBeenCalledWith("new@example.com");
    expect(screen.getByText(linkSentWords("new@example.com")).getAttribute("role")).toBe("status");
  });

  it("S25.6 an address the server refuses says why, and no link is said sent", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    app.auth.changeEmail.mockResolvedValue(emailChangeRefusals.taken);
    await asksFor("taken@example.com");
    expect(await screen.findByText(emailChangeRefusals.taken)).toBeTruthy();
    expect(screen.queryByText(linkSentWords("taken@example.com"))).toBeNull();
  });
});

describe("S25.6: the emailed link opens the Account page, which makes the change", () => {
  const fromLink = `${ACCOUNT_PATH}?${EMAIL_CHANGE_PARAM}=the-token`;

  it("S25.6 S25.7 opening the link sends its token once, says the email changed and takes the token out of the address", async () => {
    const app = openApp(fromLink, manager);
    expect((await screen.findByText(emailChangedWords)).getAttribute("role")).toBe("status");
    expect(app.auth.confirmEmailChange.mock.calls).toEqual([["the-token"]]);
    expect(app.path()).toBe(ACCOUNT_PATH);
    expect(app.search()).toBe("");
  });

  it("S25.6 an old, used or replaced link says why, and nothing is said changed", async () => {
    const app = openApp(fromLink, manager);
    app.auth.confirmEmailChange.mockResolvedValue(emailChangeRefusals.linkEnded);
    expect(await screen.findByText(emailChangeRefusals.linkEnded)).toBeTruthy();
    expect(screen.queryByText(emailChangedWords)).toBeNull();
    expect(app.search()).toBe("");
  });

  it("S25.6 the page opened without a link changes nothing", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    await screen.findByText(manager.email);
    expect(app.auth.confirmEmailChange).not.toHaveBeenCalled();
  });
});

describe("S25.8: deleting the account takes two are you sures, then signs him out at once", () => {
  const press = (name: string) => userEvent.click(screen.getByRole("button", { name }));
  const openDelete = async () => userEvent.click(await screen.findByRole("button", { name: deleteAccountWords.open }));

  it("Yes, then Delete it, deletes the account and signs him out", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    await openDelete();
    expect(screen.getByText(deleteAccountWords.first.question)).toBeTruthy();
    await press(deleteAccountWords.first.yes);
    expect(app.auth.deleteAccount).not.toHaveBeenCalled();
    expect(screen.getByText(deleteAccountWords.second.question)).toBeTruthy();
    await press(deleteAccountWords.second.yes);
    expect(app.auth.deleteAccount).toHaveBeenCalledTimes(1);
    expect(app.auth.signOut).toHaveBeenCalledTimes(1);
  });

  it("No at the first leaves the account", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    await openDelete();
    await press(deleteAccountWords.first.no);
    expect(screen.queryByText(deleteAccountWords.first.question)).toBeNull();
    expect(screen.getByRole("button", { name: deleteAccountWords.open })).toBeTruthy();
    expect(app.auth.deleteAccount).not.toHaveBeenCalled();
  });

  it("Keep it at the second leaves the account", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    await openDelete();
    await press(deleteAccountWords.first.yes);
    await press(deleteAccountWords.second.no);
    expect(screen.queryByText(deleteAccountWords.second.question)).toBeNull();
    expect(app.auth.deleteAccount).not.toHaveBeenCalled();
    expect(app.auth.signOut).not.toHaveBeenCalled();
  });
});

describe("S25.10: a delete refused while he runs a league", () => {
  it("shows the refusal naming his leagues, and he stays signed in", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    const refusal = deleteAccountRefusals.stillRunning(["Pro League", "Mini Beta"]);
    app.auth.deleteAccount.mockResolvedValue(refusal);
    await userEvent.click(await screen.findByRole("button", { name: deleteAccountWords.open }));
    await userEvent.click(screen.getByRole("button", { name: deleteAccountWords.first.yes }));
    await userEvent.click(screen.getByRole("button", { name: deleteAccountWords.second.yes }));
    expect(await screen.findByText(refusal)).toBeTruthy();
    expect(app.auth.signOut).not.toHaveBeenCalled();
  });
});
