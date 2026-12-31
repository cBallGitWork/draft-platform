// My team's Settings tab (spec/12 S12.32, S12.33; spec/13, Teams; docs/design/approved/team/,
// README "Settings"): the team's name and its three colours, saved together by one Save.

import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MY_TEAM_PATH, MY_TEAM_SETTINGS_PATH } from "../../../src/frame/menu";
import { sectionTabsLabel } from "../../../src/frame/words";
import { countdownWords, placeWords, pointsShort } from "../../../src/myTeam/header/words";
import { otherTeamPath, otherTeamSettingsPath } from "../../../src/myTeam/paths";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { idOf, leagueTableOf } from "../../../src/table/drawnTable";
import {
  adminEditingWords,
  colourSlotLabels,
  discardSettingsWords,
  nameTakenWords,
  noColourWords,
  PREVIEW_TITLE,
  randomColoursWords,
  saveSettingsWords,
  secondFirstWords,
  teamColourNames,
  teamNameLabel,
  TEAM_SETTINGS_TITLE,
  teamSettingsSavedWords,
} from "../../../src/myTeam/words";
import { leagueAverageWords, menuWords } from "../../../src/shared/words";
import { MY_TEAM_ID, type MyTeamData } from "../../support/src/myTeam.harness";
import { adminSeeing, commissioned, league, manager, managerIn, openApp, withNoPart } from "../../support/src/shell.harness";
import { drawn } from "../../support/src/teamPaint";
import { MY_TEAM_NAME, THEIR_TEAM_NAME } from "../../support/src/teams.harness";

const openTeamSettings = (myTeam: MyTeamData = {}) => openApp(MY_TEAM_SETTINGS_PATH, manager, { myTeam });
const [MAIN, SECOND, THIRD] = colourSlotLabels;
const row = (label: string) => screen.getByRole("group", { name: label });
const swatch = (label: string, name: string) => within(row(label)).getByRole<HTMLButtonElement>("button", { name });
const teamSave = () => screen.getByRole<HTMLButtonElement>("button", { name: saveSettingsWords });
const nameBox = () => screen.getByRole<HTMLInputElement>("textbox", { name: teamNameLabel });
const pressed = (button: HTMLElement) => button.getAttribute("aria-pressed") === "true";

/** Types `name` into the name box in place of what it held. */
async function typeName(name: string) {
  await userEvent.clear(await screen.findByRole("textbox", { name: teamNameLabel }));
  await userEvent.type(nameBox(), name);
}

describe("reaching it", () => {
  it("S12.32: a manager opens it from My team's fifth tab, Settings", async () => {
    openApp(MY_TEAM_PATH, manager);
    await userEvent.click(within(await screen.findByRole("navigation", { name: sectionTabsLabel })).getByRole("link", { name: menuWords.settings }));
    expect((await screen.findByRole<HTMLInputElement>("textbox", { name: teamNameLabel })).value).toBe("Team 1");
  });
});

describe("its colours", () => {
  it("S12.33: random colours not saved yet are said by a live Save, and saving them unchanged counts as choosing", async () => {
    const app = openTeamSettings();
    await screen.findByText(randomColoursWords);
    expect(pressed(swatch(MAIN, teamColourNames.red))).toBe(true);
    expect(screen.queryByRole("button", { name: discardSettingsWords })).toBeNull();
    await userEvent.click(teamSave());
    expect(app.myTeam.settingsChanges.rename).not.toHaveBeenCalled();
    expect(app.myTeam.settingsChanges.setColours).toHaveBeenCalledWith(MY_TEAM_ID, ["red", "white"]);
  });

  it("S12.33: once chosen, Save waits until something changes, and Discard shows only then", async () => {
    openTeamSettings({ teamSettings: { coloursChosen: true } });
    expect((await screen.findByRole<HTMLButtonElement>("button", { name: saveSettingsWords })).disabled).toBe(true);
    expect(screen.queryByText(randomColoursWords)).toBeNull();
    await userEvent.click(swatch(MAIN, teamColourNames.navy));
    expect(teamSave().disabled).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: discardSettingsWords }));
    expect(pressed(swatch(MAIN, teamColourNames.red))).toBe(true);
    expect(teamSave().disabled).toBe(true);
  });

  it("S12.32: Third waits, greyed, until a Second is picked, and a set Third clears when Second goes back to None", async () => {
    const app = openTeamSettings({ teamSettings: { colours: ["red"], coloursChosen: true } });
    await screen.findByText(secondFirstWords);
    expect(swatch(THIRD, teamColourNames.black).disabled).toBe(true);
    await userEvent.click(swatch(SECOND, teamColourNames.white));
    await userEvent.click(swatch(THIRD, teamColourNames.black));
    expect(pressed(swatch(THIRD, teamColourNames.black))).toBe(true);
    await userEvent.click(within(row(SECOND)).getByRole("button", { name: noColourWords }));
    expect(pressed(within(row(THIRD)).getByRole("button", { name: noColourWords }))).toBe(true);
    await userEvent.click(swatch(SECOND, teamColourNames.navy));
    await userEvent.click(teamSave());
    expect(app.myTeam.settingsChanges.setColours).toHaveBeenCalledWith(MY_TEAM_ID, ["red", "navy"]);
  });
});

