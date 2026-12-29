// A classic league's Tactics tab (spec/22, The lineup; the approved classic Tactics pictures): the
// strip of each position's count against its limits, a tap that picks a player up and lights who he
// can swap with, a refused swap in words, his scoring by his position's row, and one with no
// position kept on the bench.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Line } from "../../../../../convex/shared/lineNames";
import { FIRST_RULES, lineLimitsOf } from "../../../../../convex/rules/firstRules";
import type { Cell } from "../../../../../convex/lineup/pitch";
import type { Position } from "../../../../../convex/positions/positionTables";
import type { OpenTactics } from "../../../../../src/myTeam/tactics/seam";
import { classicRefusalWords, limitWords, positionsStripLabel, bringOnLabel, scoresAsHead } from "../../../../../src/myTeam/tactics/classic/words";
import { allFormationsWords, downLabel, inOutWords, quickPickWords, swapInTableLabel, swapLabel, undoWords } from "../../../../../src/myTeam/tactics/words";
import { leftLeagueWords, noPositionWords } from "../../../../../src/shared/words";
import { A_LEAGUE_ID } from "../../../../support/src/convexReact.harness";
import { openTactics, TACTICS_GAMEWEEK } from "../../../../support/src/tactics.harness";
import { benchOrder, drag, member, openTacticsTab, pitch, rowOf, type Member } from "../../../../support/src/tacticsScreen.harness";

const inLine = (code: number, name: string, position: Position, line: Line | null): Member => ({ ...member(code, name, [position]), line });
const RAYA_GK = inLine(1, "Raya", "GK", "GK");
const BACKS = ["Saliba", "Gabriel", "Timber"].map((name, index) => inLine(2 + index, name, "CB", "DEF"));
const RICE_CM = inLine(5, "Rice", "CM", "CM");
const MERINO = inLine(6, "Merino", "CM", "CM");
const WINGERS = ["Saka", "Odegaard", "Eze", "Trossard"].map((name, index) => inLine(7 + index, name, "W", "AM"));
const HAVERTZ_FWD = inLine(11, "Havertz", "ST", "FWD");
const CLASSIC_ELEVEN = [RAYA_GK, ...BACKS, RICE_CM, MERINO, ...WINGERS, HAVERTZ_FWD];
const MADUEKE = inLine(12, "Madueke", "W", "AM");
const WHITE_DEF = inLine(13, "White", "FB", "DEF");
const NEWBOY = inLine(14, "Newboy", "ST", null);
const BENCH = [MADUEKE, WHITE_DEF, NEWBOY];
/** A cell for each starter: a lineup holds one, and classic reads none of them. */
const CELLS: readonly Cell[] = [
  { area: "goalkeeper", lane: "centre" },
  ...(["leftCentre", "centre", "rightCentre"] as const).map((lane) => ({ area: "defence", lane }) as const),
  ...(["leftCentre", "rightCentre"] as const).map((lane) => ({ area: "midfield", lane }) as const),
  ...(["left", "leftCentre", "rightCentre", "right"] as const).map((lane) => ({ area: "attackingMidfield", lane }) as const),
  { area: "attack", lane: "centre" },
];
const classicLineupOf = (starters: readonly Member[], bench: readonly Member[]): OpenTactics["lineup"] => ({
  fromGameweek: TACTICS_GAMEWEEK,
  starters: starters.map(({ playerCode }, index) => ({ playerCode, ...CELLS[index]! })),
  bench: bench.map(({ playerCode }) => playerCode),
  leftSquad: [],
  joinedBench: [],
  vacated: [],
});
const CLASSIC = openTactics({ squad: [...CLASSIC_ELEVEN, ...BENCH], lineup: classicLineupOf(CLASSIC_ELEVEN, BENCH), lineLimits: lineLimitsOf(FIRST_RULES), mode: { ...openTactics().mode, classic: true } });

