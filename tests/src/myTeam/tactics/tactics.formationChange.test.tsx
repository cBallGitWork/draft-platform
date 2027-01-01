// My team's Tactics tab, a change of formation (#3799): the line under the toolbar says who came in
// and who dropped out, as Best XI's does, and the formation window's preview shows the eleven the
// formation leaves, a slot nobody can fill marked empty before it is used. Going back to a formation
// gives back the roles picked for it (#3823).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { applyWords, backGroupPattern, emptyInPreviewWords, shortInPreviewWords, WINDOW_TITLE } from "../../../../src/myTeam/tactics/formationWindow/words";
import { allFormationsWords, inOutWords, selectionTableLabel } from "../../../../src/myTeam/tactics/words";
import { IN_A_442, instructionPicker, member, openedPitch, pickClassicFormation, pickFormation, pickRole, SAVED, undo } from "../../../support/src/tacticsScreen.harness";
import { openTactics } from "../../../support/src/tactics.harness";
import { KEEGANS } from "../../../support/convex/lineup.harness";
import { FIRST_RULES } from "../../../../convex/rules/firstRules";
import type { Position } from "../../../../convex/positions/positionTables";

const savedOf = (app: Awaited<ReturnType<typeof openedPitch>>) => app.myTeam.lineupChanges.save.mock.lastCall![1];

/** The formation window opened from All formations, with `name`'s tile picked: its preview shows. */
async function previewed(name: string) {
  await userEvent.click(screen.getByRole("button", { name: allFormationsWords }));
  const window = within(screen.getByRole("region", { name: WINDOW_TITLE }));
  for (const group of window.getAllByRole("button", { name: backGroupPattern() })) {
    await userEvent.click(group);
    const tile = window.queryByRole("radio", { name });
    if (tile === null) continue;
    await userEvent.click(tile);
    return window;
  }
  throw new Error(`No formation called ${name}`);
}

/** A side in a 4-3-3 whose midfielders play centre or wide midfield: on 4-4-2, Player 7 goes from
 *  the middle of the three out wide, where no ball-winner plays, and Player 8 keeps his centre slot. */
const IN_A_433 = (() => {
  const starters = FIRST_RULES.presets.find(({ name }) => name === "4-3-3")!.cells.map((cell, index) => ({ playerCode: index + 1, ...cell }));
  const positionsIn = (area: string): Position[] =>
    area === "goalkeeper" ? ["GK"] : area === "defence" ? ["CB", "FB"] : area === "attack" ? ["ST"] : area === "attackingMidfield" ? ["W"] : ["CM", "WM"];
  const squad = starters.map(({ playerCode, area }) => member(playerCode, `Player ${playerCode}`, positionsIn(area)));
  return { tactics: openTactics({ squad, lineup: { ...SAVED.lineup, starters, bench: [] } }) };
})();
const savedRoleOf = (app: Awaited<ReturnType<typeof openedPitch>>, playerCode: number) =>
  savedOf(app).starters.find((starter: { playerCode: number }) => starter.playerCode === playerCode)?.role;

describe("a change of formation and back", () => {
  it("S05.85 gives back the role picked once his slot offers it again", async () => {
    const app = await openedPitch(IN_A_433);
    await pickRole("Player 7", "Ball-winner");
    await pickFormation("4-4-2");
    expect(savedRoleOf(app, 7)).not.toBe("ballWinner");
    await pickFormation("4-3-3");
    expect(savedRoleOf(app, 7)).toBe("ballWinner");
  });

  it("S05.85 keeps a role picked in between over the one remembered", async () => {
    const app = await openedPitch(IN_A_433);
    await pickRole("Player 8", "Ball-winner");
    await pickFormation("4-4-2");
    // His slot offered it all along, so he kept it, as before.
    expect(savedRoleOf(app, 8)).toBe("ballWinner");
    await pickRole("Player 8", "Attacking 8");
    await pickFormation("4-3-3");
    expect(savedRoleOf(app, 8)).toBe("attackingEight");
  });

  it("S05.85 forgets a role picked once Undo takes the pick back", async () => {
    const app = await openedPitch(IN_A_433);
    await pickFormation("4-4-2");
    const before = savedRoleOf(app, 8);
    await userEvent.click(undo());
    await pickRole("Player 8", "Ball-winner");
    await userEvent.click(undo());
    await pickFormation("4-4-2");
    expect(savedRoleOf(app, 8)).toBe(before);
  });
});

