import { expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MAIL_PATH } from "../../../src/frame/menu";
import { fromWords, letterKindWords } from "../../../src/mail/words";
import { manager, openApp } from "../../support/src/shell.harness";
import { letterButton, lettersPanel, mailLetter } from "../../support/src/mailScreen.harness";

// Who a letter is from, on its row and its plate: the writer's team, their display name in small
// type under it (spec/25 S25.12; Craig, 10 Dec 2026, on #3130).

const fromKroosy = mailLetter(1, false, "kroosy", "commissioner", null, "Kroos Control");

it("S25.12: a letter's row names the writer's team, their display name under it", async () => {
  openApp(MAIL_PATH, manager, { letters: [fromKroosy] });
  const row = within(await lettersPanel()).getByRole("button");
  const lines = [...row.querySelectorAll(".block")].map((line) => line.textContent);
  expect(lines).toEqual(["Kroos Control", "kroosy", "Letter 1"]);
});

it("S25.12: the open letter's plate says it is from the writer's team, their display name under it", async () => {
  openApp(MAIL_PATH, manager, { letters: [fromKroosy] });
  await lettersPanel();
  await userEvent.click(letterButton("Letter 1"));
  const open = screen.getByRole("region", { name: new RegExp(`^${letterKindWords.commissioner}:\\s*${fromWords("Kroos Control")}kroosy$`) });
  expect(within(open).getByText("kroosy")).toBeTruthy();
});

it("S25.12: a writer who manages no team in the league is named alone, with no line under", async () => {
  openApp(MAIL_PATH, manager, { letters: [mailLetter(1, false, "commish", "commissioner")] });
  const row = within(await lettersPanel()).getByRole("button");
  expect([...row.querySelectorAll(".block")].map((line) => line.textContent)).toEqual(["commish", "Letter 1"]);
});
