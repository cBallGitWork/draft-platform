// League settings' League tab (#1975; docs/design/approved/settings/1440-league.png): most teams and
// the co-commissioner, saved at once through their own changes (spec/13, Who runs it), "Run by" in a
// league with no commissioner (S01.1), and Delete league on this tab alone (S12.18).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { refusals } from "../../../convex/shared/leagueAccess";
import { COMMISSIONER_SETTINGS_PATH } from "../../../src/frame/menu";
import { deleteLeagueWords } from "../../../src/leagues/words";
import {
  byEmailWords,
  coCommissionerEmailLabel,
  coCommissionerLabel,
  commissionerLabel,
  leagueSavedWords,
  leagueTitle,
  managerChoiceWords,
  maxTeamsLabel,
  nobodyWords,
  RULES_TABS,
  runByLabel,
  runByWords,
  SETTINGS_TABS,
  settingsTabWords,
  teamsNowWords,
} from "../../../src/leagueSettings/words";
import { discardWords, notSavedWords } from "../../../src/rules/words";
import { MANAGERS, RUNNERS, type LeagueSettingsData } from "../../support/src/leagueSettings.harness";
import { box, fill, openTab, RULES_PAGE, save } from "../../support/src/leagueSettingsScreen.harness";
import { coCommissioned, commissioned, league, managerIn, openApp } from "../../support/src/shell.harness";

type Session = Parameters<typeof openApp>[1];

const tabNames = () => within(screen.getByRole("group", { name: /tabs/ })).getAllByRole("button").map((tab) => tab.textContent);
const picker = () => screen.getByRole("combobox", { name: coCommissionerLabel }) as HTMLSelectElement;
const BELOW_TEAMS = refusals.belowTeams(league.teams);

/** Commissioner › Settings opened on the League tab by `session`, the commissioner unless a test says. */
async function openedOnLeague(data: LeagueSettingsData = {}, session: Session = managerIn(commissioned)) {
  const app = openApp(COMMISSIONER_SETTINGS_PATH, session, { leagueSettings: data });
  await userEvent.click(await screen.findByRole("button", { name: settingsTabWords.league }));
  return app;
}