describe("its name", () => {
  it("S13.2: a name another team has, in other capitals, is said on its edge on Save, and Save waits", async () => {
    const app = openTeamSettings({ teamSettings: { coloursChosen: true } });
    await typeName("team 2 ");
    await userEvent.click(teamSave());
    screen.getByText(nameTakenWords);
    expect(teamSave().disabled).toBe(true);
    expect(app.myTeam.settingsChanges.rename).not.toHaveBeenCalled();
  });

  it("S12.32: one Save renames the team and saves its colours", async () => {
    const app = openTeamSettings();
    await typeName("Saka Potatoes");
    await userEvent.click(teamSave());
    expect(app.myTeam.settingsChanges.rename).toHaveBeenCalledWith(MY_TEAM_ID, "Saka Potatoes");
    expect(app.myTeam.settingsChanges.setColours).toHaveBeenCalledWith(MY_TEAM_ID, ["red", "white"]);
  });

  it("S12.32: when the rename lands but the colours are refused, the refusal is said and his picks stay to save again", async () => {
    const app = openTeamSettings();
    const { rename, setColours } = app.myTeam.settingsChanges;
    rename.mockImplementation(async (_teamId, name) => {
      app.myTeam.serverHoldsSettings({ teamId: MY_TEAM_ID, name, colours: ["red", "white"], coloursChosen: false, others: [{ name: THEIR_TEAM_NAME, colours: [] }] });
      return null;
    });
    setColours.mockResolvedValue("Colours refused.");
    await typeName("Saka Potatoes");
    await userEvent.click(swatch(MAIN, teamColourNames.navy));
    await userEvent.click(teamSave());
    await screen.findByText("Colours refused.");
    expect(nameBox().value).toBe("Saka Potatoes");
    expect(pressed(swatch(MAIN, teamColourNames.navy))).toBe(true);
    await userEvent.click(teamSave());
    expect(rename).toHaveBeenCalledTimes(1);
    expect(setColours).toHaveBeenLastCalledWith(MY_TEAM_ID, ["navy", "white"]);
  });

  it("S12.78: saving a new name says Saved, to screen readers too, and typing again takes it away", async () => {
    openTeamSettings({ teamSettings: { coloursChosen: true } });
    await typeName("Saka Potatoes");
    expect(screen.queryByText(teamSettingsSavedWords)).toBeNull();
    await userEvent.click(teamSave());
    expect((await screen.findByText(teamSettingsSavedWords)).getAttribute("role")).toBe("status");
    await userEvent.type(nameBox(), "s");
    expect(screen.queryByText(teamSettingsSavedWords)).toBeNull();
  });

  it("S12.78: saving colours alone says Saved, and picking another takes it away", async () => {
    const app = openTeamSettings({ teamSettings: { coloursChosen: true } });
    await screen.findByRole("group", { name: MAIN });
    await userEvent.click(swatch(MAIN, teamColourNames.navy));
    await userEvent.click(teamSave());
    await screen.findByText(teamSettingsSavedWords);
    expect(app.myTeam.settingsChanges.rename).not.toHaveBeenCalled();
    await userEvent.click(swatch(MAIN, teamColourNames.black));
    expect(screen.queryByText(teamSettingsSavedWords)).toBeNull();
  });

  it("S12.78: a refused save says why and never Saved", async () => {
    openTeamSettings({ settingsAnswer: "Rename refused." });
    await typeName("Saka Potatoes");
    await userEvent.click(teamSave());
    await screen.findByText("Rename refused.");
    expect(screen.queryByText(teamSettingsSavedWords)).toBeNull();
  });

  it("S12.32: another team's rename doesn't throw away what he has typed and picked", async () => {
    const app = openTeamSettings();
    await typeName("Saka Potatoes");
    await userEvent.click(swatch(MAIN, teamColourNames.navy));
    act(() => app.myTeam.serverHoldsSettings({ teamId: MY_TEAM_ID, name: MY_TEAM_NAME, colours: ["red", "white"], coloursChosen: false, others: [{ name: "Kroos Control", colours: [] }] }));
    expect(nameBox().value).toBe("Saka Potatoes");
    expect(pressed(swatch(MAIN, teamColourNames.navy))).toBe(true);
  });

  it("S13.2: a rename the server refuses is said, and the colours aren't sent on their own", async () => {
    const app = openTeamSettings({ settingsAnswer: "Rename refused." });
    await typeName("Saka Potatoes");
    await userEvent.click(teamSave());
    await screen.findByText("Rename refused.");
    expect(app.myTeam.settingsChanges.setColours).not.toHaveBeenCalled();
    expect(nameBox().value).toBe("Saka Potatoes");
  });

  it("S13.2: a name is kept to 30 characters as typed", async () => {
    openTeamSettings();
    await typeName("x".repeat(35));
    expect(nameBox().value).toBe("x".repeat(30));
  });
});

