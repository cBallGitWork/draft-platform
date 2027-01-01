// Away mode's panel on My team's Settings tab (spec/09, The auto team; spec/12 S12.85; the approved
// auto-team picture): Off or On and until when, switching it on until the end of a gameweek from the
// next not begun, or until switched off, and switching it off; and its reading in My team's title
// bar while it is on, which opens the tab.

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MY_TEAM_SETTINGS_PATH } from "../../../src/frame/menu";
import { AwayModePanel } from "../../../src/myTeam/AwayModePanel";
import {
  autoTeamHead,
  autoTeamStateWords,
  autoTeamWhatWords,
  endGameweekLabel,
  gameweekShort,
  meterListLabel,
  switchOffWords,
  switchOnWords,
  untilSwitchedOffWords,
} from "../../../src/myTeam/header/words";
import { seasonGameweeks } from "../../../convex/gameweeks/usedGameweeks";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { fakeMyTeam, MY_TEAM_ID, type MyTeamData } from "../../support/src/myTeam.harness";
import { league, manager, openApp } from "../../support/src/shell.harness";
import { TACTICS_GAMEWEEK } from "../../support/src/tactics.harness";
import { SAVED, openTacticsTab, openedPitch } from "../../support/src/tacticsScreen.harness";
import type { MyTeamSeam } from "../../../src/myTeam/seam";

/** The Settings tab, with its panel. */
const openAwayMode = async (myTeam: MyTeamData = {}) => {
  const app = openApp(MY_TEAM_SETTINGS_PATH, manager, { myTeam });
  return { app, panel: within(await screen.findByRole("region", { name: autoTeamHead })) };
};

describe("My team's Auto team", () => {
  it("reads Off, and switches on until the end of the gameweek picked, from the next not begun", async () => {
    // The league skips the gameweek after next and ends at 30 (#1561).
    const endGameweeks = [TACTICS_GAMEWEEK, ...seasonGameweeks(PL_GAMEWEEKS).filter((gameweek) => gameweek > TACTICS_GAMEWEEK + 1 && gameweek <= 30)];
    const { app, panel } = await openAwayMode({ autoTeam: { on: false, endsAfter: null, endGameweeks } });
    expect(panel.getByRole("status").textContent).toBe(autoTeamStateWords({ on: false, endsAfter: null }));
    expect(panel.getByText(autoTeamWhatWords)).toBeTruthy();

    const gameweeks = panel.getByRole("combobox", { name: endGameweekLabel });
    const options = within(gameweeks).getAllByRole("option").map((option) => option.textContent);
    expect(options).toEqual(endGameweeks.map(gameweekShort));
    expect(options).not.toContain(gameweekShort(TACTICS_GAMEWEEK + 1));
    expect(options.at(-1)).toBe(gameweekShort(30));
    await userEvent.selectOptions(gameweeks, String(TACTICS_GAMEWEEK + 4));
    await userEvent.click(panel.getByRole("button", { name: switchOnWords }));

    expect(app.myTeam.autoTeamChanges.set).toHaveBeenCalledWith(league.leagueId, MY_TEAM_ID, true, TACTICS_GAMEWEEK + 4);
  });

  /** The panel open as a deadline passes: its gameweeks go from 10 to 12 to `left`. */
  const openAsDeadlinePasses = async (left: number[]) => {
    const autoTeam = { on: false, endsAfter: null, endGameweeks: [10, 11, 12] };
    const seam = fakeMyTeam({ autoTeam });
    const drawn = () => <AwayModePanel league={league} seam={{ ...seam } as unknown as MyTeamSeam} />;
    const { rerender } = render(drawn());
    seam.useMyAutoTeam.mockImplementation(() => ({ ...autoTeam, teamId: MY_TEAM_ID, endGameweeks: left }));
    rerender(drawn());
    return seam;
  };

  it("sends the gameweek it shows when a deadline passes with it open", async () => {
    const seam = await openAsDeadlinePasses([11, 12]);
    expect(screen.getByRole<HTMLSelectElement>("combobox", { name: endGameweekLabel }).value).toBe("11");
    await userEvent.click(screen.getByRole("button", { name: switchOnWords }));
    expect(seam.autoTeamChanges.set).toHaveBeenCalledWith(league.leagueId, MY_TEAM_ID, true, 11);
  });

  it("shows until switched off chosen, as it sends, when the last deadline passes with it open", async () => {
    const seam = await openAsDeadlinePasses([]);
    expect(screen.getByRole<HTMLInputElement>("radio", { name: untilSwitchedOffWords }).checked).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: switchOnWords }));
    expect(seam.autoTeamChanges.set).toHaveBeenCalledWith(league.leagueId, MY_TEAM_ID, true, undefined);
  });

  it("switches on until switched off, naming no gameweek", async () => {
    const { app, panel } = await openAwayMode();
    await userEvent.click(panel.getByRole("radio", { name: untilSwitchedOffWords }));
    await userEvent.click(panel.getByRole("button", { name: switchOnWords }));
    expect(app.myTeam.autoTeamChanges.set).toHaveBeenCalledWith(league.leagueId, MY_TEAM_ID, true, undefined);
  });

  it("reads On and until when, and switches off", async () => {
    const autoTeam = { on: true, endsAfter: TACTICS_GAMEWEEK + 2 };
    const { app, panel } = await openAwayMode({ autoTeam });
    expect(autoTeamStateWords(autoTeam)).toBe(`On, to ${gameweekShort(TACTICS_GAMEWEEK + 2)}`);
    expect(panel.getByRole("status").textContent).toBe(autoTeamStateWords(autoTeam));
    expect(panel.queryByRole("radio")).toBeNull();
    await userEvent.click(panel.getByRole("button", { name: switchOffWords }));
    expect(app.myTeam.autoTeamChanges.set).toHaveBeenCalledWith(league.leagueId, MY_TEAM_ID, false, undefined);
  });

  it("says the server's words when it refuses", async () => {
    const refusal = "No gameweeks are left to choose."; // one-home-ok: pins the exact words a manager reads
    const { app, panel } = await openAwayMode({ autoTeamAnswer: refusal });
    await userEvent.click(panel.getByRole("button", { name: switchOnWords }));
    expect(await panel.findByRole("alert")).toHaveProperty("textContent", refusal);
    expect(app.myTeam.autoTeamChanges.set).toHaveBeenCalledTimes(1);
  });
  it("S12.85 on shows in the title bar of every My team tab, and opens the Settings tab", async () => {
    const autoTeam = { on: true, endsAfter: TACTICS_GAMEWEEK + 2 };
    const app = openTacticsTab({ tactics: SAVED, autoTeam });
    const bar = within(await screen.findByRole("group", { name: meterListLabel }));
    await userEvent.click(bar.getByRole("link", { name: new RegExp(`^${autoTeamStateWords(autoTeam)}`) }));
    expect(app.path()).toBe(MY_TEAM_SETTINGS_PATH);
    expect(screen.getByRole("region", { name: autoTeamHead })).toBeTruthy();
  });

  it("S12.85 off takes no room in the title bar", async () => {
    await openedPitch();
    expect(screen.queryByText(autoTeamHead)).toBeNull();
  });
});
