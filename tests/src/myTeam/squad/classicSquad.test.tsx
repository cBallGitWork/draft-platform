// The Squad tab in a classic league (spec/22 S22.8, S22.22): a player's panel says he's starting,
// with no role rows and nothing to set, and Your XI stands him in his position's row.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { gameModeOf } from "../../../../convex/rules/gameMode";
import { elevenPitchLabel, openPanelLabel, panelRows, setRoleWords, startingWords, withoutRolePointsWords } from "../../../../src/myTeam/squad/words";
import { seasonPointsHead } from "../../../../src/shared/words";
import { columnHeadIn } from "../../../support/src/columnHeads";
import { openSquad, PALMER, RAYA, SAKA, squadOf, tacticsWith, type Row } from "../../../support/src/squadTab.harness";

const mode = gameModeOf({ format: "headToHead", classic: true });
const LINES = new Map([[SAKA.playerId, "AM"], [RAYA.playerId, "GK"], [PALMER.playerId, "AM"]] as const);
const PLAYERS: Row[] = [RAYA, SAKA, PALMER].map((row) => ({ ...row, positions: [LINES.get(row.playerId)!] }));

it("S22.8 says he starts, without a slot, a role or a link to set one", async () => {
  const tactics = tacticsWith(PLAYERS, [[PLAYERS[0]!, { area: "goalkeeper", lane: "centre" }], [PLAYERS[1]!, { area: "attack", lane: "right" }]]);
  openSquad({
    squad: { ...squadOf(PLAYERS), mode },
    tactics: { ...tactics, mode, squad: tactics.squad.map((member) => ({ ...member, line: LINES.get(member.playerId)! })) },
  });
  const pitch = await screen.findByRole("group", { name: elevenPitchLabel });
  // Saka's cell is in attack; his row is AM's, between the empty forwards' and Raya's.
  expect(within(pitch).getAllByRole("listitem").map((tile) => tile.getAttribute("aria-label")!.split(",")[0])).toEqual(["Saka", "Raya"]);

  await userEvent.click(screen.getByRole("button", { name: openPanelLabel("Saka") }));
  expect(screen.getByText(startingWords)).toBeTruthy();
  expect(screen.getByRole("region", { name: "Saka" }).textContent).not.toContain(withoutRolePointsWords);
  expect(columnHeadIn(screen.getByRole("table"), seasonPointsHead).getAttribute("title")).toBe(seasonPointsHead.long);
  expect(screen.queryByText(panelRows.bestRole)).toBeNull();
  expect(screen.queryByText(panelRows.rolePoints)).toBeNull();
  expect(screen.queryByRole("link", { name: setRoleWords })).toBeNull();
});
