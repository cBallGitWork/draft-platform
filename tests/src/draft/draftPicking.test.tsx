// Picking on the draft room (#1099; spec/04, The draft room; the approved draft room picture):
// Scouting's players nobody has drafted under the board, a position tab and Find in its title bar,
// the site's ranking, last season's points and the overview's stats, each player the reader's team
// can't take greyed out in his place and each in his queue marked; and his panel, with his ranking,
// points and squad and the lists' buttons. The Draft button's own tests are draftButton.test.tsx.

import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { cardOpensAt } from "../../../convex/playerCard/cardPoints";
import { POSITIONS, shownPosition } from "../../../convex/positions/positionTables";
import { STAT_CATALOGUE } from "../../../convex/scoring/statCatalogueList";
import { DRAFT_PATH } from "../../../src/frame/menu";
import {
  addToQueueWords,
  COMMISSIONER_TITLE,
  DO_NOT_DRAFT_TITLE,
  draftColumns,
  emptySquadWords,
  everyPositionTabWords,
  findLabel,
  inGamesWords,
  lastSeasonPointsColumn,
  listedCountWords,
  newcomerWords,
  notLegalWords,
  onTheRankingWords,
  pickForWords,
  PLAYERS_TITLE,
  pointsInSeasonColumn,
  positionTabsLabel,
  queueMarkWords,
  rankHead,
  selectLabel,
  statsLabel,
  yourSquadHead,
  yourSquadWords,
} from "../../../src/draft/words";
import { columns } from "../../../src/scouting/words";
import { flagWords, POSITION_NAMES, scoredGroupWords } from "../../../src/shared/words";
import { columnHeadName, sortByLabel } from "../../../src/shared/controls/words";
import { ARSENAL, CHELSEA } from "../../support/convex/footballRows.harness";
import { draftOrder, emptyBoard, YOUR_TEAM } from "../../support/src/draft.harness";
import { draftAt, draftButton, figure, FIGURES, list, ODEGAARD, openPickingRoom, PALMER, PICKING_PLAYERS, RICE, roomListed, SAKA, selectPlayer, SS_JACKSON } from "../../support/src/draftScreen.harness";
import { commissioner, manager, openApp, panel } from "../../support/src/shell.harness";

/** The list's rows under its head, by the player each names. */
const rowNames = async () =>
  within(await list())
    .getAllByRole("rowheader")
    .map((cell) => within(cell).getByRole("button").textContent);
const head = (words: { short: string; long: string }) => within(within(screen.getByRole("region", { name: PLAYERS_TITLE })).getByRole("table")).getByRole("columnheader", { name: columnHeadName(words) });

