// My team's Tactics tab, a man out of position (spec/05 `S05.104`, spec/06 `S06.20`): he is marked "No role
// bonus" where his role would be, on the pitch and in a formation's preview, and offered no role.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { backGroupPattern, WINDOW_TITLE } from "../../../../src/myTeam/tactics/formationWindow/words";
import { ROLE_CHIP_MARK } from "../../../../src/myTeam/tactics/pitch/Pitch";
import { pitchChipOf } from "../../../../src/myTeam/tactics/pitch/pitchChip";
import { allFormationsWords, moreAboutRolesWords, noRoleBonusWords } from "../../../../src/myTeam/tactics/words";
import type { Cell } from "../../../../convex/lineup/pitch";
import { blockOf, IN_A_442, openedPitch, openPanel, RICE, rowOf, SALIBA, SAVED, STARTERS, swap, WHITE } from "../../../support/src/tacticsScreen.harness";

const LEFT_WING: Cell = { area: "attackingMidfield", lane: "left" };
/** Where Rice stands in the saved lineup, a row ahead of wing back (`S06.26`). */
const RICES_CELL = STARTERS.find(({ playerCode }) => playerCode === RICE.playerCode)!;

describe("a man out of position", () => {
  it("S05.104 his chip says he gets none and names his slot, in place of a role", () => {
    expect(noRoleBonusWords).toBe("No role bonus"); // one-home-ok: pins the spec's words
    expect(pitchChipOf(LEFT_WING, "winger", ["ST"])).toEqual({ position: "W", slotLabel: "W", shortName: noRoleBonusWords, roleName: noRoleBonusWords, outOfPosition: true });
    expect(pitchChipOf(LEFT_WING, "winger", ["W"]).outOfPosition).toBe(false);
  });

  it("S05.104 S06.20 White, a full-back, swapped into midfield is marked, with no role to press, and saves with none", async () => {
    const app = await openedPitch();
    await swap(WHITE, RICE);
    const block = blockOf(WHITE, RICES_CELL);
    expect(within(block).getByText(noRoleBonusWords)).toBeTruthy();
    expect(block.querySelector(`[${ROLE_CHIP_MARK}]`)).toBeNull();
    expect(within(rowOf(WHITE)).getByText(noRoleBonusWords)).toBeTruthy();
    const saved = app.myTeam.lineupChanges.save.mock.lastCall![1];
    expect(saved.starters.find(({ playerCode }: { playerCode: number }) => playerCode === WHITE.playerCode)).toEqual({ playerCode: WHITE.playerCode, area: RICES_CELL.area, lane: RICES_CELL.lane });
  });

  it("a man in position has his roles in his panel", async () => {
    await openedPitch();
    await openPanel(SALIBA);
    expect(within(screen.getByRole("region", { name: SALIBA.name })).getByRole("button", { name: moreAboutRolesWords })).toBeTruthy();
  });

  it("S06.20 his panel offers no role", async () => {
    await openedPitch();
    await swap(WHITE, RICE);
    await openPanel(WHITE);
    const panel = within(screen.getByRole("region", { name: WHITE.name }));
    expect(panel.queryByRole("button", { name: moreAboutRolesWords })).toBeNull();
    expect(panel.queryAllByRole("button", { pressed: true })).toEqual([]);
  });

  it("S05.104 a formation's preview marks him before it is used, and nobody who stands where he plays", async () => {
    await openedPitch(IN_A_442);
    await userEvent.click(screen.getByRole("button", { name: allFormationsWords }));
    const window = within(screen.getByRole("region", { name: WINDOW_TITLE }));
    expect(window.queryByText(noRoleBonusWords)).toBeNull();
    for (const group of window.getAllByRole("button", { name: backGroupPattern() })) {
      await userEvent.click(group);
      const tile = window.queryByRole("radio", { name: "4-3-3" });
      if (tile === null) continue;
      await userEvent.click(tile);
      break;
    }
    // The 4-3-3 has one slot up front for the 4-4-2's two forwards, each an AM too, so one goes out wide.
    expect(window.getAllByText(noRoleBonusWords)).toHaveLength(1);
  });

  it("nobody is marked where each stands where he plays", async () => {
    await openedPitch({ tactics: SAVED });
    expect(screen.queryByText(noRoleBonusWords)).toBeNull();
  });
});
