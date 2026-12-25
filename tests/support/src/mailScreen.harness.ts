// The Mail screen's tests' letters and steps (tests/src/mail/).

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Id } from "../../../convex/_generated/dataModel";
import type { LetterSummary } from "../../../convex/mail/mail";
import type { LetterKind, LetterLink } from "../../../convex/mail/letterShape";
import { LETTERS_TITLE, WRITE_TITLE } from "../../../src/mail/words";
import { league } from "./shell.harness";

/** A letter in `league`, of `kind` (null: filed before letters held one), ending in `link` if
 *  given. Noon UTC, so its day is the same in London, where vitest.config.ts pins every test's
 *  zone. */
export const mailLetter = (
  number: number,
  read: boolean,
  sender: LetterSummary["sender"] | null = null,
  kind: LetterKind | null = null,
  link: LetterLink | null = null,
): LetterSummary => ({
  letterId: `letter-${number}` as Id<"letters">,
  leagueName: league.name,
  at: Date.UTC(2026, 9, 10 + number, 12),
  kind,
  sender: sender ?? { by: "league" },
  subject: `Letter ${number}`,
  body: `The text of letter ${number}.`,
  read,
  link,
  needsYou: false,
  locks: null,
  askToRun: null,
  askVote: null,
});
export const mailLetters = [mailLetter(3, false, { by: "person", name: "commish", part: "commissioner" }, "commissioner"), mailLetter(2, false, null, "trade"), mailLetter(1, true)];
export const twoUnread = { unreadMail: 2, next: null };

/** The Letters panel, once the letters are in. */
export const lettersPanel = () => screen.findByRole("region", { name: LETTERS_TITLE });
export const letterButton = (subject: string) => screen.getByRole("button", { name: new RegExp(subject) });
/** Whether a letter's text is shown: only the open letter's is. */
export const letterShown =(text: string) => screen.queryByText(text) !== null;

/** Opens the letter to write to the league, from the plate. */
export async function startWriting() {
  await userEvent.click(await screen.findByRole("button", { name: WRITE_TITLE }));
}
