// A manager's Account page (spec/25): reached from the top bar beside Sign out (S25.1), where he
// changes his one display name (S25.2); the server's refusals (S25.3) show as it words them; and he
// switches the on the clock and waiver results emails off or on (S25.4); and he deletes his account
// after two are you sures (S25.8), unless he still runs a league (S25.10), which the page says
// before he tries.

import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { displayNameRefusals } from "../../../convex/signIn/displayNameWords";
import { ACCOUNT_PATH } from "../../../src/account/paths";
import type { Session } from "../../../src/signIn/seam";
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
  displayNameHint,
  otherEmailsWords,
  youTitle,
  linkSentWords,
  nameSavedWords,
  newEmailLabel,
  saveNameWords,
  sendLinkWords,
  switchFailedWords,
} from "../../../src/account/words";
import { TABLE_PATH } from "../../../src/frame/menu";
import { signOutWords } from "../../../src/frame/words";
import { guideLinkWords } from "../../../src/guide/words";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { adminSeeing, coCommissioned, commissioned, league, manager, managerIn, miniBeta, newcomer, openApp, withNoPart } from "../../support/src/shell.harness";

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

  it("is underlined on Account alone, as the Guide's is on the Guide", async () => {
    openApp(ACCOUNT_PATH, manager);
    const account = await screen.findByRole("link", { name: accountLinkWords });
    const guide = screen.getByRole("link", { name: guideLinkWords });
    expect(account.getAttribute("data-status")).toBe("active");
    expect(guide.getAttribute("data-status")).toBeNull();
    expect([...account.classList]).toEqual(expect.arrayContaining([...guide.classList]));
  });

  it("someone in no league has it too", async () => {
    const app = openApp(LEAGUES_PATH, newcomer);
    await userEvent.click(await screen.findByRole("link", { name: accountLinkWords }));
    expect(app.path()).toBe(ACCOUNT_PATH);
  });
});

