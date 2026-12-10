// The slot behind the striker reads SS on the shadow striker everywhere the slot shows on the
// Tactics tab, not only on the pitch (spec/06 `S06.10`; Craig, 19 Nov 2026, on #2721: "Everywhere
// the slot shows"): the Selection table's chip, the player panel and the role card.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { rolesHead } from "../../../../src/myTeam/tactics/words";
import { at, member, openedPitch, openPanel, roleButton, roleCard, rowOf, SAVED, SQUAD, STARTERS } from "../../../support/src/tacticsScreen.harness";

const TEN = member(7, "Odegaard", ["CAM"]);
const BEHIND_STRIKER = { area: "attackingMidfield", lane: "centre" } as const;

/** The ten behind the striker, on `role`. */
const tenOn =(role: string) => ({
  tactics: {
    ...SAVED,
    squad: [...SQUAD, TEN],
    lineup: { ...SAVED.lineup, starters: [...STARTERS, { ...at(TEN, BEHIND_STRIKER), role }] },
  },
});

describe.each([
  ["attackingMidfieldShadowStriker", "SS"],
  ["carrier", "AM"], // S06.13: CAM reads AM
])("S06.10: the slot behind the striker on %s", (role, label) => {
  it(`reads ${label} in the Selection table`, async () => {
    await openedPitch(tenOn(role));
    expect(within(rowOf(TEN)).getByText(label, { selector: "abbr" })).toBeTruthy();
  });

  it(`reads ${label} on his panel`, async () => {
    await openedPitch(tenOn(role));
    await openPanel(TEN);
    const panel = screen.getByRole("region", { name: TEN.name });
    expect(within(panel).getByText(rolesHead(label))).toBeTruthy();
    expect(within(panel).getByRole("heading").nextElementSibling?.textContent).toMatch(new RegExp(`\\b${label}$`));
  });

  it(`reads ${label} on his role card`, async () => {
    await openedPitch(tenOn(role));
    await userEvent.click(roleButton(TEN.name));
    expect(within(roleCard(TEN.name)).getByText(label, { selector: "abbr" })).toBeTruthy();
  });
});
