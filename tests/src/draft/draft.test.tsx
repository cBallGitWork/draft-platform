// The draft room's first slice (#1098; spec/04, The draft room): in the menu after My team until
// the draft is over, read-only: its state, where it stands, whose turn it is and the pick clock,
// and the board of six rounds, with the whole board a button away.

import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TEAM_NAME_MAX } from "../../../convex/leagues/leagueLimits";
import { DRAFT_PATH, MY_TEAM_PATH } from "../../../src/frame/menu";
import { mainMenuLabel } from "../../../src/frame/words";
import { menuWords } from "../../../src/shared/words";
import type { BoardPick } from "../../../src/draft/seam";
import {
  afterBreakWords,
  aPickWords,
  BOARD_TITLE,
  clockAPickHead,
  DRAFT_TITLE,
  draftOrderHead,
  loadingWords,
  nextHead,
  noDraftWords,
  noStartWords,
  onTheClockHead,
  roundsShownWords,
  setByCommissionerWords,
  startsHead,
  stateWords,
  theOrderRoundsWords,
  wholeBoardWords,
  youPickHead,
  yourNextHead,
} from "../../../src/draft/words";
import { silenceConsoleError } from "../../support/console.setup";
import { draftOrder, emptyBoard, liveDraft, type DraftData } from "../../support/src/draft.harness";
import { league, manager, openApp } from "../../support/src/shell.harness";

const openDraft = (draft: DraftData = {}) => openApp(DRAFT_PATH, manager, { draft });
const board = () => screen.findByRole("region", { name: BOARD_TITLE });
/** The header's reading under `head`. */
const fact = (head: string) => screen.getByText(head, { selector: "dt" }).nextElementSibling?.textContent;
const boardRows = async () => within(await board()).getAllByRole("row").slice(1);

const pickOf = (pick: number, teamIndex: number, name: string): BoardPick => ({
  pick,
  teamId: draftOrder[teamIndex].teamId,
  auto: false,
  player: { code: pick, name, clubShortName: "ARS", position: "W" },
});


describe("reaching it", () => {
  it("is in the menu after My team while the league says so, and opens the room for the league the app is in", async () => {
    const app = openApp(MY_TEAM_PATH, manager, { draft: { inMenu: true } });
    const main = await screen.findByRole("navigation", { name: mainMenuLabel });
    expect(within(main).getAllByRole("link").map((link) => link.textContent).slice(0, 3)).toEqual([menuWords.home, menuWords.myTeam, DRAFT_TITLE]);

    await userEvent.click(within(main).getByRole("link", { name: DRAFT_TITLE }));
    expect(await screen.findByRole("heading", { level: 1, name: new RegExp(DRAFT_TITLE) })).toBeTruthy();
    expect(app.path()).toBe(DRAFT_PATH);
    expect(app.draft.useDraft.mock.lastCall![0]).toBe(league.leagueId);
    expect(app.draft.useInMenu.mock.lastCall![0]).toBe(league.leagueId);
  });

  it("leaves the menu once the league says the draft is over", async () => {
    openApp(MY_TEAM_PATH, manager, { draft: { inMenu: false } });
    const main = await screen.findByRole("navigation", { name: mainMenuLabel });
    expect(within(main).queryByRole("link", { name: DRAFT_TITLE })).toBeNull();
  });

  it("says so while it loads", async () => {
    openDraft({ loading: true });
    expect((await screen.findByRole("status")).textContent).toBe(loadingWords);
  });

  it("S04.68: an old link to it, once the league has said it isn't drafting, says there's no draft, with no board", async () => {
    openDraft({ draft: { status: "waiting", startsAt: null, rounds: 2, order: draftOrder, notDrafting: true } });
    expect(await screen.findByText(noDraftWords)).toBeTruthy();
    expect(screen.queryByRole("region", { name: BOARD_TITLE })).toBeNull();
  });
});

describe("before the start", () => {
  it("says it hasn't started, where the reader picks, the clock, and that it waits for the commissioner", async () => {
    openDraft();
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toContain(stateWords.waiting);
    expect(fact(draftOrderHead)).toBe(setByCommissionerWords);
    expect(fact(youPickHead)).toBe("2nd, then 5th");
    expect(fact("Clock")).toBe(aPickWords(90));
    expect(fact("Starts")).toBe(noStartWords);
  });

  it("gives a set start short", () => {
    expect(startsHead(Date.UTC(2026, 10, 15, 20, 2))).toBe("Starts Sun 15 Nov, 8.02pm");
  });

  it("draws the order's empty board, the reader's column named for him", async () => {
    openDraft();
    const shown = await board();
    expect(within(shown).getByText(theOrderRoundsWords(1, 2, 2))).toBeTruthy();
    const heads = within(shown).getAllByRole("columnheader").map((head) => head.textContent);
    expect(heads).toEqual(["Rd", "Team 1", "Team 2 (you)", "Team 3"]);
    const rows = await boardRows();
    expect(within(rows[0]).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["1.01", "1.02", "1.03"]);
    expect(within(rows[1]).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["2.03", "2.02", "2.01"]);
  });

  it("S25.12: shows each team's manager's display name under its name over the board, and none for a team with no manager", async () => {
    const order = draftOrder.map((team, index) => ({ ...team, managerName: index === 2 ? null : `boss${index + 1}` }));
    openDraft({ draft: { status: "waiting", startsAt: null, rounds: 2, order } });
    const heads = within(await board()).getAllByRole("columnheader").map((head) => head.textContent);
    expect(heads).toEqual(["Rd", "Team 1boss1", "Team 2 (you)boss2", "Team 3"]);
  });
});

