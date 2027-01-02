// The squad number box in a player's season panel on My team's Squad tab (#13; spec/05, Squad
// numbers): what it holds, when it sends, and how a refusal is said. The rest of the tab:
// squad.test.tsx.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { numberLabel, numberRefusedWords, openPanelLabel } from "../../../../src/myTeam/squad/words";
import { league } from "../../../support/src/shell.harness";
import { cells, openSquad, PALMER, rows, SAKA, squadOf } from "../../../support/src/squadTab.harness";

describe("squad numbers (#13)", () => {
  const box = (name: string) => screen.getByRole<HTMLInputElement>("combobox", { name: numberLabel(name) });
  /** Opens his season panel, where his number is changed. */
  const openPanel = (name: string) => userEvent.click(screen.getByRole("button", { name: openPanelLabel(name) }));
  const retype = async (name: string, typed: string) => {
    await userEvent.clear(box(name));
    if (typed !== "") await userEvent.type(box(name), typed);
  };

  it("each box holds the number his manager gave him, empty while he has none", async () => {
    openSquad({ squad: squadOf([SAKA, PALMER]) });
    await screen.findByRole("table");
    await openPanel("Saka");
    expect(box("Saka").value).toBe("7");
    await openPanel("Palmer");
    expect(box("Palmer").value).toBe("");
  });

  it("a number changed elsewhere shows in his box at once", async () => {
    const app = openSquad({ squad: squadOf([SAKA, PALMER]) });
    await screen.findByRole("table");
    await openPanel("Saka");
    app.myTeam.serverHoldsSquad(squadOf([{ ...SAKA, number: 9 }, { ...PALMER, number: 4 }]));
    expect(box("Saka").value).toBe("9");
    expect(cells(rows()[1])[0]).toBe("9");
  });

  it("a number typed is sent when the box is left, or Enter is pressed", async () => {
    const app = openSquad({ squad: squadOf([SAKA, PALMER]) });
    await screen.findByRole("table");
    await openPanel("Palmer");
    await retype("Palmer", "10");
    await userEvent.tab();
    expect(app.myTeam.useSquadNumbers().set).toHaveBeenLastCalledWith(league.leagueId, PALMER.playerId, 10);
    await openPanel("Saka");
    await retype("Saka", "11{Enter}");
    expect(app.myTeam.useSquadNumbers().set).toHaveBeenLastCalledWith(league.leagueId, SAKA.playerId, 11);
  });

  it("an emptied box takes his number away and shows the one his shirt wears then, and one left as it was sends nothing", async () => {
    const app = openSquad({ squad: squadOf([SAKA, PALMER]) });
    await screen.findByRole("table");
    await openPanel("Palmer");
    await userEvent.click(box("Palmer"));
    await userEvent.tab();
    expect(app.myTeam.useSquadNumbers().set).not.toHaveBeenCalled();
    await openPanel("Saka");
    await retype("Saka", "");
    await userEvent.tab();
    expect(app.myTeam.useSquadNumbers().set).toHaveBeenCalledWith(league.leagueId, SAKA.playerId, null);
    // Made, it shows what the squad read holds: still 7, as his club's number was the 7 his
    // manager gave him (#13: an emptied number goes back to his club's).
    expect(box("Saka").value).toBe("7");
  });

  it("an emptied box shows his club's number once the server holds it, or stays empty with none (#13)", async () => {
    const app = openSquad({ squad: squadOf([SAKA, PALMER]) });
    await screen.findByRole("table");
    await openPanel("Saka");
    await retype("Saka", "");
    await userEvent.tab();
    app.myTeam.serverHoldsSquad(squadOf([{ ...SAKA, number: 23 }, PALMER]));
    expect(box("Saka").value).toBe("23");
    await retype("Saka", "");
    await userEvent.tab();
    app.myTeam.serverHoldsSquad(squadOf([{ ...SAKA, number: null }, PALMER]));
    expect(box("Saka").value).toBe("");
  });

  it("a number made shows as it was taken: 07 as 7", async () => {
    openSquad({ squad: squadOf([PALMER]) });
    await screen.findByRole("table");
    await openPanel("Palmer");
    await retype("Palmer", "07");
    await userEvent.tab();
    expect(box("Palmer").value).toBe("7");
  });

  it("a number refused says why, in the server's words, and the box goes back to the one held", async () => {
    const refusal = "A squad number is a whole number from 1 to 99.";
    const app = openSquad({ squad: squadOf([SAKA]), numberAnswer: refusal });
    await screen.findByRole("table");
    await openPanel("Saka");
    await retype("Saka", "100");
    await userEvent.tab();
    expect(app.myTeam.useSquadNumbers().set).toHaveBeenCalledWith(league.leagueId, SAKA.playerId, 100);
    expect(await screen.findByText(numberRefusedWords("Saka", refusal))).toBeTruthy();
    expect(box("Saka").value).toBe("7");
  });

  it("S05.68: a number refused as his row is left for another's is still said on the tab, naming him (#4169)", async () => {
    const refusal = "A squad number is a whole number from 1 to 99.";
    openSquad({ squad: squadOf([SAKA, PALMER]), numberAnswer: refusal });
    await screen.findByRole("table");
    await openPanel("Saka");
    await retype("Saka", "100");
    // Pressing Palmer's row leaves Saka's box, which sends it, and closes Saka's panel.
    await openPanel("Palmer");
    expect(screen.queryByRole("combobox", { name: numberLabel("Saka") })).toBeNull();
    expect((await screen.findByRole("alert")).textContent).toBe(numberRefusedWords("Saka", refusal));
  });

  it("the box offers every number a manager can give, 1 to 99", async () => {
    openSquad({ squad: squadOf([SAKA]) });
    await screen.findByRole("table");
    await openPanel("Saka");
    const list = document.getElementById(box("Saka").getAttribute("list")!)!;
    const offered = Array.from(list.querySelectorAll("option"), (option) => Number(option.value));
    expect([offered[0], offered.at(-1), offered.length]).toEqual([1, 99, 99]);
  });
});
