// Scouting's empty players list (#4524): with no position, club or name set, an empty Released or
// Free agents list says why it is empty (spec/08, Waivers and free agency); once one is set, it
// says no player matches the filters.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { availabilityWords, clubLabel, emptyListWords, nameLabel, noneMatchWords, positionLabel } from "../../../src/scouting/words";
import { POSITION_NAMES } from "../../../src/shared/words";
import { HELD, namesShown, openOnAll, openScouting, RICE, THURSDAY_TO_COME } from "../../support/src/scoutingScreen.harness";

describe("with no filter set", () => {
  it("spec/08 (a dropped player goes on waivers): Released with nobody on it says nobody is up for bids, never blaming the filters", async () => {
    openScouting();
    await userEvent.click(await screen.findByRole("radio", { name: availabilityWords.onWaivers }));
    expect(screen.getByText(emptyListWords.onWaivers)).toBeTruthy();
    expect(screen.queryByText(noneMatchWords)).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("S08.13: opens on Released when nobody is a free agent, as after a draft, and Free agents chosen says there are none right now, pointing to Released", async () => {
    const released = HELD.players!.map((player) => (player.playerId === RICE.playerId ? { ...player, onWaivers: { firstRun: THURSDAY_TO_COME } } : player));
    openScouting({ ...HELD, players: released });
    const onReleased = await screen.findByRole<HTMLInputElement>("radio", { name: availabilityWords.onWaivers });
    expect(onReleased.checked).toBe(true);
    expect(namesShown()).toEqual(["Rice"]);
    await userEvent.click(screen.getByRole("radio", { name: availabilityWords.freeAgents }));
    expect(screen.getByText(emptyListWords.freeAgents)).toBeTruthy();
    expect(emptyListWords.freeAgents).toContain(availabilityWords.onWaivers);
    expect(screen.queryByText(noneMatchWords)).toBeNull();
  });

  it("S08.13: a name of only spaces is no filter, so an empty Released list still says nobody is up for bids", async () => {
    openScouting();
    await userEvent.click(await screen.findByRole("radio", { name: availabilityWords.onWaivers }));
    await userEvent.type(screen.getByRole("searchbox", { name: nameLabel }), "   ");
    expect(screen.getByText(emptyListWords.onWaivers)).toBeTruthy();
  });
});

describe("with a filter set", () => {
  // Rice, the only free agent, is an Arsenal DM, and nobody is on waivers.
  it.each([
    ["a position", () => userEvent.selectOptions(screen.getByRole("combobox", { name: positionLabel }), POSITION_NAMES.GK)],
    ["a club", () => userEvent.selectOptions(screen.getByRole("combobox", { name: clubLabel }), "Chelsea")],
    ["a name", () => userEvent.type(screen.getByRole("searchbox", { name: nameLabel }), "Nobody")],
  ])("S08.13: an empty Free agents or Released list with %s set still says no player matches these filters", async (_, set) => {
    openScouting();
    await screen.findByRole("table");
    await set();
    expect(screen.getByText(noneMatchWords)).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: availabilityWords.onWaivers }));
    expect(screen.getByText(noneMatchWords)).toBeTruthy();
    expect(screen.queryByText(emptyListWords.onWaivers)).toBeNull();
  });

  it("finds nobody by his club", async () => {
    await openOnAll();
    await userEvent.type(screen.getByRole("searchbox", { name: nameLabel }), "Arsenal");
    expect(screen.getByText(noneMatchWords)).toBeTruthy();
  });

  it("says so when none match", async () => {
    openScouting();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: positionLabel }), POSITION_NAMES.GK);
    expect(screen.getByText(noneMatchWords)).toBeTruthy();
  });
});
