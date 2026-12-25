// The admin's "Create a league" (spec/13, Creating a league): its form, and what it says when
// the league isn't made.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { admin, openApp, yourLeaguesHeading } from "../../support/src/shell.harness";
import { ADMIN_PATH } from "../../../src/admin/paths";
import { ADMIN_TITLE } from "../../../src/admin/words";
import { LEAGUES_PATH, NEW_LEAGUE_PATH } from "../../../src/leagues/paths";
import {
  adminWords,
  backToLeaguesWords,
  createLeagueHint,
  LEAGUES_TITLE,
  NEW_LEAGUE_TITLE,
  gameModeFixedWords,
  gameModeHints,
  gameModeWords,
  needsWords,
  newLeagueLabels,
  newLeagueTabWords,
  noCommissionerWords,
  type NewLeagueTab,
} from "../../../src/leagues/words";
import { LEAGUE_NAME_MAX } from "../../../convex/leagues/leagueLimits";
import { PREMIER_LEAGUE_TITLE, SCOTTISH_PREMIERSHIP_TITLE } from "../../../src/shared/words";
import { refusals } from "../../../convex/shared/leagueAccess";

const maxTeamsBox = () => screen.getByRole("spinbutton", { name: newLeagueLabels.maxTeams });
async function typeMaxTeams(maxTeams: string) {
  await userEvent.clear(maxTeamsBox());
  await userEvent.type(maxTeamsBox(), maxTeams);
}

const openLeagueTab = async (tab: NewLeagueTab) => userEvent.click(await screen.findByRole("button", { name: newLeagueTabWords[tab] }));
const createButton = () => screen.getByRole("button", { name: newLeagueLabels.create }) as HTMLButtonElement;
const noCommissionerTick = () => screen.getByRole("checkbox", { name: `${noCommissionerWords}. ${newLeagueLabels.noCommissioner}` });

/** Fills the form in as the admin would, tab by tab, and sends it. */
async function fillIn({ name = "Mini beta", maxTeams = "4", commissionerEmail = "commish@example.com" } = {}) {
  await userEvent.type(await screen.findByRole("textbox", { name: newLeagueLabels.name }), name);
  await typeMaxTeams(maxTeams);
  await openLeagueTab("commissioner");
  await userEvent.type(screen.getByRole("textbox", { name: newLeagueLabels.commissionerEmail }), commissionerEmail);
  await userEvent.click(screen.getByRole("button", { name: newLeagueLabels.create }));
}

