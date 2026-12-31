// The not-drafting button on League settings' Draft tab (S04.54; Craig, 30 Dec 2026, on #4122): shown
// once every squad is filled, it asks once more before it opens trades, free agents and waivers;
// once pressed, the tab is its No draft row alone (docs/design/approved/settings/1440-draft-by-hand-done.png).

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { draftStartLabel, draftWidgetTitle, pickClockLabel, undraftedLabel } from "../../../src/leagueSettings/words";
import { saveWords } from "../../../src/rules/words";
import { notDraftingWords } from "../../../src/leagueSettings/notDrafting/words";
import { openedOn } from "../../support/src/leagueSettingsScreen.harness";
import { league } from "../../support/src/shell.harness";

const button = (name: string) => screen.queryByRole("button", { name });

describe("the not-drafting button (S04.54)", () => {
  it("S04.54: has no button while a squad is short", async () => {
    await openedOn("draft");

    expect(button(notDraftingWords.button)).toBeNull();
    expect(screen.getByLabelText(draftStartLabel)).toBeTruthy();
  });

  it("S04.54: once every squad is filled, asks once more, and only yes presses it", async () => {
    const app = await openedOn("draft", { notDrafting: { notDrafting: false, canPress: true } });

    await userEvent.click(button(notDraftingWords.button)!);
    expect(screen.getByText(notDraftingWords.question)).toBeTruthy();
    await userEvent.click(button(notDraftingWords.no)!);
    expect(app.leagueSettings.markNotDrafting).not.toHaveBeenCalled();

    await userEvent.click(button(notDraftingWords.button)!);
    await userEvent.click(button(notDraftingWords.yes)!);
    expect(app.leagueSettings.markNotDrafting).toHaveBeenCalledWith(league.leagueId);
  });

  it("S04.54: once pressed, the No draft row alone, with no date box, pick time, Save or The draft panel", async () => {
    await openedOn("draft", { notDrafting: { notDrafting: true, canPress: false } });

    expect(screen.getByText(notDraftingWords.label)).toBeTruthy();
    expect(screen.getByText(notDraftingWords.fixed)).toBeTruthy();
    expect(screen.queryByLabelText(draftStartLabel)).toBeNull();
    expect(screen.queryByText(pickClockLabel)).toBeNull();
    expect(screen.queryByText(undraftedLabel)).toBeNull();
    expect(button(notDraftingWords.button)).toBeNull();
    expect(button(saveWords)).toBeNull();
    expect(screen.queryByText(draftWidgetTitle)).toBeNull();
  });
});
