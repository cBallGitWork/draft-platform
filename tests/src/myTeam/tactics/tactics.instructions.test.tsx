// My team's Tactics tab: the two team instructions (spec/05, Team instructions; #990), picked side
// by side in the toolbar, each offering only what the formation's shape allows, and kept or
// switched when the formation changes.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { instructionLabel, INSTRUCTIONS_TITLE } from "../../../../src/myTeam/tactics/words";
import { league } from "../../../support/src/shell.harness";
import { FIRST_INSTRUCTION_POINTS, OPEN_PICKED } from "../../../support/src/tactics.harness";
import { openedPitch, pickFormation, SAVED } from "../../../support/src/tacticsScreen.harness";

const picker = (side: "attacking" | "defensive") => screen.getByRole("combobox", { name: instructionLabel(side) }) as HTMLSelectElement;
const options = (side: "attacking" | "defensive") => within(picker(side)).getAllByRole<HTMLOptionElement>("option");
const offered = (side: "attacking" | "defensive") => options(side).map((option) => option.value);
const pointsOf = (key: string) => FIRST_INSTRUCTION_POINTS.find(({ instruction }) => instruction === key)!;

describe("team instructions", () => {
  it("offers on each side only what the shape allows, on the picks held", async () => {
    // One at the back, one up top, nobody wide: Boot it is offered; Gung-ho, Get it wide, Press
    // high and Park the bus aren't, and Hold a high line is in no league's set (#1452).
    await openedPitch();
    expect(offered("attacking")).toEqual(["playOutFromTheBack", "bootItToTheBigMan", "shootOnSight"]);
    expect(offered("defensive")).toEqual(["clearIt", "getStuckIn", "keepItTightEarly"]);
    expect(picker("attacking").value).toBe(OPEN_PICKED.attacking);
    expect(picker("defensive").value).toBe(OPEN_PICKED.defensive);
  });

  it("saves a pick with the lineup, the other side kept", async () => {
    const app = await openedPitch();
    await userEvent.selectOptions(picker("attacking"), "shootOnSight");
    expect(app.myTeam.lineupChanges.save).toHaveBeenLastCalledWith(league.leagueId, {
      starters: SAVED.lineup.starters,
      bench: SAVED.lineup.bench,
      instructions: { attacking: "shootOnSight", defensive: OPEN_PICKED.defensive },
    });
  });

  it("switches a pick the new formation blocks to its default, and says so under the toolbar", async () => {
    const app = await openedPitch();
    await userEvent.selectOptions(picker("attacking"), "bootItToTheBigMan");
    await pickFormation("4-4-2");
    // After who came in and who dropped out (S05.80).
    expect(await screen.findByText(/Boot it to the big man needs one up top and no wingers: switched to Play out from the back$/)).toBeTruthy();
    expect(picker("attacking").value).toBe("playOutFromTheBack");
    expect(app.myTeam.lineupChanges.save.mock.lastCall![1].instructions).toEqual({ attacking: "playOutFromTheBack", defensive: OPEN_PICKED.defensive });
  });

  it("says so too for a formation picked in the formation window", async () => {
    await openedPitch();
    await userEvent.selectOptions(picker("attacking"), "bootItToTheBigMan");
    // Not among the Formation keys: picked in the window. Its front three has wingers.
    await pickFormation("3-4-3");
    expect(await screen.findByText(/Boot it to the big man needs one up top and no wingers: switched to Play out from the back$/)).toBeTruthy();
  });

  it("keeps a pick the new formation allows, with no line", async () => {
    await openedPitch();
    await userEvent.selectOptions(picker("defensive"), "getStuckIn");
    await pickFormation("5-3-2");
    expect(picker("defensive").value).toBe("getStuckIn");
    expect(screen.queryByText(/switched to/)).toBeNull();
  });

  it("shows only the two picked, what each rewards on one line and costs on the next", async () => {
    await openedPitch();
    const box = within(screen.getByRole("region", { name: INSTRUCTIONS_TITLE }));
    expect(box.getAllByRole("heading", { level: 3 }).map((name) => name.textContent)).toEqual(["Play out from the back Attacking", "Keep it tight early Defending"]);
    expect(box.getByText("Rewards a clean sheet at half-time")).toBeTruthy();
    expect(box.getByText("Costs goals let in before half-time")).toBeTruthy();
    // Boot it is offered, so it is in the toolbar's menu, never here.
    expect(box.queryByText(/Boot it/)).toBeNull();
  });

  it("S05.84 shows each offered instruction's gains and costs in its menu, before it is picked", async () => {
    await openedPitch();
    const { gains, costs } = pointsOf("shootOnSight");
    expect(options("attacking").find(({ value }) => value === "shootOnSight")!.textContent).toBe(`Shoot on sight (${[...gains, ...costs].join("; ")})`);
  });

  it("S05.84 shows the picked instruction's gains on one line and its costs on the next, after the words", async () => {
    await openedPitch();
    await userEvent.selectOptions(picker("defensive"), "getStuckIn");
    const side = within(within(screen.getByRole("region", { name: INSTRUCTIONS_TITLE })).getByRole("region", { name: "Defending" }));
    const { gains, costs } = pointsOf("getStuckIn");
    expect(costs).toHaveLength(3);
    expect(side.getByText(gains.join("; "))).toBeTruthy();
    expect(side.getByText(costs.join("; "))).toBeTruthy();
  });
});