describe("the players list", () => {
  it("lists only the players nobody has drafted", async () => {
    openPickingRoom({ draft: draftAt(true) });
    expect(await rowNames()).not.toContain(ODEGAARD.name);
    expect(await rowNames()).toEqual(expect.arrayContaining([SAKA.name, RICE.name, PALMER.name]));
  });

  it("counts the players listed before the start, and those left once it runs, leaving out one with no position (S04.34)", async () => {
    const figures = { ...FIGURES, players: FIGURES.players.filter(({ code }) => code !== RICE.code) };
    openPickingRoom({ figures });
    expect(within(await list()).getByText("2 players")).toBeTruthy();
    cleanup();
    openPickingRoom({ draft: draftAt(true), figures });
    expect(within(await list()).getByText(listedCountWords(2, true))).toBeTruthy();
  });

  it("still lists and counts every man no team holds once the draft is over, those on waivers too, but neither a drafted man nor one with no position (S04.34, #4512)", async () => {
    const waiving = { onWaivers: { firstRun: null } };
    const unplaced = { ...roomListed(6, "Nobody"), ...waiving, positioned: false };
    const after = [SAKA, RICE, PALMER].map((player) => ({ ...player, ...waiving }));
    const figures = { ...FIGURES, players: [...FIGURES.players, figure(unplaced.code, 5, null)] };
    openApp(DRAFT_PATH, manager, { draft: { players: [...after, ODEGAARD, unplaced], draft: { status: "over", startedAt: 0, rounds: 2, order: draftOrder, picksMade: 6 }, figures } });
    expect(await rowNames()).toEqual([PALMER.name, SAKA.name, RICE.name]);
    expect(within(await list()).getByText(listedCountWords(3, true))).toBeTruthy();
  });

  it("keeps a player the team can't take in his place, saying why, his position chip greyed too", async () => {
    openPickingRoom({ draft: draftAt(true), greyed: [{ code: RICE.code, reason: "clubFull" }] });
    const rows = within(await list()).getAllByRole("row").slice(1);
    expect(rows.map((row) => row.textContent)).toEqual([expect.stringContaining("Palmer"), expect.stringContaining("Rice"), expect.stringContaining("Saka")]);
    expect(rows[1].textContent).toContain(notLegalWords.clubFull);
    expect(rows[2].textContent).not.toContain(notLegalWords.clubFull);
    expect(within(rows[1]).getByTitle("Defensive midfielder").className).toContain("opacity-");
    expect(within(rows[2]).getByTitle("Winger").className).not.toContain("opacity-");
  });

  it("heads its columns Pos, Player, Rank, last season's points by its season, MP, G, A and CS", async () => {
    openPickingRoom({ draft: draftAt(true), figures: FIGURES });
    await list();
    const heads = within(within(screen.getByRole("region", { name: PLAYERS_TITLE })).getByRole("table")).getAllByRole("columnheader").map((each) => each.getAttribute("aria-label"));
    expect(heads).toEqual(
      [columns.positions, columns.name, draftColumns.rank, lastSeasonPointsColumn(2025), draftColumns.appearances, draftColumns.goals, draftColumns.assists, draftColumns.cleanSheets].map(
        columnHeadName,
      ),
    );
    expect(lastSeasonPointsColumn(2025).short).toBe("Pts 25/26");
  });

  it("mid-season, lists this season's points beside last season's, each headed by its season, and sorts by them (S04.58)", async () => {
    const players = [{ ...SAKA, seasonPoints: 60 }, RICE, ODEGAARD, { ...PALMER, seasonPoints: 40 }];
    openPickingRoom({ draft: draftAt(true), players, figures: { ...FIGURES, thisSeason: 2026 } });
    await list();
    const heads = within(within(screen.getByRole("region", { name: PLAYERS_TITLE })).getByRole("table")).getAllByRole("columnheader").map((each) => each.getAttribute("aria-label"));
    expect(heads.slice(2, 5)).toEqual([draftColumns.rank, pointsInSeasonColumn(2026), lastSeasonPointsColumn(2025)].map(columnHeadName));
    expect(pointsInSeasonColumn(2026).short).toBe("Pts 26/27");
    const rows = within(await list()).getAllByRole("row").slice(1);
    expect(rows[0].textContent).toContain("40220");
    const points = pointsInSeasonColumn(2026);
    await userEvent.click(within(head(points)).getByRole("button", { name: sortByLabel(columnHeadName(points)) }));
    expect(await rowNames()).toEqual([SAKA.name, PALMER.name, RICE.name]);
  });

  it("opens on the site's ranking, best first, and a head sorts by its column", async () => {
    openPickingRoom({ draft: draftAt(true), figures: FIGURES });
    expect(await rowNames()).toEqual([PALMER.name, SAKA.name, RICE.name]);
    await userEvent.click(within(head(columns.name)).getByRole("button", { name: sortByLabel(columnHeadName(columns.name)) }));
    expect(await rowNames()).toEqual([PALMER.name, RICE.name, SAKA.name]);
    // A newcomer has no points last season, so he sorts last whichever way.
    const points = lastSeasonPointsColumn(2025);
    await userEvent.click(within(head(points)).getByRole("button", { name: sortByLabel(columnHeadName(points)) }));
    expect(await rowNames()).toEqual([PALMER.name, SAKA.name, RICE.name]);
  });

  it("keeps only the position tab's players, every position a tab in its fixed order, All again showing everyone", async () => {
    openPickingRoom({ draft: draftAt(true), figures: FIGURES });
    const tabs = within(await list()).getByRole("group", { name: positionTabsLabel });
    expect(within(tabs).getAllByRole("button").map((each) => each.textContent)).toEqual([everyPositionTabWords, ...POSITIONS.map(shownPosition)]);
    await userEvent.click(within(tabs).getByRole("button", { name: "AM" }));
    expect(await rowNames()).toEqual([PALMER.name]);
    await userEvent.click(within(tabs).getByRole("button", { name: everyPositionTabWords }));
    expect(await rowNames()).toHaveLength(3);
  });

  it("finds players by name or club, accents aside", async () => {
    openPickingRoom({ draft: draftAt(true), figures: FIGURES });
    const find = within(await list()).getByLabelText(findLabel);
    await userEvent.type(find, "che");
    expect(await rowNames()).toEqual([PALMER.name]);
    await userEvent.clear(find);
    await userEvent.type(find, "RICE");
    expect(await rowNames()).toEqual([RICE.name]);
  });

  describe("Find, once a pick is made (#4526)", () => {
    const findBox = async () => within(await list()).getByLabelText(findLabel) as HTMLInputElement;
    const wTab = async () => within(within(await list()).getByRole("group", { name: positionTabsLabel })).getByRole("button", { name: shownPosition("W") });
    /** On the W tab, finds Saka, selects him and picks him with `pick`. */
    const findAndPick = async (pick: () => Promise<void>) => {
      await userEvent.click(await wTab());
      await userEvent.type(await findBox(), SAKA.name);
      await selectPlayer(SAKA.name);
      await pick();
    };

    it("empties after the reader's own pick, the position tab kept", async () => {
      openPickingRoom({ draft: draftAt(true), figures: FIGURES });
      await findAndPick(() => userEvent.click(draftButton(SAKA.name)));
      expect((await findBox()).value).toBe("");
      expect((await wTab()).getAttribute("aria-pressed")).toBe("true");
    });

    it("stays when the server refuses the pick", async () => {
      openPickingRoom({ draft: draftAt(true), figures: FIGURES, pickAnswer: "Too late" });
      await findAndPick(() => userEvent.click(draftButton(SAKA.name)));
      expect((await findBox()).value).toBe(SAKA.name);
    });

    it("empties after the commissioner's Pick for, and stays when the server refuses it", async () => {
      for (const refusal of [undefined, "Too late"]) {
        openApp(DRAFT_PATH, commissioner, { draft: { players: PICKING_PLAYERS, draft: draftAt(true), figures: FIGURES, refusal } });
        await findAndPick(async () => userEvent.click(within(await panel(COMMISSIONER_TITLE)).getByRole("button", { name: pickForWords(draftOrder[1].name) })));
        expect((await findBox()).value).toBe(refusal === undefined ? "" : SAKA.name);
        cleanup();
      }
    });
  });

  it("marks each player in the reader's queue with his place in it", async () => {
    openPickingRoom({ draft: draftAt(true), figures: FIGURES, queue: [SAKA.code, PALMER.code] });
    const rows = within(await list()).getAllByRole("row").slice(1);
    expect(rows[0].textContent).toContain(queueMarkWords(2));
    expect(rows[1].textContent).toContain(queueMarkWords(1));
    expect(rows[2].textContent).not.toContain(queueMarkWords(1).split(" ")[0]);
  });

  it("marks a man out or doubtful after his club, and nobody else", async () => {
    const flag = { availability: "doubtful", availabilityReason: "Ankle" } as const;
    openPickingRoom({ draft: draftAt(true), flags: new Map([[RICE.code, flag]]) });
    const marks = within(await list()).getAllByTitle(flagWords(flag)!);
    expect(marks.map((mark) => within(mark.closest("tr")!).getByRole("button").textContent)).toEqual([RICE.name]);
  });

  it("swaps the overview for the stat picked in Scouting's stat box", async () => {
    openPickingRoom({ draft: draftAt(true), figures: FIGURES });
    const goals = STAT_CATALOGUE.find((each) => each.stat === "goals_scored")!;
    await userEvent.selectOptions(within(await list()).getByLabelText(statsLabel), goals.stat);
    expect(head({ short: goals.shortCode, long: goals.name })).toBeTruthy();
    expect(within(within(screen.getByRole("region", { name: PLAYERS_TITLE })).getByRole("table")).queryByRole("columnheader", { name: columnHeadName(draftColumns.appearances) })).toBeNull();
  });

  it("leads the stat box with the stats the site's set scores, in its order, and a site's own stat picked shows and sorts the list (S19.5, #910)", async () => {
    const OWN = { stat: "league:involvements", name: "Involvements", shortCode: "INV" };
    const [GOALS, ASSISTS] = ["goals_scored", "assists"].map((key) => STAT_CATALOGUE.find((each) => each.stat === key)!);
    const totals = { [SAKA.code]: { [OWN.stat]: 1.5 }, [PALMER.code]: { [OWN.stat]: 3 } };
    openPickingRoom({ draft: draftAt(true), figures: FIGURES, scouting: { ownStats: [OWN], scored: [GOALS.stat, OWN.stat, ASSISTS.stat], totals } });
    const box = within(await list()).getByLabelText(statsLabel);
    const first = within(box).getAllByRole("group")[0];
    expect(first.getAttribute("label")).toBe(scoredGroupWords);
    expect(within(first).getAllByRole("option").map((option) => option.textContent)).toEqual([GOALS.name, OWN.name, ASSISTS.name]);

    await userEvent.selectOptions(box, OWN.stat);
    expect(head({ short: OWN.shortCode, long: OWN.name })).toBeTruthy();
    expect((await rowNames()).slice(0, 2)).toEqual([PALMER.name, SAKA.name]);
  });
});