const HOUR_MS = 60 * 60 * 1000;
const nextIn = (teams: readonly string[]) => {
  const table = leagueTableOf(teams);
  return { ...table, gameweeks: table.gameweeks.map((gameweek) => ({ ...gameweek, deadline: Date.now() + gameweek.gameweek * 24 * HOUR_MS + HOUR_MS / 2 })) };
};
const preview = async () => within(await screen.findByRole("region", { name: PREVIEW_TITLE }));
/** The words on the element drawn in a palette colour, or null with none in it. */
const wordsOn = (within: HTMLElement, colour: Parameters<typeof drawn>[0]) =>
  [...within.querySelectorAll<HTMLElement>("[style]")].filter((each) => each.style.backgroundColor === drawn(colour)).map((each) => each.textContent);

describe("its Preview", () => {
  const table = nextIn([MY_TEAM_NAME, THEIR_TEAM_NAME]);

  it("S12.32: shows the team's header, place and countdown, over its next matchup", async () => {
    openTeamSettings({ leagueTable: table });
    const shown = await preview();
    expect(shown.getAllByText(MY_TEAM_NAME)).toHaveLength(2);
    expect(shown.getByText(pointsShort(0)).parentElement!.textContent).toBe(`${placeWords(1)}, ${pointsShort(0)}`);
    expect(shown.getByText(countdownWords(table.gameweeks[0].deadline - Date.now()))).toBeTruthy();
    expect(wordsOn(screen.getByRole("region", { name: PREVIEW_TITLE }), "navy")).toEqual([THEIR_TEAM_NAME]);
  });

  it("S12.32: follows the colours and the name as they are picked, before Save, the opponent changing kit on a clash (S12.27)", async () => {
    const app = openTeamSettings({ leagueTable: table });
    await preview();
    await userEvent.click(swatch(MAIN, teamColourNames.royalBlue));
    await typeName("Saka Potatoes");
    const panel = screen.getByRole("region", { name: PREVIEW_TITLE });
    expect(within(panel).getAllByText("Saka Potatoes")).toHaveLength(2);
    expect(wordsOn(panel, "royalBlue")).toContain("Saka Potatoes");
    expect(wordsOn(panel, "white")).toContain(THEIR_TEAM_NAME);
    expect(app.myTeam.settingsChanges.setColours).not.toHaveBeenCalled();
  });

  it("S13.2: keeps the saved name while the typed one is taken or blank", async () => {
    openTeamSettings({ leagueTable: table });
    await typeName(THEIR_TEAM_NAME);
    await userEvent.click(teamSave());
    expect((await preview()).getAllByText(MY_TEAM_NAME)).toHaveLength(2);
    await userEvent.clear(nameBox());
    expect((await preview()).getAllByText(MY_TEAM_NAME)).toHaveLength(2);
  });

  it("S03.4: names no team when it plays the average", async () => {
    openTeamSettings({ leagueTable: averageNext() });
    expect((await preview()).getByText(leagueAverageWords)).toBeTruthy();
  });

  it("shows the header alone with no game to come, as in total points", async () => {
    openTeamSettings({ leagueTable: leagueTableOf([MY_TEAM_NAME, THEIR_TEAM_NAME], { format: "totalPoints" }) });
    const shown = await preview();
    expect(shown.getAllByText(MY_TEAM_NAME)).toHaveLength(1);
    expect(shown.queryByText(THEIR_TEAM_NAME)).toBeNull();
  });
});