describe("while it runs", () => {
  it("shows the pick, whose turn it is, the clock counting down, who is next and the reader's next pick", async () => {
    openDraft({ draft: liveDraft(), board: { ...emptyBoard, picks: [pickOf(1, 0, "Saka")] } });
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toContain(stateWords.live);
    expect(fact("Pick 2 of 6")).toBe("Round 1, pick 2");
    expect(fact(onTheClockHead)).toBe("Team 2 (you)");
    expect(fact(clockAPickHead(90))).toBe("0:48");
    expect(fact(nextHead)).toBe("Team 3, then Team 3");
    expect(fact(yourNextHead(true))).toBe("Round 2, pick 2 in 3 picks");
  });

  it("S04.88: cuts only the team names short when the bar is tight, each whole on hover, (you) and \"then\" kept", async () => {
    const long = (of: string) => of.repeat(TEAM_NAME_MAX);
    const order = draftOrder.map((team, index) => ({ ...team, name: long("WMQ"[index]) }));
    const live = liveDraft();
    openDraft({ draft: { ...live, order, onTheClock: { ...live.onTheClock, name: long("M") } }, board: { ...emptyBoard, tradedPicks: [{ round: 2, teamId: order[2].teamId, ownerId: order[0].teamId }] } });
    await board();
    expect(fact(onTheClockHead)).toBe(`${long("M")} (you)`);
    expect(fact(nextHead)).toBe(`${long("Q")}, then ${long("W")}`);
    const facts = screen.getByText(nextHead).closest("dl")!;
    const cut = [...facts.querySelectorAll(".truncate")];
    expect(cut.map((name) => name.textContent)).toEqual([long("M"), long("Q"), long("W")]);
    expect(cut.map((name) => name.getAttribute("title"))).toEqual([long("M"), long("Q"), long("W")]);
  });

  it("S04.44: after an undo, heads the clock with the draft's pick time, not the time the undone pick kept (#4941)", async () => {
    const live = liveDraft();
    // An undone pick keeps the 114.377 seconds its clock had left, of a 2-minute pick time.
    openDraft({ draft: { ...live, clock: { ...live.clock, endsAt: live.clock.startsAt + 114_377 } }, board: { ...emptyBoard, pickSeconds: 120 } });
    await board();
    expect(screen.getByText(clockAPickHead(120), { selector: "dt" }).textContent).toBe("Clock, 2m a pick");
  });

  it("in a slow draft, says how long the reader's next pick could be, in days or under a day in hours", async () => {
    openDraft({ draft: liveDraft(), board: { ...emptyBoard, pickSeconds: 8 * 60 * 60 } });
    await board();
    expect(fact(yourNextHead(true))).toBe("Round 2, pick 2 in about 1 day");
    cleanup();
    openDraft({ draft: liveDraft(), board: { ...emptyBoard, pickSeconds: 60 * 60 } });
    await board();
    expect(fact(yourNextHead(true))).toBe("Round 2, pick 2 in about 3 hours");
  });

  it("puts each pick made on the board, and outlines the pick on the clock with its time left", async () => {
    openDraft({ draft: liveDraft(), board: { ...emptyBoard, picks: [pickOf(1, 0, "Saka")] } });
    const [first] = await boardRows();
    const [made, onClock] = within(first).getAllByRole("cell");
    expect(made.textContent).toBe("WSakaARS, 1.01");
    expect(onClock.getAttribute("aria-current")).toBe("true");
    expect(onClock.textContent).toBe(`${onTheClockHead}1.02, 0:48`);
  });

  it("S04.57 S12.14: shows a pick by first initial and surname, his whole name where two would read the same, and his full name on hover and to a screen reader (#4684)", async () => {
    const picks = [pickOf(1, 0, "Erling Haaland"), pickOf(2, 1, "João Pedro"), pickOf(3, 2, "Pedro Porro"), pickOf(4, 2, "Bukayo Saka"), pickOf(5, 1, "Ben Saka")];
    openDraft({ draft: liveDraft({ picksMade: 5 }), board: { ...emptyBoard, picks } });
    const shown = await board();
    for (const plate of ["E.Haaland", "J.Pedro", "P.Porro", "Bukayo Saka", "Ben Saka"]) expect(within(shown).getByText(plate, { exact: true })).toBeTruthy();
    const haaland = within(shown).getByText("E.Haaland", { exact: true });
    expect(haaland.getAttribute("title")).toBe("Erling Haaland");
    expect(haaland.getAttribute("aria-hidden")).toBe("true");
    expect(within(shown).getByText("Erling Haaland", { selector: ".sr-only" })).toBeTruthy();
    expect(within(shown).getByText("Bukayo Saka", { exact: true }).getAttribute("aria-hidden")).toBeNull();
  });

  it("names a traded pick's team on the board, via the team it came from, and in who is next (#1096)", async () => {
    // Team 1's round-1 pick for Team 3's round-2 pick: the snake is Team 1, 2, 3, then 3, 2, 1.
    const [one, , three] = draftOrder.map((team) => team.teamId);
    const tradedPicks = [
      { round: 1, teamId: one, ownerId: three },
      { round: 2, teamId: three, ownerId: one },
    ];
    openDraft({ draft: liveDraft(), board: { ...emptyBoard, picks: [pickOf(1, 2, "Saka")], tradedPicks } });
    const [first, second] = await boardRows();
    expect(within(first).getAllByRole("cell")[0].textContent).toBe("WSakaARS, 1.01Team 3 via Team 1");
    expect(within(second).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["2.03", "2.02", "Team 1via Team 3"]);
    expect(fact(nextHead)).toBe("Team 3, then Team 1");
    expect(fact(yourNextHead(true))).toBe("Round 2, pick 2 in 3 picks");
  });

  it("logs a traded pick whose owner is no longer in the order, and shows the slot as it was", async () => {
    const [one] = draftOrder.map((team) => team.teamId);
    const gone = "gone" as typeof one;
    const logged = silenceConsoleError();
    openDraft({ draft: liveDraft({ picksMade: 0 }), board: { ...emptyBoard, tradedPicks: [{ round: 2, teamId: one, ownerId: gone }] } });
    const [, second] = await boardRows();
    expect(within(second).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["2.03", "2.02", "2.01"]);
    expect(logged).toHaveBeenCalledWith(expect.stringContaining("not in the draft order"), gone);
  });

  it("says the draft is paused, and its clock stands still", async () => {
    openDraft({ draft: liveDraft({ picksMade: 0, paused: true }), board: emptyBoard });
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toContain(stateWords.paused);
    expect(fact(clockAPickHead(90))).toBe("0:48");
    expect(fact(yourNextHead(false))).toBe("Round 1, pick 2 in 1 pick");
  });

  it("S04.42 while paused, the board's pick on the clock says Paused, and its clock and the header's are muted, standing still", async () => {
    openDraft({ draft: liveDraft({ picksMade: 0, paused: true }), board: emptyBoard });
    const [first] = await boardRows();
    const onClock = within(first).getAllByRole("cell")[0];
    expect(onClock.textContent).toBe(`${stateWords.paused}1.01, 0:48`);
    expect(within(onClock).getByText(stateWords.paused).className).toContain("text-muted");
    const clock = screen.getByText(clockAPickHead(90), { selector: "dt" }).nextElementSibling!.firstElementChild!;
    expect(clock.className).toContain("text-muted");
    expect(clock.className).not.toContain("text-derived");
  });

  it("S04.42 while running, the board's pick on the clock says so, its header clock bright", async () => {
    openDraft({ draft: liveDraft({ picksMade: 0 }), board: emptyBoard });
    const [first] = await boardRows();
    expect(within(first).getAllByRole("cell")[0].textContent).toBe(`${onTheClockHead}1.01, 0:48`);
    expect(screen.getByText(clockAPickHead(90), { selector: "dt" }).nextElementSibling!.firstElementChild!.className).toContain("text-derived");
  });

  it("S04.22 says the draft resumed after a break while the pick is back on its full clock after the site was down, and not otherwise", async () => {
    openDraft({ draft: liveDraft({ picksMade: 0, afterBreak: true }), board: emptyBoard });
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toContain(afterBreakWords);
  });

  it("S04.22 says nothing of a break on a live draft that had none", async () => {
    openDraft({ draft: liveDraft({ picksMade: 0 }), board: emptyBoard });
    expect((await screen.findByRole("heading", { level: 1 })).textContent).not.toContain(afterBreakWords);
  });

  it("shows six rounds, and every round on the whole board", async () => {
    openDraft({ draft: liveDraft({ picksMade: 9, rounds: 8 }), board: emptyBoard });
    expect(await boardRows()).toHaveLength(6);
    expect(within(await board()).getByText(roundsShownWords(1, 6, 8))).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: wholeBoardWords }));
    expect(await boardRows()).toHaveLength(8);
    expect(screen.getByRole("button", { name: wholeBoardWords }).getAttribute("aria-pressed")).toBe("true");
  });
});

it("says when the draft is over, every pick on the board", async () => {
  const picks = [pickOf(1, 0, "A"), pickOf(2, 1, "B"), pickOf(3, 2, "C"), pickOf(4, 2, "D"), pickOf(5, 1, "E"), pickOf(6, 0, "F")];
  openDraft({ draft: { status: "over", startedAt: 0, rounds: 2, order: draftOrder, picksMade: 6 }, board: { ...emptyBoard, picks } });
  expect((await screen.findByRole("heading", { level: 1 })).textContent).toContain(stateWords.over);
  const rows = await boardRows();
  expect(within(rows[1]).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["WFARS, 2.03", "WEARS, 2.02", "WDARS, 2.01"]);
});
