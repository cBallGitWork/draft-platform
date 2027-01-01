// The draft report above the Table page's Draft tab's board (spec/04 S04.69, S04.71, S04.72;
// docs/design/approved/table/1440-draft.png): the squads best XI first, the reader's row lit and
// each area's best figure picked out, what a squad is short of, and the three steals and three picks
// too early, following the plate's season switch.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TABLE_PATH } from "../../../src/frame/menu";
import { otherTeamPath } from "../../../src/myTeam/paths";
import { playerCardPath } from "../../../src/playerCard/paths";
import type { BoardPick, DraftBoard, DraftState } from "../../../src/draft/seam";
import { idOf } from "../../../src/table/drawnTable";
import type { DraftReport, ReportSeason } from "../../../src/table/seam";
import { seasonShortWords } from "../../../src/shared/when/words";
import { bestFigureWords, listedPicks, pointsSeasonLabel, SQUADS_TITLE } from "../../../src/table/words";
import { A_LEAGUE_ID } from "../../support/src/convexReact.harness";
import { manager, openApp } from "../../support/src/shell.harness";
import { MY_TEAM_NAME } from "../../support/src/teams.harness";

const THIS_SEASON = 2026;
const TEAMS = Array.from({ length: 9 }, (_, index) => `Team ${index + 1}`);
const order = TEAMS.map((name) => ({ teamId: idOf(name), name, managerName: `boss ${name}` }));
const ROUNDS = 2;

// Nine teams, two rounds, snake: pick n is player "Player n".
const teamOfPick = (pick: number) => order[pick <= 9 ? pick - 1 : 18 - pick]!.teamId;
const picks: BoardPick[] = Array.from({ length: 18 }, (_, index) => ({
  pick: index + 1,
  teamId: teamOfPick(index + 1),
  auto: index + 1 === 3,
  player: { code: 500 + index + 1, name: `Player ${index + 1}`, wholeName: true, clubShortName: "ARS", position: "CM" },
}));
const draft: DraftState = { status: "over", startedAt: 0, rounds: ROUNDS, order, picksMade: 18 };
const board: DraftBoard = { picks, yourTeamId: idOf(MY_TEAM_NAME), pickSeconds: 90, yourAutoPick: null, tradedPicks: [], maxPerClub: null, lastPickAt: 0, stillNeed: [], stillNeedForEleven: [], stillNeedBeyondEleven: [] };

/** A squad row: the team, best XI, keeper, defence, midfield, attack, whole squad. */
const squad = (team: number, figures: readonly number[], shortOf: DraftReport["squads"][number]["shortOf"] = []) => {
  const [bestEleven, keeper, defence, midfield, attack, wholeSquad] = figures as [number, number, number, number, number, number];
  return { teamId: order[team - 1]!.teamId, bestEleven, keeper, defence, midfield, attack, wholeSquad, shortOf };
};
// As the read sorts them, best XI first: Team 3 has the best keeper, Team 1 (ours) the best
// defence, Teams 5 and 2 share the best midfield, Team 3 the best attack.
const SQUADS = [
  squad(3, [90, 12, 20, 18, 40, 120], ["midfielders"]),
  squad(1, [85, 8, 31, 16, 30, 110], ["centreBack", "midfielders"]),
  squad(5, [80, 9, 22, 19, 30, 101], ["striker"]),
  squad(2, [70, 7, 20, 19, 24, 90], ["fullBack"]),
  squad(4, [60, 6, 20, 14, 20, 88]),
  squad(6, [50, 5, 15, 10, 20, 70]),
  squad(7, [40, 4, 10, 6, 20, 55]),
  squad(8, [30, 3, 10, 7, 10, 41]),
  squad(9, [20, 2, 5, 3, 10, 30]),
];
const listed = (pick: number, points: number, rank: number) => ({ pick, teamId: teamOfPick(pick), playerCode: 500 + pick, points, rank });
const LISTS: Record<ReportSeason, Pick<DraftReport, "steals" | "tooEarly">> = {
  this: { steals: [listed(17, 40, 2), listed(16, 33, 4), listed(14, 30, 6)], tooEarly: [listed(1, 2, 18), listed(3, 3, 16), listed(2, 4, 14)] },
  last: { steals: [listed(18, 50, 1), listed(12, 29, 3), listed(15, 20, 8)], tooEarly: [listed(4, 1, 17), listed(5, 2, 15), listed(6, 3, 13)] },
};
const reportOf = (season: ReportSeason | undefined): DraftReport => {
  const shown = season ?? "this";
  return { opensOn: "this", season: shown, seasons: { this: THIS_SEASON, last: THIS_SEASON - 1 }, drafted: { at: 0, beforeGameweek: null }, squads: SQUADS, ...LISTS[shown], board: [] };
};

