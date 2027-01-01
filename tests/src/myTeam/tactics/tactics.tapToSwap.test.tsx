// My team's Tactics tab, tap to swap (`spec/12` S12.44; spec/05, Moving players; the team
// README's "Tap to swap, 10 Dec 2026"): one tap on a player opens his panel and picks him up at
// once, lighting who he can swap with; a tap on a lit player swaps them; the panel has no Move, and
// its cross puts him down. The rest of moving a player is in tactics.moving.test.tsx.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { whoseCardWords } from "../../../../src/myTeam/tactics/roleCard/words";
import { closeSelectedLabel, downLabel, leaveItWords, moreAboutRolesWords, selectionTableLabel, swapLabel, upLabel } from "../../../../src/myTeam/tactics/words";
import { TACTICS_GAMEWEEK } from "../../../support/src/tactics.harness";
import { ARRIZABALAGA, IN_A_442, SALIBA, SALIBAS_CELL, WHITE, allSwaps, benchOrder, blockOf, member, nothingToUndo, openedPitch, swap, swapNamed } from "../../../support/src/tacticsScreen.harness";

const panelOf = (name: string) => screen.queryByRole("region", { name });

describe("tap to swap (S12.44)", () => {
  it("S12.44: one tap on a starter opens his panel and lights the bench players he can swap with; the panel has no Move", async () => {
    await openedPitch();
    await userEvent.click(blockOf(SALIBA, SALIBAS_CELL));
    expect(blockOf(SALIBA, SALIBAS_CELL).getAttribute("aria-pressed")).toBe("true");
    expect(allSwaps()).toEqual([swapLabel(SALIBA.name, WHITE.name)]);
    const panel = panelOf(SALIBA.name)!;
    expect(within(panel).queryByRole("button", { name: `Move ${SALIBA.name}` })).toBeNull();
    expect(within(panel).queryByRole("button", { name: "Move" })).toBeNull();
  });

  it("S12.44: a second tap, on a lit player, swaps them", async () => {
    await openedPitch();
    await userEvent.click(blockOf(SALIBA, SALIBAS_CELL));
    await userEvent.click(within(screen.getByRole("table", { name: selectionTableLabel })).getByRole("button", { name: swapNamed(SALIBA.name, WHITE.name) }));
    expect(benchOrder()).toEqual([ARRIZABALAGA.name, SALIBA.name]);
  });

  it("S12.44: the cross puts him down and closes his panel, and so does a second tap on him", async () => {
    await openedPitch();
    await userEvent.click(blockOf(SALIBA, SALIBAS_CELL));
    await userEvent.click(screen.getByRole("button", { name: closeSelectedLabel(SALIBA.name) }));
    expect(allSwaps()).toEqual([]);
    expect(panelOf(SALIBA.name)).toBeNull();

    await userEvent.click(blockOf(SALIBA, SALIBAS_CELL));
    expect(allSwaps()).not.toEqual([]);
    await userEvent.click(blockOf(SALIBA, SALIBAS_CELL));
    expect(allSwaps()).toEqual([]);
    expect(panelOf(SALIBA.name)).toBeNull();
  });

  it("S05.93: his panel leaves what the instructions score to the Instructions panel, and the way to his roles opens his role card", async () => {
    await openedPitch();
    await userEvent.click(blockOf(SALIBA, SALIBAS_CELL));
    const panel = within(panelOf(SALIBA.name)!);
    expect(panel.queryByText(/Play out from the back/)).toBeNull();
    expect(screen.getByRole("region", { name: "Instructions" }).textContent).toMatch(/\+1 per 30/);
    await userEvent.click(panel.getByRole("button", { name: moreAboutRolesWords }));
    expect(screen.getByRole("region", { name: `${SALIBA.name} ${SALIBA.clubShortName}, ${SALIBA.clubName}${whoseCardWords}` })).toBeTruthy();
  });

  it("S05.45: one press on a role in a starter's panel plays him in it, and the panel stays open", async () => {
    const app = await openedPitch();
    await userEvent.click(blockOf(SALIBA, SALIBAS_CELL));
    const role = () => within(panelOf(SALIBA.name)!).getByRole("button", { name: /^No-nonsense centre-back/ });
    expect(role().getAttribute("aria-pressed")).toBe("false");
    await userEvent.click(role());
    expect(role().getAttribute("aria-pressed")).toBe("true");
    const { starters } = app.myTeam.lineupChanges.save.mock.lastCall![1];
    expect(starters.find(({ playerCode }) => playerCode === SALIBA.playerCode)?.role).toBe("noNonsenseCentreBack");
    // He is no longer in hand, so nobody is lit to swap with.
    expect(allSwaps()).toEqual([]);
  });

  it("S05.45: the role he plays, pressed in his panel, changes nothing: no save and no Undo step", async () => {
    const app = await openedPitch();
    await userEvent.click(blockOf(SALIBA, SALIBAS_CELL));
    await userEvent.click(within(panelOf(SALIBA.name)!).getByRole("button", { pressed: true }));
    expect(app.myTeam.lineupChanges.save).not.toHaveBeenCalled();
    expect(nothingToUndo()).toBe(true);
  });

  it("S05.45: a bench player's roles can't be pressed, as he stands in no slot", async () => {
    await openedPitch();
    await userEvent.click(within(screen.getByRole("table", { name: selectionTableLabel })).getByRole("button", { name: WHITE.name }));
    expect(panelOf(WHITE.name)!.querySelectorAll("[aria-pressed]")).toHaveLength(0);
  });

  it("S05.91: Tactics says what happens if he does nothing, until a move has something to say", async () => {
    // Eleven starting, as a short side says how many men short in its place (S05.99).
    const sub = member(12, "Player 12", ["ST"]);
    const { tactics } = IN_A_442;
    await openedPitch({ tactics: { ...tactics, squad: [...tactics.squad, sub], lineup: { ...tactics.lineup, bench: [sub.playerCode] } } });
    const said = leaveItWords(TACTICS_GAMEWEEK);
    expect(screen.getByText(said)).toBeTruthy();
    await swap(tactics.squad.find(({ positions }) => positions.includes("ST"))!, sub);
    expect(screen.queryByText(said)).toBeNull();
  });

  it("S05.91: says nothing of it while Away mode is on, as it picks the team", async () => {
    await openedPitch({ autoTeam: { on: true, endsAfter: null } });
    expect(screen.queryByText(leaveItWords(TACTICS_GAMEWEEK))).toBeNull();
  });

  it("S12.44: a bench player's panel keeps Up and Down", async () => {
    await openedPitch();
    await userEvent.click(within(screen.getByRole("table", { name: selectionTableLabel })).getByRole("button", { name: WHITE.name }));
    const panel = panelOf(WHITE.name)!;
    expect(within(panel).getByRole("button", { name: upLabel(WHITE.name) })).toBeTruthy();
    expect(within(panel).getByRole("button", { name: downLabel(WHITE.name) })).toBeTruthy();
    expect(allSwaps()).not.toEqual([]);
  });
});
