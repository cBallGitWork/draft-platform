// A player's Last GW block on My team (spec/12 S12.44; the approved pictures,
// docs/design/approved/team/1440-selected.png and team-squad/1440-selected.png): tapping a man on
// Tactics or a Squad row opens his panel with his last gameweek's lines as the matchup's breakdown
// has them, his role's line last; on Squad it takes the place of "Role last GW".

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { MatchBreakdown } from "../../../convex/matchup/matchupShape";
import type { LastGameweek } from "../../../src/myTeam/seam";
import { notInLineupWords, LAST_GAMEWEEK_HEAD } from "../../../src/myTeam/words";
import { adjustmentWords, breakdownMatchWords, notCountedWords, roleMadeOfWords, scoredUnderWords, whyWords } from "../../../src/shared/match/words";
import { openPanelLabel, setRoleWords } from "../../../src/myTeam/squad/words";
import { closeSelectedLabel } from "../../../src/myTeam/tactics/words";
import { roleLineLabel, TOTAL_WORDS } from "../../../src/shared/words";
import { KEEPER_CELL } from "../../support/convex/lineup.harness";
import { openSquad, PALMER, RAYA, SAKA, squadOf, tacticsWith } from "../../support/src/squadTab.harness";

const WINGER = { area: "attackingMidfield", lane: "right" } as const;
const players = [SAKA, PALMER, RAYA];
const lineup = tacticsWith(players, [
  [SAKA, WINGER],
  [RAYA, KEEPER_CELL],
]);

const GOAL = { stat: "goals_scored", name: "Goals scored", points: 5, why: { actions: 1, value: { shape: "perAction", points: 5 }, pricedBy: { by: "all" }, cut: null } } as const;
/** His one match last gameweek: a goal at 5, and his role's point. */
const SAKAS_MATCH: MatchBreakdown = {
  fixtureCode: 801,
  kickoff: Date.UTC(2026, 9, 24, 14),
  home: "ARS",
  away: "NEW",
  homeName: "Arsenal",
  awayName: "Newcastle",
  score: { state: "fullTime", homeGoals: 3, awayGoals: 1, minutes: 90 },
  points: 6,
  minutes: 90,
  counted: true,
  categories: [GOAL],
  role: { name: "Inside forward", points: 1, sides: [{ points: 1, lines: [{ stat: "goals_scored", name: "Goals scored", actions: 1 }] }] },
  override: null,
};
const SCORED: LastGameweek = { kind: "scored", gameweek: 8, version: "26_27.4", breakdown: [SAKAS_MATCH] };

const lastGameweekIn = (panel: HTMLElement) => within(panel).getByRole("region", { name: LAST_GAMEWEEK_HEAD });

async function openSquadPanel(lastGameweek: LastGameweek) {
  const app = openSquad({ squad: squadOf(players), tactics: lineup, lastGameweek });
  await screen.findByRole("table");
  await userEvent.click(screen.getByRole("button", { name: openPanelLabel("Saka") }));
  return { app, panel: screen.getByRole("region", { name: "Saka" }) };
}

describe("S12.44: the Last GW block", () => {
  it("S12.44: a Squad row's panel shows his last gameweek's match, each line and his role's line, in place of Role last GW", async () => {
    const { app, panel } = await openSquadPanel(SCORED);
    const block = lastGameweekIn(panel);

    expect(within(block).getByText("GW8")).toBeTruthy();
    expect(within(block).getByRole("link", { name: breakdownMatchWords(SAKAS_MATCH) })).toBeTruthy();
    expect(within(block).getByText("Goals scored")).toBeTruthy();
    expect(within(block).getByText(new RegExp(roleLineLabel("Inside forward")))).toBeTruthy();
    expect(within(panel).queryByText("Role last GW")).toBeNull();
    expect(app.myTeam.useLastGameweek).toHaveBeenLastCalledWith(expect.anything(), SAKA.code);
  });

  it("S12.44: gives each line its own row, its points at the end and its rule under it, with no Total to add up again", async () => {
    const { panel } = await openSquadPanel(SCORED);
    const rows = within(lastGameweekIn(panel)).getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      `Goals scored 5${whyWords(GOAL)}`,
      `${roleLineLabel("Inside forward")} ${adjustmentWords(1)}${roleMadeOfWords(SAKAS_MATCH.role!.sides)}`,
      scoredUnderWords("26_27.4"),
    ]);
    expect(within(lastGameweekIn(panel)).queryByText(TOTAL_WORDS)).toBeNull();
  });

  it("S12.44: the Tactics panel shows the same block for the man tapped", async () => {
    const { panel } = await openSquadPanel(SCORED);
    await userEvent.click(within(panel).getByRole("link", { name: setRoleWords }));
    const tacticsPanel = (await screen.findByRole("button", { name: closeSelectedLabel("Saka") })).closest("section")!;

    expect(within(lastGameweekIn(tacticsPanel)).getByRole("link", { name: breakdownMatchWords(SAKAS_MATCH) })).toBeTruthy();
  });

  it("S12.44: a player in none of that gameweek's lineup gets the gameweek and no lines", async () => {
    const { panel } = await openSquadPanel({ kind: "notInLineup", gameweek: 8 });
    expect(within(lastGameweekIn(panel)).getByText(notInLineupWords(8))).toBeTruthy();
  });

  it("S05.6 S03.14: a match never played is greyed with no best match line; the lower of a best-match double keeps it (#4631)", async () => {
    const neverPlayed = { ...SAKAS_MATCH, counted: false, neverPlayed: true } as const;
    const { panel } = await openSquadPanel({ ...SCORED, breakdown: [neverPlayed, { ...SAKAS_MATCH, fixtureCode: 99, counted: false }] });
    expect(within(lastGameweekIn(panel)).getAllByText(notCountedWords)).toHaveLength(1);
  });

  it("S12.44: before any gameweek has begun, the panel has no block", async () => {
    const { panel } = await openSquadPanel({ kind: "notBegun" });
    expect(within(panel).queryByRole("region", { name: LAST_GAMEWEEK_HEAD })).toBeNull();
  });
});
