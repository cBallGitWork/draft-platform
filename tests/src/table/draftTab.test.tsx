// The Table page's Draft tab (spec/04 S04.55, S04.71, S04.33; docs/design/approved/table,
// 1440-draft.png): there once the draft is over, its board every round with each pick's points in
// the season the plate's switch picks.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TABLE_PATH } from "../../../src/frame/menu";
import { otherTeamPath } from "../../../src/myTeam/paths";
import { playerCardPath } from "../../../src/playerCard/paths";
import type { BoardPick, DraftBoard, DraftState } from "../../../src/draft/seam";
import { BOARD_TITLE, heldViaWords } from "../../../src/draft/words";
import { idOf } from "../../../src/table/drawnTable";
import type { DraftReport, ReportSeason } from "../../../src/table/seam";
import { autoWords, noFigureWords } from "../../../src/shared/words";
import { seasonShortWords } from "../../../src/shared/when/words";
import { pointsSeasonLabel, tableTabsLabel, tableTabWords } from "../../../src/table/words";
import { A_LEAGUE_ID } from "../../support/src/convexReact.harness";
import { manager, openApp } from "../../support/src/shell.harness";
import { MY_TEAM_NAME, THEIR_TEAM_NAME } from "../../support/src/teams.harness";

const DRAFT_ADDRESS = `${TABLE_PATH}?tab=draft`;
const THIS_SEASON = 2026;
const MINE = idOf(MY_TEAM_NAME);
const THEIRS = idOf(THEIR_TEAM_NAME);
const order = [MY_TEAM_NAME, THEIR_TEAM_NAME].map((name) => ({ teamId: idOf(name), name, managerName: name }));

// Two teams, two rounds: we take Haaland, they Saka by auto-pick; in round two we make their pick,
// traded to us (Rice, 2.01 in their column), then ours (Raya).
const boardPickAt = (pick: number, teamId: typeof MINE, name: string, auto = false): BoardPick => ({
  pick,
  teamId,
  auto,
  player: { code: 100 + pick, name, wholeName: true, clubShortName: "ARS", position: "CM" },
});
const picks = [boardPickAt(1, MINE, "Haaland"), boardPickAt(2, THEIRS, "Saka", true), boardPickAt(3, MINE, "Rice"), boardPickAt(4, MINE, "Raya")];
const draft: DraftState = { status: "over", startedAt: 0, rounds: 2, order, picksMade: 4 };
const board: DraftBoard = {
  picks,
  yourTeamId: MINE,
  pickSeconds: 90,
  yourAutoPick: null,
  tradedPicks: [{ round: 2, teamId: THEIRS, ownerId: MINE }],
  maxPerClub: null,
  lastPickAt: 0,
  stillNeed: [],
  stillNeedForEleven: [],
  stillNeedBeyondEleven: [],
};
/** Thursday 31 December, midday in the UK. */
const DRAFTED_AT = Date.UTC(THIS_SEASON, 11, 31, 12);
/** Each pick's points, this season and last: Raya has none held last season. */
const POINTS: Record<ReportSeason, (number | null)[]> = { this: [12, 3, 7, 1], last: [210, 150, 98, null] };
const reportOn =
  (opensOn: ReportSeason) =>
  (season: ReportSeason | undefined): DraftReport => {
    const shown = season ?? opensOn;
    return {
      opensOn,
      season: shown,
      seasons: { this: THIS_SEASON, last: THIS_SEASON - 1 },
      drafted: { at: DRAFTED_AT, beforeGameweek: 18 },
      squads: [],
      steals: [],
      tooEarly: [],
      board: POINTS[shown].map((points, index) => ({ pick: index + 1, points })),
    };
  };

const tabNames = () => within(screen.getByRole("group", { name: tableTabsLabel })).getAllByRole("button").map((tab) => tab.textContent);
const boardPanel = () => within(screen.getByRole("region", { name: BOARD_TITLE }));
/** The cell holding `player`'s link. */
const cellOf = (player: string) => screen.getByRole("link", { name: player }).closest("td")!;
const openFinished =(opensOn: ReportSeason = "this") => openApp(DRAFT_ADDRESS, manager, { table: { reportOf: reportOn(opensOn), draft, board } });

describe("S04.55 the Draft tab", () => {
  it("S04.55: isn't there while the read says there is no finished draft (before it ends, or not drafting), and its address opens League", async () => {
    openApp(DRAFT_ADDRESS, manager);
    expect((await screen.findByRole("button", { name: tableTabWords.league })).getAttribute("aria-pressed")).toBe("true");
    expect(tabNames()).toEqual([tableTabWords.league, tableTabWords.scoring]);
  });

  it("S04.55: once the draft is over, the tab shows the board, every round, team names opening their pages and players their cards", async () => {
    openFinished();
    expect((await screen.findByRole("button", { name: tableTabWords.draft })).getAttribute("aria-pressed")).toBe("true");
    expect(tabNames()).toEqual([tableTabWords.league, tableTabWords.scoring, tableTabWords.draft]);
    expect(boardPanel().getAllByRole("row")).toHaveLength(3);
    expect(boardPanel().getByRole("link", { name: THEIR_TEAM_NAME }).getAttribute("href")).toBe(encodeURI(otherTeamPath(A_LEAGUE_ID, THEIRS)));
    expect(screen.getByRole("link", { name: "Saka" }).getAttribute("href")).toBe(playerCardPath(A_LEAGUE_ID, 102));
  });

  it("S04.55: the title plate says when the draft was held and the gameweek it came before", async () => {
    openFinished();
    expect(await screen.findByText("Drafted Thu 31 Dec, before GW18")).toBeTruthy();
  });
});

describe("S04.71 the season switch", () => {
  it("S04.71: opens on this season, and 25/26 changes every pick's points to last season's", async () => {
    openFinished();
    expect(await screen.findByText("12")).toBeTruthy();
    const seasons = within(screen.getByRole("group", { name: pointsSeasonLabel }));
    expect(seasons.getByRole("button", { name: seasonShortWords(THIS_SEASON) }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(seasons.getByRole("button", { name: seasonShortWords(THIS_SEASON - 1) }));
    expect(within(cellOf("Haaland")).getByText("210")).toBeTruthy();
    expect(screen.queryByText("12")).toBeNull();
  });

  it("S04.71: with no match played this season it opens on last season", async () => {
    openFinished("last");
    const seasons = within(await screen.findByRole("group", { name: pointsSeasonLabel }));
    expect(seasons.getByRole("button", { name: seasonShortWords(THIS_SEASON - 1) }).getAttribute("aria-pressed")).toBe("true");
    expect(within(cellOf("Haaland")).getByText("210")).toBeTruthy();
  });

  it("S04.71: a pick with no points held that season shows a dash", async () => {
    openFinished("last");
    expect(within(await screen.findByRole("link", { name: "Raya" }).then((link) => link.closest("td")!)).getByText(noFigureWords)).toBeTruthy();
  });
});

describe("S04.33 auto and via on the finished board", () => {
  it("S04.33: a pick the draft made says auto, and a traded pick names its owner via the team it came from", async () => {
    openFinished();
    expect(within(await screen.findByRole("link", { name: "Saka" }).then((link) => link.closest("td")!)).getByText(new RegExp(`, ${autoWords}$`))).toBeTruthy();
    expect(within(cellOf("Rice")).getByText(heldViaWords(MY_TEAM_NAME, THEIR_TEAM_NAME))).toBeTruthy();
  });
});
