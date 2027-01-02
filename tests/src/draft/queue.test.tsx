// The draft room's queue, do-not-draft list and auto-pick (#1100; spec/04, Auto-pick and The queue
// and the ranking): the manager ranks his queue, dragging a row or moving it a place by key, takes
// players off either list, adds his whole Scouting shortlist, turns auto-pick on himself and takes
// control back, and sees when auto-pick took a pick for him. Someone who runs no team sees none of
// it.

import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { draftListRefusals } from "../../../convex/draft/draftLists";
import { pickRefusals } from "../../../convex/draft/draftPicks";
import { DRAFT_PATH, SCOUTING_PATH } from "../../../src/frame/menu";
import { chipWords } from "../../../src/shared/words";
import {
  addWholeShortlistWords,
  AUTO_PICK_TITLE,
  BOARD_TITLE,
  DO_NOT_DRAFT_TITLE,
  doNotDraftAside,
  doNotDraftListLabel,
  emptyQueueWords,
  fromShortlistWords,
  goneWords,
  missedPicksWords,
  moveLabel,
  QUEUE_TITLE,
  queueAside,
  queueListLabel,
  shortlistAddedWords,
  takenWords,
  takeOffLabel,
  turnOnAutoPickWords,
} from "../../../src/draft/words";
import { draftListed, emptyBoard, type DraftData } from "../../support/src/draft.harness";
import { commissioner, league, manager, openApp } from "../../support/src/shell.harness";

const FERNANDES = draftListed(1, "B. Fernandes");
const MITOMA = draftListed(2, "Mitoma");
const KUDUS = draftListed(3, "Kudus");
const RODON = draftListed(4, "Rodon");
const LISTS = { queue: [FERNANDES, MITOMA, KUDUS], doNotDraft: [RODON] };

const openDraft = (draft: DraftData = {}, session = manager) => openApp(DRAFT_PATH, session, { draft: { lists: LISTS, ...draft } });
const queuePanel = () => screen.findByRole("region", { name: QUEUE_TITLE });
const autoPickPanel = () => screen.findByRole("region", { name: AUTO_PICK_TITLE });
const queueRows = async () => within(within(await queuePanel()).getByRole("list", { name: queueListLabel })).getAllByRole("listitem");

