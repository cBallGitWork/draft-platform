// The grey no-game chip on the Squad tab (spec/05 S05.57, S05.58, S05.59): on the squad list, and on
// Your eleven's pitch and bench, for a man whose club has no match in the gameweek still to play.

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { elevenBenchLabel, elevenPitchLabel, elevenPlayerLabel } from "../../../../src/myTeam/squad/words";
import { noGameWords } from "../../../../src/shared/words";
import { openSquad, PALMER, RAYA, rows, SAKA, squadOf, tacticsWith } from "../../../support/src/squadTab.harness";
import { KEEPER_CELL } from "../../../support/convex/lineup.harness";

const WINGER = { area: "attackingMidfield", lane: "right" } as const;

describe("a man with no game", () => {
  it("S05.58: carries the grey chip on the squad list, and nobody else does", async () => {
    openSquad({ squad: squadOf([SAKA, { ...PALMER, noGame: true }]) });
    await screen.findByRole("table");
    const [palmer, saka] = rows();
    expect(within(palmer).getByTitle(noGameWords)).toBeTruthy();
    expect(within(saka).queryByTitle(noGameWords)).toBeNull();
  });

  it("S05.58: carries it on the pitch and the bench", async () => {
    const players = [{ ...SAKA, noGame: true }, { ...PALMER, noGame: true }, RAYA];
    // Saka on the right wing and Raya in goal; Palmer on the bench.
    openSquad({ squad: squadOf(players), tactics: tacticsWith(players, [[players[0], WINGER], [RAYA, KEEPER_CELL]]) });
    const pitch = await screen.findByRole("list", { name: elevenPitchLabel });
    const marked = (scope: HTMLElement, name: string, points: string) =>
      within(within(scope).getByRole("listitem", { name: elevenPlayerLabel(name, points) })).queryByTitle(noGameWords);
    expect(marked(pitch, "Saka", "42")).toBeTruthy();
    expect(marked(pitch, "Raya", "42")).toBeNull();
    expect(marked(screen.getByRole("list", { name: elevenBenchLabel }), "Palmer", "—")).toBeTruthy();
  });

  it("S05.57: shows his injury instead when he is out too", async () => {
    openSquad({ squad: squadOf([{ ...PALMER, availability: "out", availabilityReason: "Hamstring Injury", noGame: true }]) });
    await screen.findByRole("table");
    const [palmer] = rows();
    expect(within(palmer).getByTitle("Out: Hamstring Injury")).toBeTruthy();
    expect(within(palmer).queryByTitle(noGameWords)).toBeNull();
  });
});
