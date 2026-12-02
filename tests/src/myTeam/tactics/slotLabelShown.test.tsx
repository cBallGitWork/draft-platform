// The slot behind the striker reads SS on the shadow striker everywhere the slot shows on the
// Tactics tab, not only on the pitch (spec/06 `S06.10`; Craig, 19 Nov 2026, on #2721: "Everywhere
// the slot shows"): the Selection table's chip, the player panel and the role card.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { rolesHead } from "../../../../src/myTeam/tactics/words";
import { at, member, openedPitch, openPanel, roleButton, roleCard, rowOf, SAVED, SQUAD, STARTERS } from "../../../support/src/tacticsScreen.harness";

const ODEGAARD = member(7, "Odegaard", ["CAM"]);
const BEHIND_STRIKER = { area: "attackingMidfield", lane: "centre" } as const;

/** Odegaard behind the striker, on `role`. */
const playing = (role: string) => ({
  tactics: {
    ...SAVED,
    squad: [...SQUAD, ODEGAARD],
    lineup: { ...SAVED.lineup, starters: [...STARTERS, { ...at(ODEGAARD, BEHIND_STRIKER), role }] },
  },
});

describe.each([
  ["attackingMidfieldShadowStriker", "SS"],
  ["carrier", "CAM"],
])("S06.10: the slot behind the striker on %s", (role, label) => {
  it(`reads ${label} in the Selection table`, async () => {
    await openedPitch(playing(role));
    expect(within(rowOf(ODEGAARD)).getByText(label, { selector: "abbr" })).toBeTruthy();
  });

  it(`reads ${label} on his panel`, async () => {
    await openedPitch(playing(role));
    await openPanel(ODEGAARD);
    const panel = screen.getByRole("region", { name: ODEGAARD.name });
    expect(within(panel).getByText(rolesHead(label))).toBeTruthy();
    expect(within(panel).getByRole("heading").nextElementSibling?.textContent).toMatch(new RegExp(`\\b${label}$`));
  });

  it(`reads ${label} on his role card`, async () => {
    await openedPitch(playing(role));
    await userEvent.click(roleButton(ODEGAARD.name));
    expect(within(roleCard(ODEGAARD.name)).getByText(label, { selector: "abbr" })).toBeTruthy();
  });
});