describe("the queue", () => {
  it("lists the manager's queue first choice first, with its count, his place and club for each", async () => {
    openDraft();
    const panel = await queuePanel();
    expect(within(panel).getByText("3, only you see it")).toBeTruthy();
    const rows = await queueRows();
    expect(rows.map((row) => row.textContent)).toEqual(["⠿1WB. FernandesARS✕", "⠿2WMitomaARS✕", "⠿3WKudusARS✕"]);
  });

  it("works before the draft starts", async () => {
    openDraft();
    expect(await queueRows()).toHaveLength(3);
    expect(await autoPickPanel()).toBeTruthy();
  });

  it("keeps a player who has left the Premier League listed under the men still free, greyed out and saying so (S04.25, #5030)", async () => {
    openDraft({ lists: { ...LISTS, queue: [FERNANDES, { ...MITOMA, gone: true }, KUDUS] } });
    const rows = await queueRows();
    expect(rows[2].textContent).toBe(`WMitomaARS${goneWords}✕`);
    expect(rows[2].className).toContain("text-muted");
    expect(rows[0].className).not.toContain("text-muted");
  });

  it("S04.25: shows a drafted player under the men still free, greyed out, naming his team and unnumbered, and counts only the men still free (#4448, #5030)", async () => {
    openDraft({ lists: { ...LISTS, queue: [{ ...FERNANDES, ownerTeamName: "Team 1" }, MITOMA, KUDUS] } });
    const panel = await queuePanel();
    expect(within(panel).getByText(queueAside(2, 3))).toBeTruthy();
    const rows = await queueRows();
    expect(rows.map((row) => row.textContent)).toEqual(["⠿1WMitomaARS✕", "⠿2WKudusARS✕", `WB. FernandesARS${takenWords("Team 1")}✕`]);
    expect(rows[2].className).toContain("text-muted");
    expect(within(rows[2]).getByText("B. Fernandes").className).not.toContain("font-semibold");
    expect(rows[0].className).not.toContain("text-muted");
    expect(within(rows[0]).getByText("Mitoma").className).toContain("font-semibold");
  });

  it("S04.25: a drafted player's pick undone puts him back where he was in the queue (#5030)", async () => {
    const app = openDraft({ lists: { ...LISTS, queue: [{ ...FERNANDES, ownerTeamName: "Team 1" }, MITOMA, KUDUS] } });
    expect((await queueRows())[2].textContent).toContain("B. Fernandes");
    app.draft.listsHold(LISTS);
    expect((await queueRows()).map((row) => row.textContent)).toEqual(["⠿1WB. FernandesARS✕", "⠿2WMitomaARS✕", "⠿3WKudusARS✕"]);
  });

  it("S04.25: a man moved past a drafted one saves the place shown (#5030)", async () => {
    // Saved: Fernandes (drafted), Mitoma, Kudus. Shown: Mitoma 1, Kudus 2, Fernandes.
    const app = openDraft({ lists: { ...LISTS, queue: [{ ...FERNANDES, ownerTeamName: "Team 1" }, MITOMA, KUDUS] } });
    const panel = await queuePanel();
    within(panel).getByRole("button", { name: moveLabel("Kudus", 2) }).focus();
    await userEvent.keyboard("{ArrowUp}");
    // Right before Mitoma, Fernandes keeping his saved place above them both.
    expect(app.draft.listChanges.move).toHaveBeenLastCalledWith(league.leagueId, KUDUS.playerId, 2);

    const rows = await queueRows();
    const fernandes = rows[2];
    fireEvent.dragStart(rows[0], { dataTransfer: { setData: () => undefined, effectAllowed: "" } });
    fireEvent.dragOver(fernandes);
    fireEvent.drop(fernandes);
    // Dropped on the drafted man: last of the men still free.
    expect(app.draft.listChanges.move).toHaveBeenLastCalledWith(league.leagueId, MITOMA.playerId, 3);
  });

  it("S05.59: a man in the queue or on the do-not-draft list has the players list's mark when he is out (#5030)", async () => {
    const flag = { availability: "out", availabilityReason: "Knee Injury", sidelineKind: "injury" } as const;
    openDraft({ flags: new Map([[MITOMA.playerId, flag], [RODON.playerId, flag]]) });
    const panel = await queuePanel();
    const marks = within(panel).getAllByTitle(chipWords(flag)!);
    expect(marks.map((mark) => mark.closest("li")!.textContent)).toEqual(["⠿2WMitomaARS✕", "WRodonARS✕"]);
  });

  it("S04.25: says the queue's men are all gone once every one of them is drafted, his rows kept (#4941)", async () => {
    openDraft({ lists: { ...LISTS, queue: LISTS.queue.map((player) => ({ ...player, ownerTeamName: "Team 1" })) } });
    expect(within(await queuePanel()).getByText("0 of 3 left, only you see it")).toBeTruthy();
    expect(await queueRows()).toHaveLength(3);
  });

  it("S04.25: names the team that drafted a player on the do-not-draft list (#4448)", async () => {
    openDraft({ lists: { ...LISTS, doNotDraft: [{ ...RODON, ownerTeamName: "Team 3" }] } });
    const list = within(await queuePanel()).getByRole("list", { name: doNotDraftListLabel });
    expect(within(list).getByText(takenWords("Team 3"))).toBeTruthy();
  });

  it("says when it is empty", async () => {
    openDraft({ lists: { queue: [], doNotDraft: [] } });
    expect(within(await queuePanel()).getByText(emptyQueueWords)).toBeTruthy();
  });

  it("a row dragged onto another takes its place", async () => {
    const app = openDraft();
    const rows = await queueRows();
    fireEvent.dragStart(rows[0], { dataTransfer: { setData: () => undefined, effectAllowed: "" } });
    fireEvent.dragOver(rows[2]);
    fireEvent.drop(rows[2]);
    expect(app.draft.listChanges.move).toHaveBeenCalledWith(league.leagueId, FERNANDES.playerId, 3);
  });

  it("the keyboard stays on a moved man's handle, so two presses move him two places (#5030)", async () => {
    const app = openDraft();
    // The server saves each move, as convex/draft/draftLists.ts's move does with no one hidden.
    let queue = LISTS.queue;
    app.draft.listChanges.move.mockImplementation(async (_leagueId, code, place) => {
      const rest = queue.filter((player) => player.playerId !== code);
      queue = [...rest.slice(0, place - 1), queue.find((player) => player.playerId === code)!, ...rest.slice(place - 1)];
      app.draft.listsHold({ ...LISTS, queue });
      return null;
    });
    within(await queuePanel()).getByRole("button", { name: moveLabel("B. Fernandes", 1) }).focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(within(await queuePanel()).getByRole("button", { name: moveLabel("B. Fernandes", 2) }));
    await userEvent.keyboard("{ArrowDown}");
    expect(app.draft.listChanges.move).toHaveBeenLastCalledWith(league.leagueId, FERNANDES.playerId, 3);
    expect((await queueRows()).map((row) => row.textContent)).toEqual(["⠿1WMitomaARS✕", "⠿2WKudusARS✕", "⠿3WB. FernandesARS✕"]);
  });

  it("a moved man's handle lets the keyboard go once the manager clicks away, even onto nothing (#5030)", async () => {
    const app = openDraft();
    let queue = LISTS.queue;
    app.draft.listChanges.move.mockImplementation(async (_leagueId, code, place) => {
      const rest = queue.filter((player) => player.playerId !== code);
      queue = [...rest.slice(0, place - 1), queue.find((player) => player.playerId === code)!, ...rest.slice(place - 1)];
      app.draft.listsHold({ ...LISTS, queue });
      return null;
    });
    within(await queuePanel()).getByRole("button", { name: moveLabel("B. Fernandes", 1) }).focus();
    await userEvent.keyboard("{ArrowDown}");
    const handle = within(await queuePanel()).getByRole("button", { name: moveLabel("B. Fernandes", 2) });
    expect(document.activeElement).toBe(handle);
    // A click on empty space: the keyboard goes nowhere.
    handle.blur();
    // Another change moves his row, as another tab's edit would.
    app.draft.listsHold({ ...LISTS, queue: [FERNANDES, MITOMA, KUDUS] });
    await within(await queuePanel()).findByRole("button", { name: moveLabel("B. Fernandes", 1) });
    expect(document.activeElement).toBe(document.body);
  });

  it("the arrow keys on a row's handle move him a place, never past either end", async () => {
    const app = openDraft();
    const panel = await queuePanel();
    within(panel).getByRole("button", { name: moveLabel("Mitoma", 2) }).focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(app.draft.listChanges.move).toHaveBeenLastCalledWith(league.leagueId, MITOMA.playerId, 1);

    within(panel).getByRole("button", { name: moveLabel("Kudus", 3) }).focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(app.draft.listChanges.move).toHaveBeenCalledTimes(1);
  });

  it("the cross takes him off the queue", async () => {
    const app = openDraft();
    await userEvent.click(within(await queuePanel()).getByRole("button", { name: takeOffLabel("Mitoma", "queue") }));
    expect(app.draft.listChanges.remove).toHaveBeenCalledWith(league.leagueId, MITOMA.playerId, "queue");
  });

  it("links to Scouting's shortlist", async () => {
    const app = openDraft();
    await userEvent.click(within(await queuePanel()).getByRole("link", { name: new RegExp(fromShortlistWords) }));
    expect(app.path()).toBe(SCOUTING_PATH);
  });

  it("Add my whole shortlist adds it, and says how many went in and how many were left out", async () => {
    const app = openDraft({ shortlistAdded: { added: 12, leftOut: 3 } });
    const panel = await queuePanel();
    await userEvent.click(within(panel).getByRole("button", { name: addWholeShortlistWords }));
    expect(app.draft.listChanges.addShortlist).toHaveBeenCalledWith(league.leagueId);
    expect(within(panel).getByRole("status").textContent).toBe(shortlistAddedWords(12, 3));
  });

  it("says the server's refusal", async () => {
    const refusal = draftListRefusals.notQueued("Mitoma");
    openDraft({ refusal });
    await userEvent.click(within(await queuePanel()).getByRole("button", { name: takeOffLabel("Mitoma", "queue") }));
    expect((await screen.findByRole("alert")).textContent).toBe(refusal);
  });
});