describe("the selected player's panel", () => {
  it("gives his place on the ranking, last season's points in his games, and what the reader's squad holds", async () => {
    const board = { ...emptyBoard, maxPerClub: 2, picks: [{ pick: 1, teamId: YOUR_TEAM, auto: false, player: { code: 99, name: "Raya", clubShortName: "ARS", position: "GK" as const } }] };
    openPickingRoom({ draft: draftAt(true), board, figures: FIGURES });
    await selectPlayer(SAKA.name);
    const panel = screen.getByRole("region", { name: `${SAKA.name}${ARSENAL.shortName}` });
    const fact = (dt: string) => within(panel).getByText(dt).nextElementSibling?.textContent;
    expect(fact(rankHead)).toBe(`2${onTheRankingWords}`);
    expect(fact(lastSeasonPointsColumn(2025).short)).toBe(`180${inGamesWords(36)}`);
    expect(fact(yourSquadHead)).toBe(yourSquadWords("W", 0, "ARS", 1, 2));
  });

  it("names an SS and ST player's main position as Scouting does, ST, on his chip and in the squad count (#1790)", async () => {
    const board = { ...emptyBoard, maxPerClub: 2, picks: [{ pick: 1, teamId: YOUR_TEAM, auto: false, player: { code: 99, name: "Watkins", clubShortName: "AVL", position: "ST" as const } }] };
    openPickingRoom({ draft: draftAt(true), board, figures: { ...FIGURES, players: [...FIGURES.players, figure(SS_JACKSON.code, 5, null)] }, players: [...PICKING_PLAYERS, SS_JACKSON] });
    expect(cardOpensAt(SS_JACKSON.positions)).toBe("ST");
    const row = within(await list()).getByRole("button", { name: selectLabel(SS_JACKSON.name) }).closest("tr")!;
    expect(within(row).getByTitle(POSITION_NAMES.ST)).toBeTruthy();
    expect(within(row).queryByTitle(POSITION_NAMES.SS)).toBeNull();
    await selectPlayer(SS_JACKSON.name);
    const panel = screen.getByRole("region", { name: `${SS_JACKSON.name}${CHELSEA.shortName}` });
    expect(within(panel).getByText(yourSquadHead).nextElementSibling?.textContent).toBe(yourSquadWords("ST", 1, "CHE", 0, 2));
  });

  it("says so while the reader's squad is empty", async () => {
    openPickingRoom({ figures: FIGURES });
    await selectPlayer(SAKA.name);
    expect(screen.getByText(yourSquadHead).nextElementSibling?.textContent).toBe(emptySquadWords);
  });

  it("calls a player not in last season's data a newcomer", async () => {
    openPickingRoom({ draft: draftAt(true), figures: FIGURES });
    await selectPlayer(RICE.name);
    expect(screen.getByText(newcomerWords)).toBeTruthy();
  });
});