async function opened(tactics: OpenTactics = CLASSIC) {
  const app = openTacticsTab({ tactics });
  await screen.findByRole("group", { name: /pitch/i });
  return app;
}
const onPitch = (player: Member) => within(pitch()).getByRole("button", { name: new RegExp(`^${player.name}`) });
const tapRow = (player: Member) => userEvent.click(within(rowOf(player)).getByRole("button"));
/** Every lit player's name on the pitch. */
const lit = (picked: Member) => CLASSIC_ELEVEN.filter(({ name }) => within(pitch()).queryByRole("button", { name: new RegExp(`${swapLabel(picked.name, name)}$`) }) !== null).map(({ name }) => name);

describe("a classic league's Tactics tab", () => {
  it("S22.8, S22.9: each position's count against its limits, and no formations or Best XI", async () => {
    await opened();
    const strip = screen.getByRole("list", { name: positionsStripLabel });
    const { GK, DEF, CM, AM, FWD } = lineLimitsOf(FIRST_RULES);
    expect(within(strip).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      `GK1${limitWords(GK)}`, `DEF3${limitWords(DEF)}`, `CM2${limitWords(CM)}`, `AM4${limitWords(AM)}`, `FWD1${limitWords(FWD)}`,
    ]);
    expect(limitWords(GK)).toBe("(1)");
    expect(limitWords(DEF)).toBe("(3 to 5)");
    expect(screen.queryByRole("button", { name: allFormationsWords })).toBeNull();
    expect(screen.queryByRole("button", { name: quickPickWords })).toBeNull();
  });

  it("S22.9: a tap on a bench player lights only those he can come on for", async () => {
    await opened();
    // Four attacking midfielders is the most: he comes on for one of them alone.
    await tapRow(MADUEKE);
    expect(lit(MADUEKE)).toEqual(WINGERS.map(({ name }) => name));
    // A defender for anyone but the keeper and the only forward.
    await tapRow(WHITE_DEF);
    expect(lit(WHITE_DEF)).toEqual([...BACKS, RICE_CM, MERINO, ...WINGERS].map(({ name }) => name));
  });

  it("S22.8: a tap on a lit player swaps them, the starter taking his bench place; it saves with no instructions, and Undo takes it back", async () => {
    const { myTeam } = await opened();
    await tapRow(WHITE_DEF);
    await userEvent.click(onPitch(RICE_CM));
    expect(benchOrder()).toEqual([MADUEKE.name, RICE_CM.name, NEWBOY.name]);
    expect(myTeam.lineupChanges.save).toHaveBeenLastCalledWith(A_LEAGUE_ID, {
      starters: classicLineupOf(CLASSIC_ELEVEN, BENCH).starters.map((starter) => (starter.playerCode === RICE_CM.playerCode ? { ...starter, playerCode: WHITE_DEF.playerCode } : starter)),
      bench: [MADUEKE.playerCode, RICE_CM.playerCode, NEWBOY.playerCode],
    });
    expect(screen.getByText(inOutWords({ cameIn: [WHITE_DEF.name], droppedOut: [RICE_CM.name] })!)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: undoWords }));
    expect(benchOrder()).toEqual(BENCH.map(({ name }) => name));
  });

  it("S22.9: a swap past a limit is refused in words, and nothing is saved", async () => {
    const { myTeam } = await opened();
    drag(rowOf(MADUEKE), onPitch(HAVERTZ_FWD));
    expect(screen.getByText("Havertz can't come off for Madueke: FWD needs at least 1.")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
    drag(rowOf(MADUEKE), onPitch(RICE_CM));
    expect(screen.getByText("Madueke can't come on for Rice: AM allows at most 4.")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
    expect(myTeam.lineupChanges.save).not.toHaveBeenCalled();
  });

  it("S22.9: a tap on one he can't swap with says which limit, and leaves him in hand", async () => {
    await opened();
    await tapRow(MADUEKE);
    await userEvent.click(onPitch(HAVERTZ_FWD));
    expect(screen.getByRole("alert").textContent).toBe(classicRefusalWords({ kind: "tooFew", line: "FWD", limit: 1 }, MADUEKE.name, HAVERTZ_FWD.name));
    expect(lit(MADUEKE)).not.toEqual([]);
  });

  it("lights no row in the Selection table, only players on the pitch", async () => {
    await opened();
    await userEvent.click(onPitch(RICE_CM));
    expect(screen.queryByRole("button", { name: swapInTableLabel(RICE_CM.name, WHITE_DEF.name) })).toBeNull();
  });

  it("S22.8: a starter dragged onto a bench row he can swap with swaps them", async () => {
    await opened();
    drag(onPitch(RICE_CM), rowOf(WHITE_DEF));
    expect(benchOrder()).toEqual([MADUEKE.name, RICE_CM.name, NEWBOY.name]);
  });

  it("S22.21: a player with no position has an empty chip, no scoring, and can't come on", async () => {
    await opened();
    expect(within(rowOf(NEWBOY)).getByTitle(noPositionWords)).toBeTruthy();
    await tapRow(NEWBOY);
    expect(lit(NEWBOY)).toEqual([]);
    expect(within(screen.getByRole("region", { name: NEWBOY.name })).queryByRole("table")).toBeNull();
    drag(rowOf(NEWBOY), onPitch(HAVERTZ_FWD));
    expect(screen.getByRole("alert").textContent).toBe(classicRefusalWords({ kind: "noLine", playerCode: NEWBOY.playerCode }, NEWBOY.name, HAVERTZ_FWD.name));
  });

  it("S22.19: his panel scores him by his position's row", async () => {
    await opened();
    await tapRow(MADUEKE);
    const panel = screen.getByRole("region", { name: MADUEKE.name });
    expect(within(panel).getByText(scoresAsHead("AM"))).toBeTruthy();
    expect(within(panel).queryByText(/Clean sheet/)).toBeNull();
  });

  it("S12.4: his panel says he has left the Premier League, as a normal league's does (#4502)", async () => {
    const gone = { ...MADUEKE, gone: true };
    await opened(openTactics({ ...CLASSIC, squad: [...CLASSIC_ELEVEN, gone, WHITE_DEF, NEWBOY] }));
    await tapRow(gone);
    expect(within(screen.getByRole("region", { name: gone.name })).getByText(leftLeagueWords)).toBeTruthy();
  });

  it("S22.11: Down moves a bench player one place along the auto-sub order", async () => {
    await opened();
    await tapRow(MADUEKE);
    await userEvent.click(screen.getByRole("button", { name: downLabel(MADUEKE.name) }));
    expect(benchOrder()).toEqual([WHITE_DEF.name, MADUEKE.name, NEWBOY.name]);
  });

  it("S22.9: with ten men, a bench player comes on into the empty place, and the strip says so until he does", async () => {
    const ten = CLASSIC_ELEVEN.filter((player) => player !== MERINO);
    await opened({ ...CLASSIC, squad: [...ten, ...BENCH], lineup: classicLineupOf(ten, BENCH) });
    expect(screen.getByText("A man short")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
    // A fifth attacking midfielder would be one too many.
    await tapRow(MADUEKE);
    expect(screen.queryByRole("button", { name: bringOnLabel(MADUEKE.name) })).toBeNull();
    await tapRow(WHITE_DEF);
    await userEvent.click(screen.getByRole("button", { name: bringOnLabel(WHITE_DEF.name) }));
    expect(screen.queryByText("A man short")).toBeNull(); // one-home-ok: pins the exact words a manager reads
    expect(benchOrder()).toEqual([MADUEKE.name, NEWBOY.name]);
  });

  it("S22.9: an eleven a changed limit leaves outside says which, and a move that mends it is allowed", async () => {
    const limits = { ...lineLimitsOf(FIRST_RULES), AM: { minimum: 0, maximum: 3 } };
    await opened({ ...CLASSIC, lineLimits: limits });
    expect(screen.getByText("The league allows at most 3 AM. You have 4.")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
    await tapRow(WHITE_DEF);
    await userEvent.click(onPitch(WINGERS[0]!));
    expect(screen.queryByText("The league allows at most 3 AM. You have 4.")).toBeNull(); // one-home-ok: pins the exact words a manager reads
  });
});