/** Three teams, in whose first gameweek the manager's team plays the league's average. */
function averageNext() {
  const table = nextIn([MY_TEAM_NAME, THEIR_TEAM_NAME, "Kroos Control"]);
  const from = table.gameweeks.findIndex(({ fixtures }) => fixtures.some(({ team, opponent }) => team === MY_TEAM_NAME && opponent === null));
  return { ...table, gameweeks: table.gameweeks.slice(from) };
}

describe("the admin on a team he doesn't manage (spec/15, The admin)", () => {
  const THEIRS = idOf(THEIR_TEAM_NAME);
  const path = otherTeamSettingsPath(league.leagueId, THEIRS);
  const theirs: MyTeamData = {
    otherSquad: { teamName: THEIR_TEAM_NAME, colours: ["navy"], players: [], awards: [] },
    teamSettings: { teamId: THEIRS, name: THEIR_TEAM_NAME, colours: ["navy"], coloursChosen: true, others: [{ name: MY_TEAM_NAME, colours: ["red"] }] },
  };

  it("S12.32: opens its settings from its page, says he edits as the admin, and saves that team's", async () => {
    const app = openApp(otherTeamPath(league.leagueId, THEIRS), adminSeeing(withNoPart(league)), { myTeam: theirs });
    await userEvent.click(await screen.findByRole("link", { name: TEAM_SETTINGS_TITLE }));
    await screen.findByText(adminEditingWords);
    expect(decodeURIComponent(app.path())).toBe(path);
    expect(app.myTeam.useOtherTeamSettings).toHaveBeenCalledWith(league.leagueId, THEIRS);
    expect(screen.getByRole("heading", { level: 1, name: THEIR_TEAM_NAME })).toBeTruthy();
    await userEvent.click(swatch(SECOND, teamColourNames.white));
    await userEvent.click(teamSave());
    expect(app.myTeam.settingsChanges.setColours).toHaveBeenCalledWith(THEIRS, ["navy", "white"]);
  });

  it("S12.33: has nothing to save until something changes, though its manager hasn't picked his colours yet", async () => {
    const app = openApp(path, adminSeeing(withNoPart(league)), { myTeam: { teamSettings: { ...theirs.teamSettings, coloursChosen: false } } });
    await screen.findByText(adminEditingWords);
    expect(screen.queryByText(randomColoursWords)).toBeNull();
    expect(teamSave().disabled).toBe(true);
    await typeName("Saka Potatoes");
    await userEvent.click(teamSave());
    expect(app.myTeam.settingsChanges.rename).toHaveBeenCalledWith(THEIRS, "Saka Potatoes");
    expect(app.myTeam.settingsChanges.setColours).not.toHaveBeenCalled();
  });

  it("offers it to nobody else, his own team's manager included, and sends them away from its address", async () => {
    openTeamSettings();
    await screen.findByText(randomColoursWords);
    expect(screen.queryByText(adminEditingWords)).toBeNull();
    for (const session of [manager, managerIn(commissioned)]) {
      const app = openApp(path, session, { myTeam: theirs });
      await waitFor(() => expect(app.path()).toBe(LEAGUES_PATH));
    }
  });

  it("isn't offered on his own team's page, which My team's Settings tab edits", async () => {
    openApp(otherTeamPath(league.leagueId, MY_TEAM_ID), adminSeeing(league), { myTeam: { otherSquad: { teamName: league.teamName!, colours: [], players: [], awards: [] } } });
    await screen.findByRole("heading", { level: 1, name: league.teamName! });
    expect(screen.queryByRole("link", { name: TEAM_SETTINGS_TITLE })).toBeNull();
  });
});