const openReport = () => openApp(`${TABLE_PATH}?tab=draft`, manager, { table: { reportOf, draft, board } });
const reportPanel = (title: string) => within(screen.getByRole("region", { name: title }));
const squadsShown = () => reportPanel(SQUADS_TITLE).getAllByRole("row").slice(1);
/** Each listed pick's player names, top to bottom. */
const playersIn = (title: string) => reportPanel(title).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("link")[0]!.textContent);

describe("S04.69 the squads on the night", () => {
  it("S04.69: every squad in the read's order, best XI first, each team's name opening its page", async () => {
    openReport();
    await screen.findByRole("region", { name: SQUADS_TITLE });
    expect(squadsShown().map((row) => within(row).getAllByRole("link")[0]!.textContent)).toEqual(["Team 3", "Team 1", "Team 5", "Team 2", "Team 4", "Team 6", "Team 7", "Team 8", "Team 9"]);
    expect(within(squadsShown()[0]!).getByText("90")).toBeTruthy();
    expect(within(squadsShown()[0]!).getByText("120")).toBeTruthy();
    expect(reportPanel(SQUADS_TITLE).getByRole("link", { name: "Team 5" }).getAttribute("href")).toBe(encodeURI(otherTeamPath(A_LEAGUE_ID, idOf("Team 5"))));
  });

  it("S04.69: only the reader's own squad's row is lit", async () => {
    openReport();
    await screen.findByRole("region", { name: SQUADS_TITLE });
    expect(squadsShown().map((row) => row.getAttribute("aria-current"))).toEqual([null, "true", null, null, null, null, null, null, null]);
  });

  it("S04.69: the best figure in each of keeper, defence, midfield and attack is said as best, a shared best in both rows", async () => {
    openReport();
    await screen.findByRole("region", { name: SQUADS_TITLE });
    const bestIn = (row: HTMLElement) =>
      within(row)
        .getAllByRole("cell")
        .filter((cell) => cell.textContent?.endsWith(`, ${bestFigureWords}`))
        .map((cell) => cell.textContent);
    expect(squadsShown().map(bestIn)).toEqual([[`12, ${bestFigureWords}`, `40, ${bestFigureWords}`], [`31, ${bestFigureWords}`], [`19, ${bestFigureWords}`], [`19, ${bestFigureWords}`], [], [], [], [], []]);
  });
});

describe("S04.72 what a squad is short of", () => {
  it("S04.72: says a centre-back, a full-back, a striker or midfielders, as the read names them", async () => {
    openReport();
    await screen.findByRole("region", { name: SQUADS_TITLE });
    const shortOf = squadsShown().map((row) => within(row).getAllByRole("cell").at(-1)!.textContent);
    expect(shortOf).toEqual(["Midfielders", "A centre-back, midfielders", "A striker", "A full-back", "", "", "", "", ""]);
  });
});

describe("S04.69 steals and picks too early", () => {
  it("S04.69: three of each in the read's order, with the pick's slot, points and rank, each name opening the player's card", async () => {
    openReport();
    await screen.findByRole("region", { name: listedPicks.steals.title });
    expect(playersIn(listedPicks.steals.title)).toEqual(["Player 17", "Player 16", "Player 14"]);
    expect(playersIn(listedPicks.tooEarly.title)).toEqual(["Player 1", "Player 3", "Player 2"]);
    const [steal] = reportPanel(listedPicks.steals.title).getAllByRole("row").slice(1);
    expect(within(steal!).getByText("2.08")).toBeTruthy();
    expect(within(steal!).getByText("2nd")).toBeTruthy();
    const early = reportPanel(listedPicks.tooEarly.title).getAllByRole("row")[2]!;
    expect(early.textContent).toContain("1.03, auto");
    expect(reportPanel(listedPicks.steals.title).getByRole("link", { name: "Player 17" }).getAttribute("href")).toBe(playerCardPath(A_LEAGUE_ID, 517));
  });

  it("S04.71: both lists follow the plate's season switch", async () => {
    openReport();
    await screen.findByRole("region", { name: listedPicks.steals.title });
    const seasons = within(screen.getByRole("group", { name: pointsSeasonLabel }));
    await userEvent.click(seasons.getByRole("button", { name: seasonShortWords(THIS_SEASON - 1) }));
    expect(playersIn(listedPicks.steals.title)).toEqual(["Player 18", "Player 12", "Player 15"]);
    expect(playersIn(listedPicks.tooEarly.title)).toEqual(["Player 4", "Player 5", "Player 6"]);
  });
});