describe("the League tab (#1975)", () => {
  it("S03.12: is last in the Commissioner section's tabs", async () => {
    openApp(COMMISSIONER_SETTINGS_PATH, managerIn(commissioned));
    await screen.findByRole("button", { name: settingsTabWords.league });
    expect(tabNames()).toEqual(SETTINGS_TABS.map((tab) => settingsTabWords[tab]));
  });

  it("S03.12: isn't on the managers' read-only page", async () => {
    openApp(RULES_PAGE, managerIn(league));
    await screen.findAllByRole("button", { name: settingsTabWords.fixtures });
    expect(screen.queryByRole("button", { name: settingsTabWords.league })).toBeNull();
    expect(RULES_TABS).not.toContain("league");
  });

  it("S01.10: most teams shows the league's, with its teams now, and saves at once", async () => {
    const app = await openedOnLeague();
    expect(box(maxTeamsLabel).value).toBe(String(league.maxTeams));
    expect(screen.getByText(teamsNowWords(league.teams))).toBeTruthy();

    await fill(maxTeamsLabel, "6");
    expect(screen.getByText(notSavedWords)).toBeTruthy();
    await save();

    expect(app.leagueSettings.setMaxTeams).toHaveBeenCalledExactlyOnceWith(league.leagueId, 6);
    expect(app.leagueSettings.nameCoCommissioner).not.toHaveBeenCalled();
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
    expect(await screen.findByText(leagueSavedWords)).toBeTruthy();
  });

  it("S01.10: a refusal of most teams shows by its box, and Discard puts the league's back", async () => {
    const app = await openedOnLeague();
    app.leagueSettings.setMaxTeams.mockResolvedValueOnce(BELOW_TEAMS);
    await fill(maxTeamsLabel, "2");
    await save();

    const refusal = await screen.findByRole("alert");
    expect(refusal.textContent).toBe(BELOW_TEAMS);
    expect(refusal.closest("div")!.contains(box(maxTeamsLabel))).toBe(true);
    expect(screen.queryByText(leagueSavedWords)).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: discardWords }));
    expect(box(maxTeamsLabel).value).toBe(String(league.maxTeams));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("S01.10: the co-commissioner picker offers nobody, each manager but the commissioner with his team, then anyone by email", async () => {
    await openedOnLeague();
    expect([...picker().options].map((option) => option.textContent)).toEqual([nobodyWords, managerChoiceWords(MANAGERS[1].name, MANAGERS[1].teamName), byEmailWords]);
    expect(picker().selectedOptions[0].textContent).toBe(managerChoiceWords(MANAGERS[1].name, MANAGERS[1].teamName));
  });

  it("S01.10: removing the co-commissioner saves nobody at once", async () => {
    const app = await openedOnLeague();
    await userEvent.selectOptions(picker(), nobodyWords);
    await save();

    expect(app.leagueSettings.nameCoCommissioner).toHaveBeenCalledExactlyOnceWith(league.leagueId, null);
    expect(app.leagueSettings.setMaxTeams).not.toHaveBeenCalled();
  });

  it("S01.10: someone else by email opens the email box and names whoever is typed", async () => {
    const app = await openedOnLeague();
    expect(screen.queryByRole("textbox", { name: coCommissionerEmailLabel })).toBeNull();
    await userEvent.selectOptions(picker(), byEmailWords);
    await userEvent.type(box(coCommissionerEmailLabel), " sam.okafor@example.com ");
    await save();

    expect(app.leagueSettings.nameCoCommissioner).toHaveBeenCalledExactlyOnceWith(league.leagueId, "sam.okafor@example.com");
  });

  it("S01.10: a co-commissioner with no team opens on his email, and a refusal shows by its own box", async () => {
    const outsider = { email: "sam@example.com", name: "Sam Okafor" };
    const app = await openedOnLeague({ runners: { ...RUNNERS, coCommissioner: outsider } });
    expect(picker().value).not.toBe("");
    expect(box(coCommissionerEmailLabel).value).toBe(outsider.email);

    app.leagueSettings.nameCoCommissioner.mockResolvedValueOnce("That isn't an email address.");
    await fill(coCommissionerEmailLabel, "sam");
    await save();
    const refusal = await screen.findByRole("alert");
    expect(refusal.textContent).toBe("That isn't an email address.");
    expect(refusal.closest("div")!.contains(picker())).toBe(true);
  });

  it("S01.10: unsaved most teams and co-commissioner stay as the tabs switch, and Save sends them (#4168)", async () => {
    const app = await openedOnLeague();
    await fill(maxTeamsLabel, "12");
    await userEvent.selectOptions(picker(), nobodyWords);
    await openTab("squad");
    await openTab("league");

    expect(box(maxTeamsLabel).value).toBe("12");
    expect(picker().selectedOptions[0].textContent).toBe(nobodyWords);
    expect(screen.getByText(notSavedWords)).toBeTruthy();
    await save();
    expect(app.leagueSettings.setMaxTeams).toHaveBeenCalledExactlyOnceWith(league.leagueId, 12);
    expect(app.leagueSettings.nameCoCommissioner).toHaveBeenCalledExactlyOnceWith(league.leagueId, null);
  });

  it("S01.10: the co-commissioner sees who runs it, and can't change who", async () => {
    await openedOnLeague({}, managerIn(coCommissioned));
    expect(screen.queryByRole("combobox", { name: coCommissionerLabel })).toBeNull();
    expect(screen.getByText(MANAGERS[1].name)).toBeTruthy();
    expect(box(maxTeamsLabel).matches(":disabled")).toBe(false);
  });

  it("S01.1: a league with no commissioner says who runs it until the draft, in place of both rows", async () => {
    await openedOnLeague({ runners: { ...RUNNERS, commissioner: null, coCommissioner: null, setUpBy: MANAGERS[0] } });
    const panel = within(screen.getByRole("region", { name: leagueTitle }));
    expect(panel.getByText(runByLabel)).toBeTruthy();
    expect(panel.getByText(runByWords(MANAGERS[0].name))).toBeTruthy();
    expect(panel.queryByText(commissionerLabel)).toBeNull();
    expect(panel.queryByText(coCommissionerLabel)).toBeNull();
  });

  it("S12.18: Delete league is on the League tab alone", async () => {
    await openedOnLeague();
    expect(screen.getByRole("button", { name: deleteLeagueWords })).toBeTruthy();
    for (const tab of SETTINGS_TABS.filter((each) => each !== "league")) {
      await openTab(tab);
      expect(screen.queryByRole("button", { name: deleteLeagueWords })).toBeNull();
    }
  });
});
