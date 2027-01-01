// League settings' Draft tab says missed picks, as the draft room does (Craig, 24 Dec 2026, on #3747).

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { autoPickWords, draftTitle, missedPicksHint, missedPicksLabel, missedPicksUnitWords } from "../../../src/leagueSettings/words";
import { box, openedOn } from "../../support/src/leagueSettingsScreen.harness";

describe("League settings' auto-pick words", () => {
  it("S04.38: calls them missed picks, never timeouts", async () => {
    await openedOn("draft");

    const tab = screen.getByRole("region", { name: draftTitle });
    expect(screen.getByRole("checkbox", { name: autoPickWords })).toBeTruthy();
    expect(box(missedPicksLabel).value).toBe("2");
    expect(screen.getByText(missedPicksHint)).toBeTruthy();
    expect(screen.getByText(missedPicksUnitWords(2))).toBeTruthy();
    expect(tab.textContent).not.toMatch(/timeout/i);
  });
});