/** A side in a 4-4-2 whose strikers play only up front, with a winger who also plays striker first on
 *  the bench: 4-3-3's one striker slot and two wings bring Player 12 on for Player 11, and going back by
 *  the rules alone keeps Player 12 up front, as he is now on the pitch, so it leaves another side. */
const LEAVES_ANOTHER_SIDE = (() => {
  const cells = FIRST_RULES.presets.find(({ name }) => name === "4-4-2")!.cells;
  const starters = cells.map((cell, index) => ({ playerCode: index + 1, ...cell }));
  const playing: Record<string, Position[]> = { goalkeeper: ["GK"], defence: ["CB", "FB"], midfield: ["CM", "WM"], attack: ["ST"] };
  const squad = [
    ...starters.map(({ playerCode, area }) => member(playerCode, `Player ${playerCode}`, playing[area])),
    member(12, "Player 12", ["W", "ST"]),
    member(13, "Player 13", ["W", "WM"]),
  ];
  return { tactics: openTactics({ squad, lineup: { ...SAVED.lineup, starters, bench: [12, 13] } }) };
})();
/** Who stands where in what was last saved, the bench order and the instructions. */
const teamOf = (app: Awaited<ReturnType<typeof openedPitch>>) => {
  const { starters, bench, instructions } = savedOf(app);
  return { eleven: starters.map(({ playerCode, area, lane, role }: { playerCode: number; area: string; lane: string; role?: string }) => `${playerCode} ${area} ${lane} ${role ?? ""}`).toSorted(), bench, instructions };
};

describe("going back to a formation", () => {
  it("S05.90 gives back the team he had in it: men, roles, bench and instructions", async () => {
    const app = await openedPitch(LEAVES_ANOTHER_SIDE);
    await pickRole("Player 7", "Ball-winner");
    const before = teamOf(app);
    await pickFormation("4-3-3");
    expect(teamOf(app).eleven).not.toEqual(before.eleven);
    expect(teamOf(app).bench).not.toEqual(before.bench);
    await pickFormation("4-4-2");
    expect(teamOf(app)).toEqual(before);
  });

  it("S05.90 gives it back through a third formation too", async () => {
    const app = await openedPitch(LEAVES_ANOTHER_SIDE);
    await pickRole("Player 7", "Ball-winner");
    const before = teamOf(app);
    await pickFormation("4-3-3");
    await pickFormation("4-2-3-1");
    await pickFormation("4-4-2");
    expect(teamOf(app)).toEqual(before);
  });

  it("S05.90 gives it back when the role he already plays was pressed in his panel in between", async () => {
    const app = await openedPitch(LEAVES_ANOTHER_SIDE);
    await pickRole("Player 7", "Ball-winner");
    const before = teamOf(app);
    await pickFormation("4-3-3");
    await userEvent.click(within(screen.getByRole("table", { name: selectionTableLabel })).getByRole("button", { name: "Player 2" }));
    const saves = app.myTeam.lineupChanges.save.mock.calls.length;
    await userEvent.click(within(screen.getByRole("region", { name: "Player 2" })).getByRole("button", { pressed: true }));
    expect(app.myTeam.lineupChanges.save.mock.calls.length).toBe(saves);
    await pickFormation("4-4-2");
    expect(teamOf(app)).toEqual(before);
  });

  it("S05.90 keeps what he changed in between, never putting the old team back over it", async () => {
    const app = await openedPitch(LEAVES_ANOTHER_SIDE);
    await pickRole("Player 8", "Ball-winner");
    await pickFormation("4-3-3");
    await pickRole("Player 8", "Attacking 8");
    await pickFormation("4-4-2");
    expect(savedRoleOf(app, 8)).not.toBe("ballWinner");
  });

  // Keegan's Newcastle stands in a 4-4-2 with its own roles and Get it wide, Keep it tight early.
  it("S05.90 gives it back after a classic formation: men, roles, bench and instructions", async () => {
    const app = await openedPitch(LEAVES_ANOTHER_SIDE);
    await pickRole("Player 7", "Ball-winner");
    await userEvent.selectOptions(instructionPicker("defensive"), "getStuckIn");
    const before = teamOf(app);
    await pickClassicFormation(KEEGANS.name);
    expect(teamOf(app)).not.toEqual(before);
    await pickFormation("4-4-2");
    expect(teamOf(app)).toEqual(before);
  });

  // Keegan's has Player 7's slot as an Attacking 8, which 4-3-3's slot for him offers too (#4297).
  it("S05.85 S05.90 going back after a classic formation brings back his roles for the next formation too", async () => {
    const app = await openedPitch(LEAVES_ANOTHER_SIDE);
    await pickRole("Player 7", "Ball-winner");
    await pickClassicFormation(KEEGANS.name);
    expect(savedRoleOf(app, 7)).toBe("attackingEight");
    await pickFormation("4-4-2");
    await pickFormation("4-3-3");
    expect(savedRoleOf(app, 7)).toBe("ballWinner");
  });

  it("S05.90 keeps what he changed on a classic formation, never putting the old team back over it", async () => {
    const app = await openedPitch(LEAVES_ANOTHER_SIDE);
    await userEvent.selectOptions(instructionPicker("defensive"), "getStuckIn");
    await pickClassicFormation(KEEGANS.name);
    await userEvent.selectOptions(instructionPicker("defensive"), "clearIt");
    await pickFormation("4-4-2");
    expect(savedOf(app).instructions?.defensive).toBe("clearIt");
  });

  it("S05.85 forgets a classic formation's roles once Undo takes it back", async () => {
    const app = await openedPitch(LEAVES_ANOTHER_SIDE);
    await pickFormation("4-3-3");
    const before = teamOf(app).eleven;
    await userEvent.click(undo());
    await pickClassicFormation(KEEGANS.name);
    await userEvent.click(undo());
    await pickFormation("4-3-3");
    expect(teamOf(app).eleven).toEqual(before);
  });
});