describe("creating a league", () => {
  it("asks for the league with its name, its maximum as a number and its commissioner, then shows the admin's leagues", async () => {
    const app = openApp(NEW_LEAGUE_PATH, admin);
    await fillIn();

    expect(app.leagues.createLeague).toHaveBeenCalledWith({ name: "Mini beta", maxTeams: 4, commissionerEmail: "commish@example.com", noCommissioner: false, classic: false });
    expect(await yourLeaguesHeading()).toBeTruthy();
    expect(app.path()).toBe(LEAGUES_PATH);
  });

  it("S13.15: starts at a maximum of 8 teams", async () => {
    openApp(NEW_LEAGUE_PATH, admin);
    await screen.findByRole("textbox", { name: newLeagueLabels.name });
    expect(maxTeamsBox()).toHaveProperty("value", "8");
  });

  it("S01.1: ticking No commissioner makes the email its set-up manager's", async () => {
    const app = openApp(NEW_LEAGUE_PATH, admin);
    await userEvent.type(await screen.findByRole("textbox", { name: newLeagueLabels.name }), "Mini beta");
    await typeMaxTeams("4");
    await openLeagueTab("commissioner");
    await userEvent.click(noCommissionerTick());
    expect(screen.getByText(needsWords.setUpEmail)).toBeTruthy();
    await userEvent.type(screen.getByRole("textbox", { name: newLeagueLabels.setUpEmail }), "setup@example.com");
    await userEvent.click(screen.getByRole("button", { name: newLeagueLabels.create }));

    expect(app.leagues.createLeague).toHaveBeenCalledWith({ name: "Mini beta", maxTeams: 4, commissionerEmail: "setup@example.com", noCommissioner: true, classic: false });
  });

  it("says why a league wasn't made, and stays on the form with what was typed", async () => {
    const app = openApp(NEW_LEAGUE_PATH, admin);
    app.leagues.createLeague.mockResolvedValue(refusals.notAdmin);
    await fillIn();

    expect((await screen.findByRole("alert")).textContent).toBe(refusals.notAdmin);
    await openLeagueTab("league");
    expect((screen.getByRole("textbox", { name: newLeagueLabels.name }) as HTMLInputElement).value).toBe("Mini beta");
    expect(app.path()).toBe(NEW_LEAGUE_PATH);
  });

  it(`says a name over ${LEAGUE_NAME_MAX} characters is refused, in the server's words`, async () => {
    const app = openApp(NEW_LEAGUE_PATH, admin);
    app.leagues.createLeague.mockResolvedValue(refusals.leagueNameTooLong);
    await fillIn({ name: "x".repeat(LEAGUE_NAME_MAX + 1) });

    expect((await screen.findByRole("alert")).textContent).toBe(`A league's name is up to ${LEAGUE_NAME_MAX} characters.`);
    expect(app.leagues.createLeague).toHaveBeenCalledWith(expect.objectContaining({ name: "x".repeat(LEAGUE_NAME_MAX + 1) }));
  });

  it("can't be sent twice while the first is on its way", async () => {
    const app = openApp(NEW_LEAGUE_PATH, admin);
    app.leagues.createLeague.mockReturnValue(new Promise(() => {}));
    await fillIn();

    expect((screen.getByRole("button", { name: newLeagueLabels.create }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("LG-046 S13.4: Create the league double-clicked asks for one league, not two", async () => {
    const app = openApp(NEW_LEAGUE_PATH, admin);
    app.leagues.createLeague.mockReturnValue(new Promise(() => {}));
    await fillIn();
    await userEvent.dblClick(screen.getByRole("button", { name: newLeagueLabels.create }));

    expect(app.leagues.createLeague).toHaveBeenCalledTimes(1);
  });

  it("says the name's limit, and under Create the league that a link is emailed, with no line under the email (#1498)", async () => {
    openApp(NEW_LEAGUE_PATH, admin);
    const nameBox = await screen.findByRole("textbox", { name: newLeagueLabels.name });

    expect(document.getElementById(nameBox.getAttribute("aria-describedby") ?? "")?.textContent).toBe(`Up to ${LEAGUE_NAME_MAX} characters.`);
    // The approved picture of 25 Dec 2026 moved the email's line from under Create the league to under the email.
    await openLeagueTab("commissioner");
    const emailBox = screen.getByRole("textbox", { name: newLeagueLabels.commissionerEmail });
    expect(document.getElementById(emailBox.getAttribute("aria-describedby") ?? "")?.textContent).toBe(createLeagueHint);
    expect(screen.getAllByText(createLeagueHint)).toHaveLength(1);
  });

  it("titles the page in a panel's plate, with the Admin panel beside the form opening the dashboard and Your leagues", async () => {
    const app = openApp(NEW_LEAGUE_PATH, admin);
    expect(await screen.findByRole("heading", { level: 1, name: NEW_LEAGUE_TITLE })).toBeTruthy();
    const adminPanel = screen.getByRole("region", { name: adminWords });

    expect(within(adminPanel).getByRole("link", { name: ADMIN_TITLE }).getAttribute("href")).toBe(ADMIN_PATH);
    await userEvent.click(within(adminPanel).getByRole("link", { name: LEAGUES_TITLE }));
    expect(await yourLeaguesHeading()).toBeTruthy();
    expect(app.path()).toBe(LEAGUES_PATH);
  });

  it("S22.2: makes a classic league when Classic is picked, saying what each mode is and that it can't be changed", async () => {
    const app = openApp(NEW_LEAGUE_PATH, admin);
    await openLeagueTab("game");
    expect(screen.getByRole("radio", { name: gameModeWords.normal })).toHaveProperty("checked", true);
    expect(screen.getByText(gameModeHints.normal)).toBeTruthy();
    expect(screen.getByText(gameModeFixedWords)).toBeTruthy();

    await userEvent.click(screen.getByRole("radio", { name: gameModeWords.classic }));
    expect(screen.getByText(gameModeHints.classic)).toBeTruthy();
    await openLeagueTab("league");
    await fillIn();

    expect(app.leagues.createLeague).toHaveBeenCalledWith(expect.objectContaining({ name: "Mini beta", classic: true }));
  });

  it("shows the competitions as a placeholder: the Premier League ticked, neither to be changed (#1429)", async () => {
    openApp(NEW_LEAGUE_PATH, admin);
    await openLeagueTab("game");
    const tick = (name: string) => screen.getByRole("checkbox", { name });

    expect(tick(PREMIER_LEAGUE_TITLE)).toMatchObject({ checked: true, disabled: true });
    expect(tick(SCOTTISH_PREMIERSHIP_TITLE)).toMatchObject({ checked: false, disabled: true });
  });

  it("greys Create the league until it can be made, saying what it still needs, with what was typed kept across the tabs", async () => {
    openApp(NEW_LEAGUE_PATH, admin);
    const nameBox = await screen.findByRole("textbox", { name: newLeagueLabels.name });
    expect(createButton().disabled).toBe(true);
    expect(screen.getByText(needsWords.name)).toBeTruthy();

    await userEvent.type(nameBox, "Mini beta");
    await typeMaxTeams("21");
    expect(screen.getByText(needsWords.maxTeams)).toBeTruthy();
    await typeMaxTeams("4");
    await openLeagueTab("commissioner");
    expect(screen.getByText(needsWords.commissionerEmail)).toBeTruthy();
    expect(createButton().disabled).toBe(true);

    await userEvent.type(screen.getByRole("textbox", { name: newLeagueLabels.commissionerEmail }), "commish@example.com");
    expect(createButton().disabled).toBe(false);
    await openLeagueTab("league");
    expect(screen.getByRole("textbox", { name: newLeagueLabels.name })).toHaveProperty("value", "Mini beta");
    expect(maxTeamsBox()).toHaveProperty("value", "4");
  });

  it("goes back to the admin's leagues without making one", async () => {
    const app = openApp(NEW_LEAGUE_PATH, admin);
    await userEvent.click(await screen.findByRole("link", { name: backToLeaguesWords }));

    expect(await yourLeaguesHeading()).toBeTruthy();
    expect(app.leagues.createLeague).not.toHaveBeenCalled();
  });
});
