// A classic league's matchup (spec/22 S22.8, S22.22): the men in their positions' rows, a sub in his
// own position's, each read out by his position with no role, no runs switch and no Role column.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import type { Line } from "../../../convex/shared/lineNames";
import { gameModeOf } from "../../../convex/rules/gameMode";
import { runsWords } from "../../../src/myTeam/tactics/words";
import { sidePitchLabel } from "../../../src/matchup/words";
import { finished, headToHead, slot, subbed, teamSide } from "../../support/src/matchup.harness";
import { openMatchup, tileOf } from "../../support/src/matchupScreen.harness";

const classicMan = (name: string, line: Line, rest: Parameters<typeof slot>[1] = {}) => ({ ...slot(name, { status: finished, points: 2, line, ...rest }), role: null });
const TEAM = teamSide(
  "Team 1",
  // Saka's cell is in midfield, but he plays AM.
  [classicMan("Raya", "GK", { area: "goalkeeper" }), classicMan("Saliba", "DEF", { area: "defence" }), classicMan("Saka", "AM"), classicMan("Rice", "CM", { counts: false, autoSub: subbed("off", "Havertz") })],
  [classicMan("Havertz", "FWD", { autoSub: subbed("on", "Rice") })],
);

async function opened() {
  const matchup = headToHead({ kind: "scored", team: TEAM, opponent: teamSide("Team 2", [], []) });
  openMatchup({ matchup: { ...matchup, mode: gameModeOf({ format: "headToHead", classic: true }) } });
  return screen.findByRole("group", { name: sidePitchLabel("Team 1") });
}

it("S22.22 stands each man in his position's row, forwards at the top, a sub in his own", async () => {
  const tiles = within(await opened()).getAllByRole("listitem");
  expect(tiles.map((tile) => tile.getAttribute("aria-label")!.split(",").slice(0, 2).join(","))).toEqual(["Havertz, FWD", "Saka, AM", "Saliba, DEF", "Raya, GK"]);
});

it("S22.8 has no runs to switch off, and names his position, not a role, in his breakdown", async () => {
  const pitch = await opened();
  expect(screen.queryByRole("checkbox", { name: runsWords })).toBeNull();
  expect(screen.queryByRole("button", { name: runsWords })).toBeNull();
  await userEvent.click(within(pitch).getByRole("button", { name: tileOf("Saka") }));
  expect(screen.getAllByText("AM").length).toBeGreaterThan(0);
});
