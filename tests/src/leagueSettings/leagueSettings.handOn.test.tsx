// Hand the league on, on League settings' League tab (#1975; docs/design/approved/settings/
// 1440-league.png, -confirm, -unsaved, -no-commissioner): the commissioner or the admin names a new
// commissioner (S01.5), the co-commissioner staying on unless it goes to him (S13.17), and whoever runs
// a league with no commissioner hands that on until its draft (S01.11 to S01.13).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { refusals } from "../../../convex/shared/leagueAccess";
import { COMMISSIONER_SETTINGS_PATH } from "../../../src/frame/menu";
import {
  confirmHandOn,
  handItOnWords,
  handOnEmailLabel,
  handOnTitle,
  handOnToLabel,
  keepTeamWords,
  pickManagerWords,
  saveFirstWords,
} from "../../../src/leagueSettings/handOn/words";
import { byEmailWords, managerChoiceWords, maxTeamsLabel, settingsTabWords } from "../../../src/leagueSettings/words";
import { cancelWords } from "../../../src/shared/controls/words";
import { MANAGERS, RUNNERS, TEAMS_IN_ORDER, type LeagueSettingsData } from "../../support/src/leagueSettings.harness";
import { box, fill } from "../../support/src/leagueSettingsScreen.harness";
import { adminSeeing, coCommissioned, commissioned, commissioner, league, managerIn, openApp, withNoPart } from "../../support/src/shell.harness";

type Session = Parameters<typeof openApp>[1];

/** A third manager, who joined after the commissioner and the co-commissioner. */
const JAMIE = { email: "jamie@example.com", name: "Jamie Carr", teamId: TEAMS_IN_ORDER[2].teamId, teamName: "Carr Park Rangers" };
const THREE_MANAGERS = { ...RUNNERS, managers: [...MANAGERS, JAMIE] };
/** `league` with no commissioner, run until its draft by the manager signed in. */
const settingUp = { ...league, settingUp: true as const };
const NO_COMMISSIONER = { ...RUNNERS, commissioner: null, coCommissioner: null, setUpBy: MANAGERS[0] };

/** The admin in `summary`'s league, with no part in it. */
const adminIn = (summary: typeof league): Session => ({ ...adminSeeing(withNoPart(summary)), inLeague: true, currentLeagueId: summary.leagueId });

const handOn = () => within(screen.getByRole("region", { name: handOnTitle }));
const to = () => handOn().getByRole("combobox", { name: handOnToLabel }) as HTMLSelectElement;
const handItOn = () => handOn().getByRole("button", { name: handItOnWords });

/** Commissioner › Settings opened on the League tab by `session`, the commissioner with a team unless a test says. */
async function openedOnLeague(data: LeagueSettingsData = { runners: THREE_MANAGERS }, session: Session = managerIn(commissioned)) {
  const app = openApp(COMMISSIONER_SETTINGS_PATH, session, { leagueSettings: data });
  await userEvent.click(await screen.findByRole("button", { name: settingsTabWords.league }));
  return app;
}

