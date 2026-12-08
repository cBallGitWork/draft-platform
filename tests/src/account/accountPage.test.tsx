// A manager's Account page (spec/25): reached from the top bar beside Sign out (S25.1), where he
// changes his one display name (S25.2); the server's refusals (S25.3) show as it words them.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { displayNameRefusals } from "../../../convex/signIn/displayNameWords";
import { ACCOUNT_PATH } from "../../../src/account/paths";
import { ACCOUNT_TITLE, accountLinkWords, displayNameLabel, nameSavedWords, saveNameWords } from "../../../src/account/words";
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
    expect(within(screen.getByRole("status")).getByText(nameSavedWords)).toBeTruthy();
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