describe("the do-not-draft list", () => {
  it("lists his do-not-draft players under the queue, with its count", async () => {
    openDraft();
    const section = within(await queuePanel()).getByRole("region", { name: DO_NOT_DRAFT_TITLE });
    expect(within(section).getByText(doNotDraftAside(1))).toBeTruthy();
    const rows = within(within(section).getByRole("list", { name: doNotDraftListLabel })).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent)).toEqual(["WRodonARS✕"]);
  });

  it("the cross takes him off it", async () => {
    const app = openDraft();
    await userEvent.click(within(await queuePanel()).getByRole("button", { name: takeOffLabel("Rodon", "doNotDraft") }));
    expect(app.draft.listChanges.remove).toHaveBeenCalledWith(league.leagueId, RODON.playerId, "doNotDraft");
  });
});

describe("auto-pick", () => {
  it("off it: his missed picks against the league's limit, and Turn auto-pick on", async () => {
    const app = openDraft({ board: { ...emptyBoard, yourAutoPick: { on: false, timeouts: 1, limit: 2 } } });
    const panel = await autoPickPanel();
    expect(panel.textContent).toContain(`Missed picks 1 of 2. ${missedPicksWords(2)}`);
    await userEvent.click(within(panel).getByRole("button", { name: turnOnAutoPickWords }));
    expect(app.draft.listChanges.turnOnAutoPick).toHaveBeenCalledWith(league.leagueId);
  });

  it("with a limit of one: says it in the singular", async () => {
    openDraft({ board: { ...emptyBoard, yourAutoPick: { on: false, timeouts: 0, limit: 1 } } });
    expect((await autoPickPanel()).textContent).toContain("Missed picks 0 of 1. After 1 missed pick you go on auto-pick."); // one-home-ok: pins the singular the words build
  });

  it("S04.37: counts missed picks, never timeouts", async () => {
    openDraft({ board: { ...emptyBoard, yourAutoPick: { on: false, timeouts: 1, limit: 2 } } });
    const text = (await autoPickPanel()).textContent ?? "";
    expect(text).toContain("Missed picks 1 of 2. After 2 missed picks you go on auto-pick.");
    expect(text.toLowerCase()).not.toContain("timeout");
  });

  it("with no limit: says the league never puts him on it", async () => {
    openDraft({ board: { ...emptyBoard, yourAutoPick: { on: false, timeouts: 0, limit: null } } });
    expect((await autoPickPanel()).textContent).toContain(`Missed picks 0. ${missedPicksWords(null)}`);
  });

  it("says the server's refusal", async () => {
    openDraft({ refusal: pickRefusals.over });
    await userEvent.click(within(await autoPickPanel()).getByRole("button", { name: turnOnAutoPickWords }));
    expect((await screen.findByRole("alert")).textContent).toBe(pickRefusals.over);
  });
});

describe("someone who runs no team", () => {
  it("sees no queue and no auto-pick", async () => {
    openDraft({ lists: null, board: { ...emptyBoard, yourTeamId: null, yourAutoPick: null } }, commissioner);
    expect(await screen.findByRole("region", { name: BOARD_TITLE })).toBeTruthy();
    expect(screen.queryByRole("region", { name: QUEUE_TITLE })).toBeNull();
    expect(screen.queryByRole("region", { name: AUTO_PICK_TITLE })).toBeNull();
  });
});
