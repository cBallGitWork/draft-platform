// My team's Settings tab (spec/12 S12.32, S12.33; spec/13, Teams; docs/design/approved/team/,
// README "Settings"): the team's name and its three colours, saved together by one Save.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MY_TEAM_PATH, MY_TEAM_SETTINGS_PATH } from "../../../src/frame/menu";
import { sectionTabsLabel, teamSettingsTab } from "../../../src/frame/words";
import {
  colourSlotLabels,
  discardSettingsWords,
  nameTakenWords,
  noColourWords,
  randomColoursWords,
  saveSettingsWords,
  secondFirstWords,
  teamColourNames,
  teamNameLabel,
} from "../../../src/myTeam/words";
import { MY_TEAM_ID, type MyTeamData } from "../../support/src/myTeam.harness";
import { manager, openApp } from "../../support/src/shell.harness";
import { THEIR_TEAM_NAME } from "../../support/src/teams.harness";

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
    await userEvent.click(within(await screen.findByRole("navigation", { name: sectionTabsLabel })).getByRole("link", { name: teamSettingsTab }));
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

  it("S12.32: when the rename lands but the colours are refused, the refusal is still said", async () => {
    const app = openTeamSettings();
    const { rename, setColours } = app.myTeam.settingsChanges;
    rename.mockImplementation(async (_teamId, name) => {
      app.myTeam.serverHoldsSettings({ teamId: MY_TEAM_ID, name, colours: ["red", "white"], coloursChosen: false, otherNames: [THEIR_TEAM_NAME] });
      return null;
    });
    setColours.mockResolvedValue("Colours refused.");
    await typeName("Saka Potatoes");
    await userEvent.click(teamSave());
    await screen.findByText("Colours refused.");
    expect(nameBox().value).toBe("Saka Potatoes");
  });

  it("S13.2: a name is kept to 30 characters as typed", async () => {
    openTeamSettings();
    await typeName("x".repeat(35));
    expect(nameBox().value).toBe("x".repeat(30));
  });
});
