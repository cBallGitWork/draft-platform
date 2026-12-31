// League settings opened and worked as whoever runs the league would, by role and name, for its
// screen tests (leagueSettings.harness.ts is its fake seam).

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { leagueSettingsOf, type LeagueSettings } from "../../../convex/rules/leagueSettingsPart";
import { COMMISSIONER_SETTINGS_PATH } from "../../../src/frame/menu";
import { commissionerMenuWords } from "../../../src/frame/words";
import { rulesPath } from "../../../src/leagueSettings/paths";
import { draftStartLabel, settingsTabWords, type RulesTab, type SettingsTab } from "../../../src/leagueSettings/words";
import { saveWords } from "../../../src/rules/words";
import type { LeagueSettingsData } from "./leagueSettings.harness";
import { commissioner, league, openApp } from "./shell.harness";

/** Where the commissioner edits the settings: Commissioner > Settings, in the league the app is in. */
export const SETTINGS_PAGE = COMMISSIONER_SETTINGS_PATH;
/** Where everyone in the league reads them, read-only (S03.12). */
export const RULES_PAGE = rulesPath(league.leagueId);
/** The settings the fake server holds unless a test says otherwise: the first rules'. */
export const FIRST_SETTINGS = leagueSettingsOf(FIRST_RULES);

/** The screen opened by the commissioner on the fake server's `data`. */
export const openSettings = (data: LeagueSettingsData = {}) => openApp(SETTINGS_PAGE, commissioner, { leagueSettings: data });
type App = ReturnType<typeof openSettings>;
/** The screen opened as openSettings opens it, once its heading shows. */
export async function openedSettings(data?: LeagueSettingsData) {
  const app = openSettings(data);
  await screen.findByRole("heading", { level: 1, name: commissionerMenuWords.commissioner });
  return app;
}

/** The screen opened as openedSettings opens it, then the title plate's `tab` chosen. */
export async function openedOn(tab: SettingsTab, data?: LeagueSettingsData) {
  const app = await openedSettings(data);
  await openTab(tab);
  return app;
}
/** Chooses `tab` on the title plate. */
export const openTab = (tab: RulesTab) => userEvent.click(screen.getByRole("button", { name: settingsTabWords[tab] }));

/** A box by its label. */
export const box = (name: string) => screen.getByRole("textbox", { name }) as HTMLInputElement;
/** A radio key by its label. */
export const radio = (name: string) => screen.getByRole("radio", { name }) as HTMLInputElement;
/** Empties a box and types `text` into it. */
export async function fill(name: string, text: string) {
  await userEvent.clear(box(name));
  if (text !== "") await userEvent.type(box(name), text);
}
/** The draft's start date box, and a date typed in it as the box holds it: "2037-08-15T19:00". */
export const dateBox = () => screen.getByLabelText(draftStartLabel) as HTMLInputElement;
export const typeDate = (value: string) => fireEvent.change(dateBox(), { target: { value } });
export const saveButton = () => screen.getByRole("button", { name: saveWords }) as HTMLButtonElement;
export const save = () => userEvent.click(saveButton());
/** The settings the first save sent the fake server. */
export const savedSettings = (app: App): LeagueSettings => app.leagueSettings.save.mock.calls[0][1];