describe("handing the league on (#1975)", () => {
  it("S01.5: To lists the co-commissioner first, then the managers in the order they joined, then anyone by email, nobody picked to start", async () => {
    await openedOnLeague();
    expect([...to().options].map((option) => option.textContent)).toEqual([
      pickManagerWords,
      managerChoiceWords(MANAGERS[1].name, MANAGERS[1].teamName),
      managerChoiceWords(JAMIE.name, JAMIE.teamName),
      byEmailWords,
    ]);
    expect(to().selectedOptions[0].textContent).toBe(pickManagerWords);
    expect(handItOn().matches(":disabled")).toBe(true);
  });

  it("S01.5: the button asks first, and its yes hands the league to whoever is picked", async () => {
    const app = await openedOnLeague();
    await userEvent.selectOptions(to(), managerChoiceWords(JAMIE.name, JAMIE.teamName));
    await userEvent.click(handItOn());

    expect(handOn().getByText(confirmHandOn(league.name, JAMIE.name, true))).toBeTruthy();
    expect(handOn().getByText(keepTeamWords)).toBeTruthy();
    expect(app.leagueSettings.nameCommissioner).not.toHaveBeenCalled();

    await userEvent.click(handItOn());
    expect(app.leagueSettings.nameCommissioner).toHaveBeenCalledExactlyOnceWith(league.leagueId, JAMIE.email);
    expect(app.leagueSettings.handOnSetUp).not.toHaveBeenCalled();
  });

  it("S01.5: Cancel hands nothing on", async () => {
    const app = await openedOnLeague();
    await userEvent.selectOptions(to(), managerChoiceWords(JAMIE.name, JAMIE.teamName));
    await userEvent.click(handItOn());
    await userEvent.click(handOn().getByRole("button", { name: cancelWords }));

    expect(handOn().queryByText(confirmHandOn(league.name, JAMIE.name, true))).toBeNull();
    expect(app.leagueSettings.nameCommissioner).not.toHaveBeenCalled();
  });

  it("S13.17: it can go to the co-commissioner", async () => {
    const app = await openedOnLeague();
    await userEvent.selectOptions(to(), managerChoiceWords(MANAGERS[1].name, MANAGERS[1].teamName));
    await userEvent.click(handItOn());
    await userEvent.click(handItOn());
    expect(app.leagueSettings.nameCommissioner).toHaveBeenCalledExactlyOnceWith(league.leagueId, MANAGERS[1].email);
  });

  it("S01.5: someone else by email opens the email box, and the button waits for an address", async () => {
    const app = await openedOnLeague();
    await userEvent.selectOptions(to(), byEmailWords);
    expect(handItOn().matches(":disabled")).toBe(true);
    await userEvent.type(handOn().getByRole("textbox", { name: handOnEmailLabel }), " lou.b@example.com ");
    await userEvent.click(handItOn());

    expect(handOn().getByText(confirmHandOn(league.name, "lou.b@example.com", true))).toBeTruthy();
    await userEvent.click(handItOn());
    expect(app.leagueSettings.nameCommissioner).toHaveBeenCalledExactlyOnceWith(league.leagueId, "lou.b@example.com");
  });

  it("S01.5: the button is greyed while a change on the tab isn't saved", async () => {
    await openedOnLeague();
    await userEvent.selectOptions(to(), managerChoiceWords(JAMIE.name, JAMIE.teamName));
    await fill(maxTeamsLabel, "6");

    expect(handItOn().matches(":disabled")).toBe(true);
    expect(handOn().getByText(saveFirstWords)).toBeTruthy();
    expect(box(maxTeamsLabel).value).toBe("6");
  });

  it("S01.5: a change made while the question is up greys its yes and says to save or discard first (#4213)", async () => {
    const app = await openedOnLeague();
    await userEvent.selectOptions(to(), managerChoiceWords(JAMIE.name, JAMIE.teamName));
    await userEvent.click(handItOn());
    await fill(maxTeamsLabel, "6");

    expect(handItOn().matches(":disabled")).toBe(true);
    expect(handOn().getByText(saveFirstWords)).toBeTruthy();
    await userEvent.click(handItOn());
    expect(app.leagueSettings.nameCommissioner).not.toHaveBeenCalled();
  });

  it("S01.5: a refusal shows in the panel", async () => {
    const app = await openedOnLeague();
    app.leagueSettings.nameCommissioner.mockResolvedValueOnce(refusals.alreadyCommissioner(JAMIE.email));
    await userEvent.selectOptions(to(), managerChoiceWords(JAMIE.name, JAMIE.teamName));
    await userEvent.click(handItOn());
    await userEvent.click(handItOn());

    expect((await handOn().findByRole("alert")).textContent).toBe(refusals.alreadyCommissioner(JAMIE.email));
  });

  it("S01.5: a commissioner with no team isn't told he keeps one", async () => {
    await openedOnLeague(undefined, commissioner);
    await userEvent.selectOptions(to(), managerChoiceWords(JAMIE.name, JAMIE.teamName));
    await userEvent.click(handItOn());
    expect(handOn().getByText(confirmHandOn(league.name, JAMIE.name, true))).toBeTruthy();
    expect(handOn().queryByText(keepTeamWords)).toBeNull();
  });

  it("S01.5: the admin, handing on a league he doesn't run, is told neither that he stops running it nor keeps a team", async () => {
    const app = await openedOnLeague(undefined, adminIn(league));
    await userEvent.selectOptions(to(), managerChoiceWords(JAMIE.name, JAMIE.teamName));
    await userEvent.click(handItOn());

    expect(handOn().getByText(confirmHandOn(league.name, JAMIE.name, false))).toBeTruthy();
    expect(handOn().queryByText(keepTeamWords)).toBeNull();
    await userEvent.click(handItOn());
    expect(app.leagueSettings.nameCommissioner).toHaveBeenCalledExactlyOnceWith(league.leagueId, JAMIE.email);
  });

  it("S01.5: the co-commissioner can't hand the league on", async () => {
    await openedOnLeague(undefined, managerIn(coCommissioned));
    expect(screen.queryByRole("region", { name: handOnTitle })).toBeNull();
  });

  it("S01.11: whoever runs a league with no commissioner hands it on before the draft, to anyone but himself", async () => {
    const app = await openedOnLeague({ runners: { ...NO_COMMISSIONER, managers: [...MANAGERS, JAMIE] } }, managerIn(settingUp));
    expect([...to().options].map((option) => option.textContent)).toEqual([
      pickManagerWords,
      managerChoiceWords(MANAGERS[1].name, MANAGERS[1].teamName),
      managerChoiceWords(JAMIE.name, JAMIE.teamName),
      byEmailWords,
    ]);
    await userEvent.selectOptions(to(), byEmailWords);
    await userEvent.type(handOn().getByRole("textbox", { name: handOnEmailLabel }), "lou.b@example.com");
    await userEvent.click(handItOn());
    expect(handOn().getByText(confirmHandOn(league.name, "lou.b@example.com", true))).toBeTruthy();
    expect(handOn().getByText(keepTeamWords)).toBeTruthy();

    await userEvent.click(handItOn());
    expect(app.leagueSettings.handOnSetUp).toHaveBeenCalledExactlyOnceWith(league.leagueId, "lou.b@example.com");
    expect(app.leagueSettings.nameCommissioner).not.toHaveBeenCalled();
  });

  it("S01.13: in a league with no commissioner the admin names a real one, and may name whoever runs it now", async () => {
    const app = await openedOnLeague({ runners: NO_COMMISSIONER }, adminIn({ ...settingUp, settingUp: undefined }));
    expect([...to().options].map((option) => option.textContent)).toContain(managerChoiceWords(MANAGERS[0].name, MANAGERS[0].teamName));
    await userEvent.selectOptions(to(), managerChoiceWords(MANAGERS[0].name, MANAGERS[0].teamName));
    await userEvent.click(handItOn());
    expect(handOn().getByText(confirmHandOn(league.name, MANAGERS[0].name, false))).toBeTruthy();

    await userEvent.click(handItOn());
    expect(app.leagueSettings.nameCommissioner).toHaveBeenCalledExactlyOnceWith(league.leagueId, MANAGERS[0].email);
    expect(app.leagueSettings.handOnSetUp).not.toHaveBeenCalled();
  });
});
