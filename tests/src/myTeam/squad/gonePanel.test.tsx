// My team's Squad tab's season panel for a man who has left the Premier League (spec/12 S12.4,
// spec/15 S15.3, #4687): it says so, as the Tactics panels do, in normal and classic leagues.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { gameModeOf } from "../../../../convex/rules/gameMode";
import { goneWords, openPanelLabel } from "../../../../src/myTeam/squad/words";
import { openSquad, PALMER, SAKA, squadOf } from "../../../support/src/squadTab.harness";

it.each([
  ["a normal", gameModeOf({ format: "headToHead", classic: false })],
  ["a classic", gameModeOf({ format: "headToHead", classic: true })],
])("S12.4, S15.3: in %s league, says a man has left the Premier League, even with an old doubt, and nothing for one still in it", async (_, mode) => {
  const leftWithAKnock = { ...SAKA, gone: true, availability: "doubtful" as const, availabilityReason: "Knock" };
  openSquad({ squad: { ...squadOf([leftWithAKnock, PALMER]), mode } });
  await screen.findByRole("table");
  await userEvent.click(screen.getByRole("button", { name: openPanelLabel("Saka") }));
  expect(within(screen.getByRole("region", { name: "Saka" })).getByText(goneWords)).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: openPanelLabel("Palmer") }));
  expect(within(screen.getByRole("region", { name: "Palmer" })).queryByText(goneWords)).toBeNull();
});
