// My team's Tactics tab, Quick Pick (spec/05, Moving players; #849): the button fills the formation
// with the best eleven by stars, saved and undone as any other move. How it ranks is in
// quickPick.test.ts.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { bestXiWords, inOutWords, quickPickWords } from "../../../../src/myTeam/tactics/words";
import { league } from "../../../support/src/shell.harness";
import { OPEN_PICKED, TACTICS_GAMEWEEK, openTactics } from "../../../support/src/tactics.harness";
import { ARRIZABALAGA, RAYA, SQUAD, STARTERS, WHITE, at, openedPitch, swap, undo } from "../../../support/src/tacticsScreen.harness";

const STAR_KEEPER = { ...ARRIZABALAGA, stars: [{ area: "goalkeeper" as const, role: "sweeperKeeper", stars: 5 }] };
const RATED = openTactics({
  squad: SQUAD.map((member) => (member === ARRIZABALAGA ? STAR_KEEPER : member)),
  lineup: { fromGameweek: TACTICS_GAMEWEEK, starters: STARTERS, bench: [ARRIZABALAGA.playerCode, WHITE.playerCode], leftSquad: [], joinedBench: [], vacated: [] },
});

it("puts the best-starred player in each slot of the formation, on his best role, and saves it; Undo takes it back", async () => {
  const app = await openedPitch({ tactics: RATED });
  await userEvent.click(screen.getByRole("button", { name: quickPickWords }));

  expect(app.myTeam.lineupChanges.save).toHaveBeenLastCalledWith(league.leagueId, {
    // Arrizabalaga's five stars beat Raya's none; Saliba, Rice and Havertz have nobody better.
    starters: expect.arrayContaining([{ ...at(ARRIZABALAGA, { area: "goalkeeper", lane: "centre" }), role: "sweeperKeeper" }, ...STARTERS.slice(1)]),
    bench: [RAYA.playerCode, WHITE.playerCode],
    instructions: OPEN_PICKED,
  });
  expect(app.myTeam.lineupChanges.save.mock.lastCall?.[1].starters).toHaveLength(STARTERS.length);

  await userEvent.click(undo());
  expect(app.myTeam.lineupChanges.save).toHaveBeenLastCalledWith(league.leagueId, { starters: STARTERS, bench: [ARRIZABALAGA.playerCode, WHITE.playerCode], instructions: OPEN_PICKED });
});

const pressBestXi = () => userEvent.click(screen.getByRole("button", { name: quickPickWords }));

it("S05.77 says who came in and who dropped out until the next move, Undo's included", async () => {
  await openedPitch({ tactics: RATED });
  await pressBestXi();
  const said = `Picked on role stars. In: ${ARRIZABALAGA.name}. Out: ${RAYA.name}.`; // one-home-ok: pins the exact words a manager reads
  expect(screen.getByText(said)).toBeTruthy();

  await userEvent.click(undo());
  expect(screen.queryByText(said)).toBeNull();
});

it("S05.98 Best XI's line says it picks on stars when men change, when nobody does and when they only move", () => {
  expect(bestXiWords({ cameIn: ["Saka"], droppedOut: ["Palmer"], moved: false })).toBe("Picked on role stars. In: Saka. Out: Palmer."); // one-home-ok: pins the exact words a manager reads
  expect(bestXiWords({ cameIn: [], droppedOut: [], moved: false })).toMatch(/^Picked on role stars\. /);
  expect(bestXiWords({ cameIn: [], droppedOut: [], moved: true })).toMatch(/^Picked on role stars\. /);
});

it("S05.98 on the screen Best XI names stars; a swap's line doesn't", async () => {
  await openedPitch({ tactics: RATED });
  await pressBestXi();
  expect(screen.getByText(`Picked on role stars. In: ${ARRIZABALAGA.name}. Out: ${RAYA.name}.`)).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
  await userEvent.click(undo());
  expect(screen.queryByText(/Picked on role stars/)).toBeNull();
});

it("S05.88 a swap says who came in and who dropped out, and Undo says it the other way round", async () => {
  await openedPitch({ tactics: RATED });
  await swap(ARRIZABALAGA, RAYA);
  expect(screen.getByText(inOutWords({ cameIn: [ARRIZABALAGA.name], droppedOut: [RAYA.name] })!)).toBeTruthy();

  await userEvent.click(undo());
  expect(screen.getByText(inOutWords({ cameIn: [RAYA.name], droppedOut: [ARRIZABALAGA.name] })!)).toBeTruthy();
});

it("S05.88 says who came in and who dropped out while the manager was elsewhere", async () => {
  await openedPitch({ tactics: { ...RATED, sinceSet: { cameIn: ["Doku"], droppedOut: ["Eze"] } } });
  expect(screen.getByText("In: Doku. Out: Eze.")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
});

it("S05.77 says so when it changes nothing, and saves nothing", async () => {
  // Nobody in SAVED has stars, so Best XI moves nobody.
  const app = await openedPitch();
  await pressBestXi();
  expect(screen.getByText(bestXiWords({ cameIn: [], droppedOut: [], moved: false }))).toBeTruthy();
  expect(app.myTeam.lineupChanges.save).not.toHaveBeenCalled();
});

const noChanges = bestXiWords({ cameIn: [], droppedOut: [], moved: false });
const bestXiSaid = bestXiWords({ cameIn: [ARRIZABALAGA.name], droppedOut: [RAYA.name], moved: false });

it("S05.96 Best XI pressed again with nothing to change leaves who came in and who dropped out, and saves nothing", async () => {
  const app = await openedPitch({ tactics: RATED });
  await pressBestXi();
  app.myTeam.lineupChanges.save.mockClear();
  await pressBestXi();
  await pressBestXi();
  expect(screen.getByText(bestXiSaid)).toBeTruthy();
  expect(screen.queryByText(noChanges)).toBeNull();
  expect(app.myTeam.lineupChanges.save).not.toHaveBeenCalled();
});

it("S05.96 after a swap or an Undo, Best XI says its own line, not the move's", async () => {
  await openedPitch({ tactics: RATED });
  await pressBestXi();
  await userEvent.click(undo());
  await pressBestXi();
  expect(screen.getByText(bestXiSaid)).toBeTruthy();

  await userEvent.click(undo());
  await swap(ARRIZABALAGA, RAYA);
  await pressBestXi();
  expect(screen.getByText(noChanges)).toBeTruthy();
  expect(screen.queryByText(inOutWords({ cameIn: [ARRIZABALAGA.name], droppedOut: [RAYA.name] })!)).toBeNull();
});
