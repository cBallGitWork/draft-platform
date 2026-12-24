// My team's Tactics tab, a change of formation (#3799): the line under the toolbar says who came in
// and who dropped out, as Best XI's does, and the formation window's preview shows the eleven the
// formation leaves, a slot nobody can fill marked empty before it is used.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { applyWords, backGroupPattern, emptyInPreviewWords, shortInPreviewWords, WINDOW_TITLE } from "../../../../src/myTeam/tactics/formationWindow/words";
import { allFormationsWords, inOutWords } from "../../../../src/myTeam/tactics/words";
import { IN_A_442, openedPitch, pickFormation, undo } from "../../../support/src/tacticsScreen.harness";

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