describe("the panel's Add to queue and Do not draft (#1474)", () => {
  const listButton = (words: string) => screen.queryByRole("button", { name: words });

  it("puts him on the reader's queue, or his do-not-draft list, out of turn too", async () => {
    const app = openPickingRoom({ draft: draftAt(false) });
    await selectPlayer(SAKA.name);
    await userEvent.click(listButton(addToQueueWords)!);
    expect(app.draft.listChanges.add).toHaveBeenCalledWith(expect.anything(), SAKA.code, "queue");
    await userEvent.click(listButton(DO_NOT_DRAFT_TITLE)!);
    expect(app.draft.listChanges.add).toHaveBeenCalledWith(expect.anything(), SAKA.code, "doNotDraft");
  });

  it("can't be pressed for the list he is already on", async () => {
    openPickingRoom({ draft: draftAt(true), queue: [SAKA.code] });
    await selectPlayer(SAKA.name);
    expect(listButton(addToQueueWords)).toHaveProperty("disabled", true);
    expect(listButton(DO_NOT_DRAFT_TITLE)).toHaveProperty("disabled", false);
  });

  it("says why the server refused", async () => {
    openPickingRoom({ draft: draftAt(true), refusal: "A do-not-draft list holds at most 50 players. Take one off first." });
    await selectPlayer(SAKA.name);
    await userEvent.click(listButton(DO_NOT_DRAFT_TITLE)!);
    expect((await screen.findByRole("alert")).textContent).toBe("A do-not-draft list holds at most 50 players. Take one off first.");
  });

  it("shows neither to a reader who runs no team, nor once the draft is over", async () => {
    openPickingRoom({ draft: draftAt(true), lists: null });
    await selectPlayer(SAKA.name);
    expect(listButton(addToQueueWords)).toBeNull();

    openPickingRoom({ draft: { status: "over", startedAt: 0, rounds: 2, order: draftOrder, picksMade: 6 } });
    await selectPlayer(SAKA.name);
    expect(listButton(DO_NOT_DRAFT_TITLE)).toBeNull();
  });
});
