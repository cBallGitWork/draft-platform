// A starter's role menu (spec/05 `S05.45`; Craig, 28 Dec 2026): dropped from his Role ▾ or his role
// on the pitch, his slot's roles with his stars, one press playing him in one. The role card it
// leads to is in roleCard.test.tsx.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { rolesOfSlot } from "../../../../../convex/lineup/roles";
import { ROLE_CHIP_MARK } from "../../../../../src/myTeam/tactics/pitch/Pitch";
import { moreAboutRolesWords, selectionTableLabel } from "../../../../../src/myTeam/tactics/words";
import { RAYA, SALIBA, SALIBAS_CELL, STARTERS, WHITE, allSwaps, blockOf, openedPitch, openRoleCard, roleButton, roleCard, roleMenu, roleShown } from "../../../../support/src/tacticsScreen.harness";

const OTHER_ROLE = /^Ball-playing centre-back/;
const roleOnPitch = () => blockOf(SALIBA, SALIBAS_CELL).querySelector(`[${ROLE_CHIP_MARK}]`)!;
const rolesIn = () => within(roleMenu(SALIBA.name)!).getAllByRole("listitem");

describe("the role menu (S05.45)", () => {
  it("S05.45: a starter's Role ▾ drops his slot's roles, the one he plays marked and holding the focus", async () => {
    await openedPitch();
    expect(roleButton(SALIBA.name).getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(roleButton(SALIBA.name));
    expect(roleButton(SALIBA.name).getAttribute("aria-expanded")).toBe("true");
    expect(rolesIn().map((row) => within(row).getByRole("button").firstChild!.textContent)).toEqual(rolesOfSlot(SALIBAS_CELL, STARTERS).map(({ name }) => name));
    expect(rolesIn().filter((row) => row.getAttribute("aria-current") === "true").map((row) => row.textContent)).toEqual([expect.stringMatching(/^Stopper/)]);
    expect(document.activeElement?.textContent).toMatch(/^Stopper/);
  });

  it("S05.45: one press on a role plays him in it, saves, closes the menu and gives his Role ▾ the focus", async () => {
    const app = await openedPitch();
    await userEvent.click(roleButton(SALIBA.name));
    await userEvent.click(within(roleMenu(SALIBA.name)!).getByRole("button", { name: OTHER_ROLE }));
    expect(roleShown(SALIBA.name)).toBe("Ball-playing centre-back");
    expect(roleMenu(SALIBA.name)).toBeNull();
    expect(document.activeElement).toBe(roleButton(SALIBA.name));
    const [, sent] = app.myTeam.lineupChanges.save.mock.lastCall!;
    expect(sent.starters.find(({ playerCode }) => playerCode === SALIBA.playerCode)?.role).toBe("ballPlayingDefender");
  });

  it("S05.45: his role on the pitch drops the same menu, and a role picked leaves the focus on him there", async () => {
    await openedPitch();
    await userEvent.click(roleOnPitch());
    await userEvent.click(within(roleMenu(SALIBA.name)!).getByRole("button", { name: OTHER_ROLE }));
    expect(roleShown(SALIBA.name)).toBe("Ball-playing centre-back");
    expect(document.activeElement).toBe(blockOf(SALIBA, SALIBAS_CELL));
  });

  it("S05.45: the role he plays closes it with nothing changed or saved", async () => {
    const app = await openedPitch();
    await userEvent.click(roleButton(SALIBA.name));
    await userEvent.click(within(roleMenu(SALIBA.name)!).getByRole("button", { pressed: true }));
    expect(roleMenu(SALIBA.name)).toBeNull();
    expect(app.myTeam.lineupChanges.save).not.toHaveBeenCalled();
  });

  it("S05.45: Escape, a second press on the role and a press elsewhere each close it; another man's role moves it to him", async () => {
    await openedPitch();
    await userEvent.click(roleButton(SALIBA.name));
    await userEvent.keyboard("{Escape}");
    expect(roleMenu(SALIBA.name)).toBeNull();
    expect(document.activeElement).toBe(roleButton(SALIBA.name));

    for (const role of [() => roleButton(SALIBA.name), roleOnPitch]) {
      await userEvent.click(role());
      expect(roleMenu(SALIBA.name)).toBeTruthy();
      await userEvent.click(role());
      expect(roleMenu(SALIBA.name)).toBeNull();
    }

    await userEvent.click(roleButton(SALIBA.name));
    await userEvent.click(screen.getByRole("heading", { level: 1 }));
    expect(roleMenu(SALIBA.name)).toBeNull();

    await userEvent.click(roleButton(SALIBA.name));
    await userEvent.click(roleButton(RAYA.name));
    expect(roleMenu(SALIBA.name)).toBeNull();
    expect(roleMenu(RAYA.name)).toBeTruthy();
  });

  it("S05.45: it puts down the man in hand, and tabbing past either end closes it, back to the role or on to what follows", async () => {
    await openedPitch();
    await userEvent.click(blockOf(SALIBA, SALIBAS_CELL));
    expect(allSwaps()).not.toEqual([]);
    await userEvent.click(roleButton(SALIBA.name));
    expect(allSwaps()).toEqual([]);
    await userEvent.tab({ shift: true });
    expect(roleMenu(SALIBA.name)).toBeNull();
    expect(document.activeElement).toBe(roleButton(SALIBA.name));

    await userEvent.click(roleButton(SALIBA.name));
    await userEvent.tab();
    expect(roleMenu(SALIBA.name)).toBeTruthy();
    within(roleMenu(SALIBA.name)!).getByRole("button", { name: moreAboutRolesWords }).focus();
    await userEvent.tab();
    expect(roleMenu(SALIBA.name)).toBeNull();
    const after = roleButton(SALIBA.name).compareDocumentPosition(document.activeElement!);
    expect(after & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.activeElement?.closest("table")).toBeTruthy();
  });

  it("S05.45: the last line of the menu opens his role card, the focus on his role under it", async () => {
    await openedPitch();
    await openRoleCard(SALIBA.name);
    expect(roleMenu(SALIBA.name)).toBeNull();
    expect(roleCard(SALIBA.name)).toBeTruthy();
    expect(document.activeElement).toBe(roleButton(SALIBA.name));
  });

  it("S05.45: a bench player has no role to press", async () => {
    await openedPitch();
    const row = within(screen.getByRole("table", { name: selectionTableLabel })).getByText(WHITE.name).closest("tr")!;
    expect(row.querySelector("[aria-expanded]")).toBeNull();
  });
});
