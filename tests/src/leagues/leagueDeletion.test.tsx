// Deleting a league (#75, spec/13, Deleting): Delete league and its plain confirm on Commissioner >
// Settings' League tab (S12.18), for the admin or the commissioner, and on Your leagues Undo
// while it's being deleted.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { GAMEWEEKS_TITLE } from "../../../src/gameweeks/words";
import { COMMISSIONER_SETTINGS_PATH } from "../../../src/frame/menu";
import { rulesPath } from "../../../src/leagueSettings/paths";
import { RULES_TITLE, SETTINGS_TABS, settingsTabWords } from "../../../src/leagueSettings/words";
import { INVITES_TITLE } from "../../../src/joining/words";
import { SQUADS_TITLE } from "../../../src/squads/words";
import { adminSeeing, beingDeleted, coCommissioned, commissioned, deleterOf, league, managerIn, openApp } from "../../support/src/shell.harness";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { beingDeleted as beingDeletedLine, confirmDelete, confirmDeleteWords, deleteLeagueWords, LEAGUES_TITLE, undoWords } from "../../../src/leagues/words";

const DELETES_AT = Date.parse("2026-10-21T09:00:00Z");
const deleter = deleterOf(beingDeleted(commissioned, { deletesAt: DELETES_AT }));

const deleteButton = () => screen.queryByRole("button", { name: deleteLeagueWords });
/** Delete league, once the League tab, where it alone shows (S12.18), is opened. */
async function deleteButtonShown() {
  await userEvent.click(await screen.findByRole("button", { name: settingsTabWords.league }));
  return screen.findByRole("button", { name: deleteLeagueWords });
}

describe("Delete league", () => {
  it.each([
    ["the commissioner", managerIn(commissioned)],
    ["the admin, in the league", { ...adminSeeing({ ...league, roles: [], teamName: null }), inLeague: true, currentLeagueId: league.leagueId }],
  ])("%s is offered it", async (_, session) => {
    openApp(COMMISSIONER_SETTINGS_PATH, session);
    expect(await deleteButtonShown()).toBeTruthy();
  });

  // The server refuses him too: tests/convex/leagues/leagueDeletion.test.ts.
  it("S12.18: the co-commissioner isn't, on any of its tabs", async () => {
    openApp(COMMISSIONER_SETTINGS_PATH, managerIn(coCommissioned));
    for (const tab of SETTINGS_TABS) {
      await userEvent.click(await screen.findByRole("button", { name: settingsTabWords[tab] }));
      expect(deleteButton()).toBeNull();
    }
  });

  it("a manager who runs nothing isn't, on the league's Rules", async () => {
    openApp(rulesPath(league.leagueId), managerIn(league));
    await screen.findByRole("heading", { name: RULES_TITLE });
    expect(deleteButton()).toBeNull();
  });

  it("asks first, and deletes the league once confirmed", async () => {
    const app = openApp(COMMISSIONER_SETTINGS_PATH, managerIn(commissioned));
    await userEvent.click(await deleteButtonShown());
    expect(screen.getByText(confirmDelete(league.name))).toBeTruthy();
    expect(app.leagues.deleteLeague).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: confirmDeleteWords.yes }));
    expect(app.leagues.deleteLeague).toHaveBeenCalledExactlyOnceWith(league.leagueId);
    // Where Undo is.
    expect(await screen.findByRole("heading", { name: LEAGUES_TITLE })).toBeTruthy();
  });

  it("LG-149 (spec/13 Deleting: only once it's gone is each manager told): the confirm says the email waits for the end, not at once", async () => {
    openApp(COMMISSIONER_SETTINGS_PATH, managerIn(commissioned));
    await userEvent.click(await deleteButtonShown());
    const [atOnce, later] = screen.getByText(confirmDelete(league.name)).textContent!.split("You can undo it");
    expect(atOnce).not.toContain("emailed");
    expect(later).toContain("gone for good");
    expect(later).toContain("everyone else in it is emailed");
  });

  it("Keep it deletes nothing", async () => {
    const app = openApp(COMMISSIONER_SETTINGS_PATH, managerIn(commissioned));
    await userEvent.click(await deleteButtonShown());
    await userEvent.click(screen.getByRole("button", { name: confirmDeleteWords.no }));

    expect(screen.queryByText(confirmDelete(league.name))).toBeNull();
    expect(deleteButton()).toBeTruthy();
    expect(app.leagues.deleteLeague).not.toHaveBeenCalled();
  });

  it("says why, when the server refuses", async () => {
    const app = openApp(COMMISSIONER_SETTINGS_PATH, managerIn(commissioned));
    app.leagues.deleteLeague.mockResolvedValue("Only the league's commissioner or the admin can delete it.");
    await userEvent.click(await deleteButtonShown());
    await userEvent.click(screen.getByRole("button", { name: confirmDeleteWords.yes }));

    const refusal = await screen.findByRole("alert");
    expect(refusal.textContent).toBe("Only the league's commissioner or the admin can delete it.");
    // In the alert strip, as every refusal is (Problem).
    expect(refusal.classList.contains("alert-strip")).toBe(true);
  });
});

describe("a league being deleted", () => {
  it("shows when it goes on London's clock, and Undo undoes it", async () => {
    const app = openApp(LEAGUES_PATH, deleter);

    expect((await screen.findByText(beingDeletedLine(DELETES_AT))).textContent).toContain("Wednesday 21 October at 10am BST");
    expect(deleteButton()).toBeNull();
    // Frozen, it offers nothing to change: no gameweeks, no invites, no squads.
    expect(screen.queryByRole("link", { name: GAMEWEEKS_TITLE })).toBeNull();
    expect(screen.queryByRole("link", { name: INVITES_TITLE })).toBeNull();
    expect(screen.queryByRole("link", { name: SQUADS_TITLE })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: undoWords }));
    expect(app.leagues.undoDeletion).toHaveBeenCalledExactlyOnceWith(league.leagueId);
  });

  it("says why Undo didn't work", async () => {
    const app = openApp(LEAGUES_PATH, deleter);
    app.leagues.undoDeletion.mockResolvedValue("It's too late to undo: the league is being deleted for good.");
    await userEvent.click(await screen.findByRole("button", { name: undoWords }));

    const refusal = await screen.findByRole("alert");
    expect(refusal.textContent).toBe("It's too late to undo: the league is being deleted for good.");
    // The league is already the alert strip, so the refusal is a line in it, not a strip inside a strip.
    expect(refusal.classList.contains("alert-strip")).toBe(false);
    expect(refusal.closest(".alert-strip")).toBeTruthy();
  });

  it("is a strip under Your leagues, named, not a row of the table (its approved picture)", async () => {
    openApp(LEAGUES_PATH, deleter);
    const line = await screen.findByText(beingDeletedLine(DELETES_AT));
    expect(line.closest("p")?.textContent).toBe(`${league.name} ${beingDeletedLine(DELETES_AT)}`);
    expect(line.closest("table")).toBeNull();
    expect(screen.queryByRole("rowheader", { name: new RegExp(`^${league.name}`) })).toBeNull();
  });
});

it("S12.18: the keyboard goes to Delete league's question, and back to its button on Keep it", async () => {
  openApp(COMMISSIONER_SETTINGS_PATH, managerIn(commissioned));
  const open = await deleteButtonShown();
  expect(document.activeElement).not.toBe(open);
  await userEvent.click(open);
  expect(document.activeElement).toBe(screen.getByRole("alertdialog", { name: confirmDelete(league.name) }));
  await userEvent.click(screen.getByRole("button", { name: confirmDeleteWords.no }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: deleteLeagueWords }));
});
