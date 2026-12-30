// League settings' save bar and saved message give a format change its own gameweek where it
// counts from an earlier one than the rest, and judge the rest under the deadline being typed
// (S03.11, S03.1; #4637).

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import type { DeadlineRule } from "../../../convex/gameweeks/deadline";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { leagueSettingsOf } from "../../../convex/rules/leagueSettingsPart";
import { deadlineLabel, formatWords } from "../../../src/leagueSettings/words";
import { REVISION } from "../../support/src/leagueSettings.harness";
import { fill, openedOn, radio, save } from "../../support/src/leagueSettingsScreen.harness";

/** The bar's line saying when the edits apply, read whole. */
const appliesLine = (words: string) => screen.queryByText((_, element) => element?.tagName === "SPAN" && element.textContent === words);

/** Gameweek 22 is next to begin under the 15-minute deadline in force; a deadline of an hour or
 *  more has passed for it, so a change under one counts from gameweek 23. */
const view = {
  part: leagueSettingsOf(FIRST_RULES),
  revision: REVISION,
  changesFrom: 22,
  changesFromUnder: ({ minutesBeforeFirstKickoff }: DeadlineRule) => (minutesBeforeFirstKickoff >= 60 ? 23 : 22),
  formatFrom: 22,
};

it("S03.11: a deadline typed earlier counts from the gameweek it leaves", async () => {
  await openedOn("fixtures", { view });
  await fill(deadlineLabel, "1440");

  expect(appliesLine("Changes apply from Gameweek 23")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
});

it("S03.1: a format saved with an earlier deadline applies from the next gameweek, the deadline from the one after, and the save says so", async () => {
  const app = await openedOn("fixtures", { view });
  app.leagueSettings.save.mockResolvedValueOnce({ fromGameweek: 23, formatFrom: 22 });
  await userEvent.click(radio(formatWords.totalPoints));
  await fill(deadlineLabel, "1440");

  expect(appliesLine("Format applies from Gameweek 22, the rest from Gameweek 23")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
  await save();
  const saved = "Saved. The format applies from Gameweek 22, the rest from Gameweek 23, and the league gets a letter about it."; // one-home-ok: pins the exact words a manager reads
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe(saved));
});

it("S03.1: a format alone, with an earlier deadline waiting, applies from the next gameweek, and the save says so", async () => {
  const app = await openedOn("fixtures", { view: { ...view, changesFrom: 23, changesFromUnder: () => 23 } });
  app.leagueSettings.save.mockResolvedValueOnce({ fromGameweek: 23, formatFrom: 22 });
  await userEvent.click(radio(formatWords.totalPoints));

  expect(appliesLine("Changes apply from Gameweek 22")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
  await save();
  const saved = "Saved. The new settings apply from Gameweek 22, and the league gets a letter about it."; // one-home-ok: pins the exact words a manager reads
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe(saved));
});
