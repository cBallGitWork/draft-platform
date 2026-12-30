// The not-drafting button on League settings' Draft tab (S04.54; Craig, 30 Dec 2026, on #4122): shown
// once every squad is filled, it asks once more before it opens trades, free agents and waivers;
// once pressed, the Starts row says there's no draft, with no date box.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { draftStartLabel } from "../../../src/leagueSettings/words";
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

  it("S04.54: once pressed, Starts says there's no draft, with no date box and no button", async () => {
    await openedOn("draft", { notDrafting: { notDrafting: true, canPress: false } });

    expect(screen.getByText(notDraftingWords.fixed)).toBeTruthy();
    expect(screen.queryByLabelText(draftStartLabel)).toBeNull();
    expect(button(notDraftingWords.button)).toBeNull();
  });
});