describe("the approved picture: You, Emails and Delete account, each a panel of its own", () => {
  it("names the three under the page's title, and says every other email always comes", async () => {
    openApp(ACCOUNT_PATH, manager);
    await screen.findByRole("heading", { level: 1, name: ACCOUNT_TITLE });
    const panels = [youTitle, emailsTitle, deleteAccountWords.title].map((name) => screen.getByRole("region", { name }));
    expect(within(panels[0]).getByRole("textbox", { name: displayNameLabel })).toBeTruthy();
    expect(within(panels[0]).getByText(manager.email)).toBeTruthy();
    expect(within(panels[1]).getByText(otherEmailsWords)).toBeTruthy();
    expect(within(panels[2]).getByRole("button", { name: deleteAccountWords.open })).toBeTruthy();
  });

  it("S25.4: the line under Emails names only emails spec/11 sends, never trade offers, which only reach Mail (#4458)", async () => {
    openApp(ACCOUNT_PATH, manager);
    const emails = await screen.findByRole("region", { name: emailsTitle });
    const line = within(emails).getByText(otherEmailsWords);
    expect(line.textContent).toMatch(/invites/);
    expect(line.textContent).not.toMatch(/trade/i);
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
    expect(screen.queryByText(displayNameHint)).toBeNull();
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
  const tick = (kind: SwitchableEmail) => screen.getByRole("checkbox", { name: `${emailSwitchWords[kind].name} ${emailSwitchWords[kind].what}` }) as HTMLInputElement;
  const ticks = () => [tick("onTheClock").checked, tick("waiverResults").checked];

  it("both are ticked to start, and unticking one switches that email off", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    await screen.findByRole("region", { name: emailsTitle });
    expect(ticks()).toEqual([true, true]);
    await userEvent.click(tick("onTheClock"));
    expect(app.auth.switchEmail).toHaveBeenCalledWith("onTheClock", false);
    expect(ticks()).toEqual([false, true]);
  });

  it("one he switched off shows unticked, and ticking it switches it back on", async () => {
    const app = openApp(ACCOUNT_PATH, { ...manager, emailsOff: ["waiverResults"] });
    await screen.findByRole("region", { name: emailsTitle });
    expect(ticks()).toEqual([true, false]);
    await userEvent.click(tick("waiverResults"));
    expect(app.auth.switchEmail).toHaveBeenCalledWith("waiverResults", true);
    expect(ticks()).toEqual([true, true]);
  });

  it("a switch that fails says so and stays as it was", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    app.auth.switchEmail.mockResolvedValue(switchFailedWords);
    await screen.findByRole("region", { name: emailsTitle });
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

  it("S25.5 Change email opens the box and closes it again, asking for nothing", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    const change = await screen.findByRole("button", { name: changeEmailWords });
    await userEvent.click(change);
    expect(change.getAttribute("aria-expanded")).toBe("true");
    await userEvent.click(change);
    expect(screen.queryByLabelText(newEmailLabel)).toBeNull();
    expect(app.auth.changeEmail).not.toHaveBeenCalled();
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

  it("each question takes the focus as it is asked, and No gives it back to Delete account", async () => {
    openApp(ACCOUNT_PATH, manager);
    await openDelete();
    expect(document.activeElement).toBe(screen.getByRole("alertdialog", { name: deleteAccountWords.first.question }));
    await press(deleteAccountWords.first.yes);
    expect(document.activeElement).toBe(screen.getByRole("alertdialog", { name: deleteAccountWords.second.question }));
    await press(deleteAccountWords.second.no);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: deleteAccountWords.open }));
  });

  it("a double-click on Yes doesn't answer the second question too", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    await openDelete();
    await press(deleteAccountWords.first.yes);
    fireEvent.click(screen.getByRole("button", { name: deleteAccountWords.second.yes }), { detail: 2 });
    expect(app.auth.deleteAccount).not.toHaveBeenCalled();
    expect(screen.getByText(deleteAccountWords.second.question)).toBeTruthy();
  });

  it("No at the first leaves the account", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    await openDelete();
    await press(deleteAccountWords.first.no);
    expect(screen.queryByText(deleteAccountWords.first.question)).toBeNull();
    expect(screen.getByRole("button", { name: deleteAccountWords.open })).toBeTruthy();
    expect(app.auth.deleteAccount).not.toHaveBeenCalled();
  });

  it("Escape is No at either question, and the focus goes back to Delete account", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    for (const answers of [[], [deleteAccountWords.first.yes]]) {
      await openDelete();
      for (const yes of answers) await press(yes);
      await userEvent.keyboard("{Escape}");
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole("button", { name: deleteAccountWords.open }));
    }
    expect(app.auth.deleteAccount).not.toHaveBeenCalled();
  });

  it("neither Escape nor No hides the question once the delete is running", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    app.auth.deleteAccount.mockReturnValue(new Promise(() => {}));
    await openDelete();
    await press(deleteAccountWords.first.yes);
    await press(deleteAccountWords.second.yes);
    await userEvent.keyboard("{Escape}");
    await press(deleteAccountWords.second.no);
    expect(screen.getByText(deleteAccountWords.second.question)).toBeTruthy();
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

describe("S25.10: a manager who runs a league is told why he can't delete before he tries", () => {
  /** The greyed button's reason, as a screen reader hears it, having pressed it to no effect. */
  async function reasonGreyed(session: Session) {
    const app = openApp(ACCOUNT_PATH, session);
    const button = await screen.findByRole("button", { name: deleteAccountWords.open });
    expect(button.getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(button);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(screen.queryByText(deleteAccountWords.what)).toBeNull();
    expect(app.auth.deleteAccount).not.toHaveBeenCalled();
    return document.getElementById(button.getAttribute("aria-describedby")!)?.textContent;
  }

  it("S25.10 a commissioner is told to hand on each league he runs", async () => {
    expect(await reasonGreyed(managerIn(commissioned, miniBeta))).toBe(deleteAccountRefusals.stillRunning({ handOn: [league.name, miniBeta.name] }));
  });

  it("S25.10 a co-commissioner is told to step down", async () => {
    expect(await reasonGreyed(managerIn(coCommissioned))).toBe(deleteAccountRefusals.stillRunning({ stepDown: [league.name] }));
  });

  it("S25.10 S01.1 the manager running a league with no commissioner yet is told to hand it on", async () => {
    expect(await reasonGreyed(managerIn({ ...league, settingUp: true }))).toBe(deleteAccountRefusals.stillRunning({ handOn: [league.name] }));
  });

  it("S25.10 with a league of each kind, he is told once, naming them all", async () => {
    expect(await reasonGreyed(managerIn(coCommissioned, miniBeta))).toBe(deleteAccountRefusals.stillRunning({ handOn: [miniBeta.name], stepDown: [league.name] }));
  });

  it("S25.10 the admin, with no part in the leagues he can see, can delete", async () => {
    openApp(ACCOUNT_PATH, adminSeeing(withNoPart(league)));
    expect((await screen.findByRole("button", { name: deleteAccountWords.open })).hasAttribute("aria-disabled")).toBe(false);
  });
});

describe("S25.10: a delete refused while he runs a league", () => {
  it("shows the refusal naming his leagues, and he stays signed in", async () => {
    const app = openApp(ACCOUNT_PATH, manager);
    const refusal = deleteAccountRefusals.stillRunning({ handOn: ["Pro League", "Mini Beta"] });
    app.auth.deleteAccount.mockResolvedValue(refusal);
    await userEvent.click(await screen.findByRole("button", { name: deleteAccountWords.open }));
    await userEvent.click(screen.getByRole("button", { name: deleteAccountWords.first.yes }));
    await userEvent.click(screen.getByRole("button", { name: deleteAccountWords.second.yes }));
    expect(await screen.findByText(refusal)).toBeTruthy();
    expect(app.auth.signOut).not.toHaveBeenCalled();
  });
});
