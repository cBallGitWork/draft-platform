// The foot of Mail's letters (spec/16, S16.1; docs/design/approved/mail/): Older while a page lies
// under them, and Try again when the page Older opened didn't load. The paging itself is
// liveMail.test.tsx and liveMail.provider.test.tsx.

import { cleanup, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MAIL_PATH } from "../../../src/frame/menu";
import { olderFailedWords, olderLettersWords, tryAgainWords } from "../../../src/mail/words";
import { manager, openApp } from "../../support/src/shell.harness";
import { lettersPanel, mailLetters } from "../../support/src/mailScreen.harness";

it("S16.1: Older, at the letters' foot while a page lies under them, opens it; with none, it isn't there", async () => {
  const older = vi.fn();
  openApp(MAIL_PATH, manager, { letters: mailLetters, olderLetters: older });
  await userEvent.click(within(await lettersPanel()).getByRole("button", { name: olderLettersWords }));
  expect(older).toHaveBeenCalledOnce();
  cleanup();
  openApp(MAIL_PATH, manager, { letters: mailLetters });
  expect(within(await lettersPanel()).queryByRole("button", { name: olderLettersWords })).toBeNull();
});

it("S16.1: older letters that didn't load keep the letters shown, and Try again in the Letters panel asks again", async () => {
  const tryAgain = vi.fn();
  openApp(MAIL_PATH, manager, { letters: mailLetters, olderFailed: tryAgain });
  const panel = within(await lettersPanel());
  expect(panel.getByRole("alert").textContent).toContain(olderFailedWords);
  expect(panel.getByRole("button", { name: new RegExp(mailLetters[2].subject) })).toBeTruthy();
  await userEvent.click(panel.getByRole("button", { name: tryAgainWords }));
  expect(tryAgain).toHaveBeenCalledOnce();
});
