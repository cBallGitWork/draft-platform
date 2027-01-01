// League settings' saved line (the second playtest, Craig on #5031): a save's line shows on the tab
// it was saved from, and goes once he leaves it, so Waivers never says the Squad tab's save.

import { screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { savedWords, squadMaximumLabel } from "../../../src/leagueSettings/words";
import { fill, openedOn, openTab, save } from "../../support/src/leagueSettingsScreen.harness";
import { CHANGES_FROM } from "../../support/src/scoring.harness";

it("#5031 a save on Squad is said there, and not on Waivers, nor on Squad again once he has left it", async () => {
  await openedOn("squad");
  await fill(squadMaximumLabel, "20");
  await save();
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe(savedWords(CHANGES_FROM)));

  await openTab("waivers");
  expect(screen.queryByText(savedWords(CHANGES_FROM))).toBeNull();

  await openTab("squad");
  expect(screen.queryByText(savedWords(CHANGES_FROM))).toBeNull();
});
