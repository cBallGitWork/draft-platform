// The preview's classic league (`?classic` beside `?preview=`; spec/22 S22.22): every screen's
// made-up players show one of the five positions, never W or CB. Loaded afresh, as the switch is
// read on load.

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { isLine } from "../../../convex/shared/lineNames";

const leagueId = "preview-pro-league" as never;

beforeEach(() => {
  window.history.replaceState(null, "", "/?preview=manager&classic");
  vi.resetModules();
});
afterEach(() => window.history.replaceState(null, "", "/"));

it("S22.22 shows a classic position for every player on the squad, in Scouting and on the draft's lists", async () => {
  const [{ previewMyTeam }, { previewPlayers }, { previewListsPlayers }] = await Promise.all([
    import("../../../src/myTeam/preview"),
    import("../../../src/scouting/preview"),
    import("../../../src/draft/previewLists"),
  ]);
  const squad = previewMyTeam.useTeamSquad(leagueId)!;
  expect(squad.mode.classic).toBe(true);
  const shown = [...squad.players, ...previewPlayers].flatMap(({ positions }) => positions);
  expect(shown.length).toBeGreaterThan(0);
  expect([...shown, ...previewListsPlayers.map(({ position }) => position!)].filter((position) => !isLine(position))).toEqual([]);
});
