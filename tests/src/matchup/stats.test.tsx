// The matchup's Stats view beside the vidiprinter (spec/10 S10.14 to S10.16; the approved
// 1440-stats picture, #2334): both teams' players in a dense table, starters then the bench greyed
// and not counted, each with his minutes, a column for each stat the league scores, his role's
// points and his total; the vidiprinter first while anyone is still to finish, Stats once the
// gameweek is over; a row opening his breakdown as his tile does.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { MatchBreakdown } from "../../../convex/matchup/matchupShape";
import { closeBreakdownLabel, statsBenchWords, statsColumnWords, statsTableLabel, STATS_TITLE, VIDIPRINTER_TITLE } from "../../../src/matchup/words";
import { finished, headToHead, slot, teamSide } from "../../support/src/matchup.harness";
import { openMatchup } from "../../support/src/matchupScreen.harness";

const PRICED_FOR_ALL = { by: "all" } as const;
const GOALS = { stat: "goals_scored", shortCode: "G", name: "Goals scored" };
const ASSISTS = { stat: "assists", shortCode: "A", name: "Assists" };

/** His one match: `minutes` played, goals at 4 and assists at 3 each, and his role's line. */
const match = (minutes: number, goals: number, assists: number, rolePoints: number): MatchBreakdown => ({
  fixtureCode: 1,
  kickoff: null,
  home: "MCI",
  away: "BRE",
  score: null,
  points: goals * 4 + assists * 3 + rolePoints,
  minutes,
  counted: true,
  categories: [
    { ...GOALS, points: goals * 4, why: { actions: goals, value: { shape: "perAction", points: 4 }, pricedBy: PRICED_FOR_ALL, cut: null } },
    { ...ASSISTS, points: assists * 3, why: { actions: assists, value: { shape: "perAction", points: 3 }, pricedBy: PRICED_FOR_ALL, cut: null } },
  ],
  role: { name: "Poacher", points: rolePoints, sides: [] },
  override: null,
});

const CITY = { name: "Manchester City", shortName: "MCI" };
const HAALAND = slot("Haaland", { area: "attack", club: CITY, status: finished, points: 11, breakdown: [match(90, 2, 0, 3)] });
const SANCHEZ = slot("Sanchez", { area: "defence", status: finished, points: 2, counts: false, breakdown: [match(90, 0, 0, 0)] });
const WOOD = slot("Wood", { area: "attack", status: finished, points: 3, breakdown: [match(67, 0, 1, 0)] });

const scored = (overrides: { wood?: typeof WOOD } = {}) =>
  headToHead({
    kind: "scored",
    team: teamSide("Saka Potatoes", [HAALAND], [SANCHEZ], 11),
    opponent: teamSide("Kroos Control", [overrides.wood ?? WOOD], [], 3),
    stats: [GOALS, ASSISTS],
  });

const rowsOf = (teamName: string) =>
  within(screen.getByRole("table", { name: statsTableLabel(teamName) }))
    .getAllByRole("row")
    .map((row) => [...row.querySelectorAll("th, td")].map((cell) => cell.textContent));

describe("the matchup's Stats view", () => {
  it("S10.14: shows both teams' starters then the bench, not counted, each with his minutes, the league's stat columns, his role's points and his total", async () => {
    openMatchup({ matchup: scored() });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    const { position, player, minutes, role, points } = statsColumnWords;
    expect(rowsOf("Saka Potatoes")).toEqual([
      [position.short, player.short, minutes.short, "G", "A", role.short, points.short],
      ["ST", "Haaland MCI", "90", "2", "", "+3", "11"],
      [statsBenchWords],
      ["CB", "Sanchez", "90", "", "", "", "2"],
    ]);
    expect(rowsOf("Kroos Control").slice(1)).toEqual([["ST", "Wood", "67", "", "1", "", "3"]]);
    // Each code's full name on hover (spec/14 S14.30).
    expect(screen.getAllByRole("columnheader", { name: /Goals scored/ })[0].title).toBe("Goals scored");
  });

  it("S10.15: opens on the vidiprinter while anyone is still to finish, Stats a tap away", async () => {
    openMatchup({ matchup: scored({ wood: { ...WOOD, status: { kind: "yetToPlay", fixtureCode: 1, kickoff: null } } }) });
    expect((await screen.findByRole("button", { name: VIDIPRINTER_TITLE })).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByRole("table", { name: statsTableLabel("Saka Potatoes") })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: STATS_TITLE }));
    expect(screen.getByRole("table", { name: statsTableLabel("Saka Potatoes") })).toBeTruthy();
  });

  it("S10.15: opens on Stats once the gameweek is over", async () => {
    openMatchup({ matchup: scored() });
    expect((await screen.findByRole("button", { name: STATS_TITLE })).getAttribute("aria-pressed")).toBe("true");
  });

  it("S10.16: tapping a player's row opens his breakdown, as tapping his tile does", async () => {
    openMatchup({ matchup: scored() });
    const table = await screen.findByRole("table", { name: statsTableLabel("Kroos Control") });
    await userEvent.click(within(table).getByRole("button", { name: /Wood/ }));
    expect(screen.getByRole("button", { name: closeBreakdownLabel })).toBeTruthy();
  });
});