describe("a change of formation", () => {
  // The 4-4-2's side has four at the back who play centre-back or full-back and four midfielders who
  // play centre or wide midfield: nobody plays wing back, so a 3-5-2's two wing back slots stay empty.
  it("S05.80 says who dropped out under the toolbar, and Undo takes the line away", async () => {
    const app = await openedPitch(IN_A_442);
    await pickFormation("3-5-2");
    const benched = savedOf(app).bench;
    expect(benched).toHaveLength(2);
    // IN_A_442 names each player by his code.
    const said = inOutWords({ cameIn: [], droppedOut: benched.map((code) => `Player ${code}`) })!;
    expect(screen.getByText(said)).toBeTruthy();

    await userEvent.click(undo());
    expect(screen.queryByText(said)).toBeNull();
  });

  it("S05.98 its line says nothing of stars, as a formation doesn't pick by them", async () => {
    await openedPitch(IN_A_442);
    await pickFormation("3-5-2");
    expect(screen.queryByText(/Picked on stars/)).toBeNull();
  });

  it("S05.81 marks each slot the squad can't fill in the preview, and says how many men short", async () => {
    await openedPitch(IN_A_442);
    const window = await previewed("3-5-2");
    expect(window.getByText(shortInPreviewWords(2))).toBeTruthy();
    expect(window.getAllByText(emptyInPreviewWords)).toHaveLength(2);
  });

  it("S05.81 leaves the eleven the preview showed once it is used", async () => {
    const app = await openedPitch(IN_A_442);
    const window = await previewed("3-5-2");
    const filled = 11 - window.getAllByText(emptyInPreviewWords).length;
    await userEvent.click(window.getByRole("button", { name: applyWords }));
    expect(savedOf(app).starters).toHaveLength(filled);
  });

  it("S05.81 says nothing is short where the squad fills the shape", async () => {
    await openedPitch(IN_A_442);
    const window = await previewed("4-4-2");
    expect(window.queryByText(emptyInPreviewWords)).toBeNull();
    expect(window.queryByText(/short/)).toBeNull();
  });
});
