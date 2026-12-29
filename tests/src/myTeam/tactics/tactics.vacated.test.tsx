// My team's Tactics tab after a starter leaves the squad (spec/05, The pitch): his slot stays in the
// shape, empty, as Your eleven and the scorer read it, and the manager can get back to eleven.

import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { allFormationsWords, emptySlotLabel, instructionLabel, quickPickWords, savePresetWords } from "../../../../src/myTeam/tactics/words";
import { applyWords, planNameLabel, saveWords } from "../../../../src/myTeam/tactics/formationWindow/words";
import { openTactics } from "../../../support/src/tactics.harness";
import { IN_A_442, member, openedPitch, pickFormation, pitch, swap, undo } from "../../../support/src/tacticsScreen.harness";

const { squad, lineup } = IN_A_442.tactics;
/** The 4-4-2's left back, gone, and the free agent who came in for him, on the bench. */
const GONE_LEFT_BACK = lineup.starters.find(({ area }) => area === "defence")!;
const NEW = member(99, "Newman", ["CB", "FB"]);
const PRESS_HIGH = { attacking: "playOutFromTheBack", defensive: "pressHigh" };
const ONE_LEFT = openTactics({
  squad: [...squad.filter(({ playerCode }) => playerCode !== GONE_LEFT_BACK.playerCode), NEW],
  lineup: {
    ...lineup,
    starters: lineup.starters.filter((each) => each !== GONE_LEFT_BACK),
    bench: [NEW.playerCode],
    leftSquad: [GONE_LEFT_BACK.playerCode],
    joinedBench: [NEW.playerCode],
    vacated: [GONE_LEFT_BACK],
  },
  picked: PRESS_HIGH,
});
const MIDFIELDERS = lineup.starters.filter(({ area }) => area === "midfield").map(({ playerCode }) => squad.find((each) => each.playerCode === playerCode)!);
const [ONE_MIDFIELDER, OTHER_MIDFIELDER] = MIDFIELDERS;

const formationKey = () => screen.getByRole<HTMLInputElement>("radio", { name: "4-4-2" });
const emptySlot = () => within(pitch()).queryByRole("img", { name: emptySlotLabel(GONE_LEFT_BACK.area, GONE_LEFT_BACK.lane) });
const lastSaved = (app: Awaited<ReturnType<typeof openedPitch>>) => app.myTeam.lineupChanges.save.mock.lastCall![1];

describe("a starter gone from the squad", () => {
  it("leaves the formation named and pressed, and his slot marked empty", async () => {
    await openedPitch({ tactics: ONE_LEFT });
    expect(formationKey().checked).toBe(true);
    expect(emptySlot()).toBeTruthy();
  });

  it("leaves the slot and the formation through a move the server refuses, and its Undo", async () => {
    await openedPitch({ tactics: ONE_LEFT, saveAnswer: "A line-up starts 11. This one starts 10." });
    await swap(ONE_MIDFIELDER, OTHER_MIDFIELDER);
    expect(formationKey().checked).toBe(true);
    expect(emptySlot()).toBeTruthy();
    await userEvent.click(undo());
    expect(formationKey().checked).toBe(true);
    expect(emptySlot()).toBeTruthy();
  });

  it("Best XI fills his slot from the bench, so eleven save on the instructions picked", async () => {
    const app = await openedPitch({ tactics: ONE_LEFT });
    await userEvent.click(screen.getByRole("button", { name: quickPickWords }));
    expect(lastSaved(app).starters).toHaveLength(11);
    expect(lastSaved(app).instructions).toEqual(PRESS_HIGH);
    expect(emptySlot()).toBeNull();
    expect(formationKey().checked).toBe(true);
  });

  it("Best XI keeps the slot marked when nobody left can fill it", async () => {
    const noDefender = { ...NEW, positions: ["ST" as const] };
    await openedPitch({ tactics: { ...ONE_LEFT, squad: ONE_LEFT.squad.map((each) => (each.playerCode === NEW.playerCode ? noDefender : each)) } });
    await userEvent.click(screen.getByRole("button", { name: quickPickWords }));
    expect(emptySlot()).toBeTruthy();
    expect(formationKey().checked).toBe(true);
  });

  it("the formation in use, used again from the formation window, fills his slot", async () => {
    const app = await openedPitch({ tactics: ONE_LEFT });
    await userEvent.click(screen.getByRole("button", { name: allFormationsWords }));
    await userEvent.click(screen.getByRole("button", { name: applyWords }));
    expect(lastSaved(app).starters).toHaveLength(11);
    expect(lastSaved(app).instructions).toEqual(PRESS_HIGH);
    expect(emptySlot()).toBeNull();
  });

  it("leaves both instructions the whole shape offers on offer", async () => {
    const strikerGone = lineup.starters.find(({ area }) => area === "attack")!;
    await openedPitch({
      tactics: openTactics({
        squad: squad.filter(({ playerCode }) => playerCode !== strikerGone.playerCode),
        lineup: { ...lineup, starters: lineup.starters.filter((each) => each !== strikerGone), leftSquad: [strikerGone.playerCode], vacated: [strikerGone] },
        picked: PRESS_HIGH,
      }),
    });
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: instructionLabel("defensive") }).value).toBe("pressHigh");
  });

  it("while the tab is open and moves are made, his slot is marked from then on", async () => {
    const app = await openedPitch(IN_A_442);
    await swap(ONE_MIDFIELDER, OTHER_MIDFIELDER);
    act(() => app.myTeam.serverHolds(ONE_LEFT));
    expect(formationKey().checked).toBe(true);
    expect(emptySlot()).toBeTruthy();
  });

  it("S05.90 with the keeper gone, a change of formation keeps the empty goal in the shape, through Undo and back", async () => {
    const keeper = lineup.starters.find(({ area }) => area === "goalkeeper")!;
    await openedPitch({
      tactics: openTactics({
        squad: squad.filter(({ playerCode }) => playerCode !== keeper.playerCode),
        lineup: { ...lineup, starters: lineup.starters.filter((each) => each !== keeper), leftSquad: [keeper.playerCode], vacated: [keeper] },
      }),
    });
    const emptyGoal = () => within(pitch()).queryByRole("img", { name: emptySlotLabel("goalkeeper", "centre") });
    const key = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });
    const team = () => within(pitch()).getAllByRole("button", { name: /, / }).map((block) => block.getAttribute("aria-label"));
    await pickFormation("4-3-3");
    expect(key("4-3-3").checked).toBe(true);
    expect(emptyGoal()).toBeTruthy();
    const in433 = team();
    await swap(ONE_MIDFIELDER, OTHER_MIDFIELDER);
    await userEvent.click(undo());
    expect(emptyGoal()).toBeTruthy();
    expect(key("4-3-3").checked).toBe(true);
    await pickFormation("4-2-3-1");
    await pickFormation("4-3-3");
    expect(team()).toEqual(in433);
    expect(emptyGoal()).toBeTruthy();
  });

  it("Save preset… saves the whole formation, his slot on its role", async () => {
    const app = await openedPitch({ tactics: ONE_LEFT });
    await userEvent.click(screen.getByRole("button", { name: savePresetWords }));
    await userEvent.type(screen.getByLabelText(planNameLabel), "Flat four");
    await userEvent.click(screen.getByRole("button", { name: saveWords }));
    expect(app.myTeam.planChanges.save.mock.lastCall![2]).toHaveLength(11);
  });
});
