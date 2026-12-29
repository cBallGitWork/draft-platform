// The letter open on Mail follows the address (#4304): a letter opened here names itself there, so
// the top bar's Continue, pressed again for the letter it named before, still opens that one.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { MAIL_PATH } from "../../../src/frame/menu";
import { letterLink } from "../../../src/mail/paths";
import { manager, openApp } from "../../support/src/shell.harness";
import { letterButton, lettersPanel, letterShown, mailLetters } from "../../support/src/mailScreen.harness";

describe("Continue to a letter, pressed on Mail", () => {
  it("S12.21: opens its letter again when pressed once more, after another was opened", async () => {
    const { to, search } = letterLink("letter-2" as Id<"letters">);
    const app = openApp(`${MAIL_PATH}?letter=letter-2`, manager, {
      letters: mailLetters,
      topBar: { unreadMail: 2, next: { path: to, search, job: "Letter 2", place: "Mail" } },
    });
    await lettersPanel();
    expect(letterShown("The text of letter 2.")).toBe(true);
    await userEvent.click(letterButton("Letter 1"));
    expect(letterShown("The text of letter 1.")).toBe(true);
    expect(app.search()).toBe("?letter=letter-1");
    await userEvent.click(within(screen.getByRole("banner")).getByRole("link", { name: /Letter 2/ }));
    expect(await screen.findByText("The text of letter 2.")).toBeTruthy();
  });
});
