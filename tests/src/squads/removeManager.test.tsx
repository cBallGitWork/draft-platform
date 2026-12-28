// Removing a manager from Squads (#134, spec/13 Leaving, S13.3): the picked team's manager, and a Remove,
// asked first; the server's refusal is shown as is; a team with none has the way to invite one.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { refusals } from "../../../convex/shared/leagueAccess";
import { COMMISSIONER_INVITES_PATH, COMMISSIONER_SQUADS_PATH } from "../../../src/frame/menu";
import { inviteManagerWords, MANAGER_TITLE, noManagerWords, removeWords } from "../../../src/squads/words";
import { commissioner, league, openApp } from "../../support/src/shell.harness";
import { squadWithWarnings } from "../../support/src/squads.harness";

const DAN = "dan@example.com";
const team1 = { ...squadWithWarnings("team-1", "Team 1"), managerName: "Dan", managerEmail: DAN };
const vacated = { ...team1, managerName: null, managerEmail: null };

const openPage = (squad: ReturnType<typeof squadWithWarnings> = team1) => openApp(COMMISSIONER_SQUADS_PATH, commissioner, { squads: { squads: [squad] } });
const managerPanel = async () => within(await screen.findByRole("region", { name: MANAGER_TITLE }));
const askToRemoveDan = async () => userEvent.click((await managerPanel()).getByRole("button", { name: removeWords.button("Dan") }));

describe("the picked team's manager", () => {
  it("is named, with their email, and can be removed", async () => {
    openPage();
    const panel = await managerPanel();
    expect(panel.getByText("Dan")).toBeTruthy();
    expect(panel.getByText(DAN)).toBeTruthy();
    expect(panel.queryByRole("link", { name: new RegExp(inviteManagerWords) })).toBeNull();
  });

  it("asks first, then removes the team's manager", async () => {
    const app = openPage();
    await askToRemoveDan();

    expect((await managerPanel()).getByText(removeWords.confirm("Dan", "Team 1"))).toBeTruthy();
    expect(app.squads.removeManager).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: removeWords.yes }));

    expect(app.squads.removeManager).toHaveBeenCalledExactlyOnceWith(league.leagueId, "team-1", DAN);
  });

  it("keeping them asks the server nothing", async () => {
    const app = openPage();
    await askToRemoveDan();
    await userEvent.click(screen.getByRole("button", { name: removeWords.no }));

    expect(app.squads.removeManager).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: removeWords.button("Dan") })).toBeTruthy();
  });

  it("closes the question once the team has another manager, so nobody is removed on a question asked about someone else", async () => {
    const app = openPage();
    await askToRemoveDan();
    app.squads.nowHolds([{ ...team1, managerName: "Eve", managerEmail: "eve@example.com" }]);

    expect(await screen.findByRole("button", { name: removeWords.button("Eve") })).toBeTruthy();
    expect(screen.queryByRole("button", { name: removeWords.yes })).toBeNull();
  });

  it("a team with none says so, and has the way to invite one to it", async () => {
    openPage(vacated);
    const panel = await managerPanel();
    expect(panel.getByText(noManagerWords)).toBeTruthy();
    expect(panel.queryByRole("button")).toBeNull();
    expect(panel.getByRole("link", { name: new RegExp(inviteManagerWords) }).getAttribute("href")).toBe(`${COMMISSIONER_INVITES_PATH}?team=team-1`);
  });

  it.each([
    ["the team has no manager by then", refusals.noManager],
    ["the team has another manager by then", refusals.otherManager],
    ["the person no longer runs the league", refusals.notRunner],
  ])("is told why the server refused: %s", async (_, refusal) => {
    const app = openPage();
    app.squads.removeManager.mockResolvedValue(refusal);
    await askToRemoveDan();
    await userEvent.click(screen.getByRole("button", { name: removeWords.yes }));

    expect((await (await managerPanel()).findByRole("alert")).textContent).toBe(refusal);
  });

  it("spec/13 Leaving: a refused removal brings Remove back beside the problem, with no question still up", async () => {
    const app = openPage();
    app.squads.removeManager.mockResolvedValue(refusals.otherManager);
    await askToRemoveDan();
    await userEvent.click(screen.getByRole("button", { name: removeWords.yes }));

    const panel = await managerPanel();
    expect((await panel.findByRole("alert")).textContent).toBe(refusals.otherManager);
    expect(panel.getByRole("button", { name: removeWords.button("Dan") })).toBeTruthy();
    expect(panel.queryByText(removeWords.confirm("Dan", "Team 1"))).toBeNull();
    expect(panel.queryByRole("button", { name: removeWords.yes })).toBeNull();
  });
});
