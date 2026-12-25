import { expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MAIL_PATH } from "../../../src/frame/menu";
import { fromWords, letterKindWords, senderWords } from "../../../src/mail/words";
import type { LetterSummary } from "../../../convex/mail/mail";
import { manager, openApp } from "../../support/src/shell.harness";
import { letterButton, lettersPanel, mailLetter } from "../../support/src/mailScreen.harness";

// Who a letter is from, on its row and its plate: a team, its manager's display name in small
// type under it (spec/25 S25.12; Craig, 10 Dec 2026, on #3130).

const kroos: LetterSummary["sender"] = { by: "team", name: "Kroos Control", manager: "kroosy" };
const fromKroos = mailLetter(1, false, kroos, "league");
/** The lines of the one letter row on screen, top to bottom. */
const rowLines = async () => [...within(await lettersPanel()).getByRole("button").querySelectorAll(".block")].map((line) => line.textContent);

it("S25.12: a team's letter's row names the team, its manager's display name under it", async () => {
  openApp(MAIL_PATH, manager, { letters: [fromKroos] });
  expect(await rowLines()).toEqual([senderWords(kroos), "kroosy", "Letter 1"]);
});

it("S25.12: the open letter's plate says it is from the team, its manager's display name under it", async () => {
  openApp(MAIL_PATH, manager, { letters: [fromKroos] });
  await lettersPanel();
  await userEvent.click(letterButton("Letter 1"));
  const open = screen.getByRole("region", { name: new RegExp(`^${letterKindWords.league}:\\s*${fromWords(kroos)}kroosy$`) });
  expect(within(open).getByText("kroosy")).toBeTruthy();
});

it("S25.12: a person's letter names them alone, with no line under", async () => {
  const commish: LetterSummary["sender"] = { by: "person", name: "commish", part: null };
  openApp(MAIL_PATH, manager, { letters: [mailLetter(1, false, commish, "commissioner")] });
  expect(await rowLines()).toEqual([senderWords(commish), "Letter 1"]);
});

it("the open letter's plate says the league and a scout mid-sentence, a team as it is named", () => {
  expect(fromWords({ by: "league" })).toBe("From the league");
  expect(fromWords({ by: "scout" })).toBe("From your scout");
  expect(fromWords({ ...kroos, name: "The Lads" })).toBe("From The Lads");
});
