// The league's Rules page's Scoring tab (spec/12 S12.77): the Table page's Scoring panels, last in
// Rules' tabs, for everyone in the league, and never in the Commissioner section's Settings.

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { leagueSettingsOf } from "../../../convex/rules/leagueSettingsPart";
import { fixturesTitle, RULES_TITLE, settingsTabsLabel, settingsTabWords } from "../../../src/leagueSettings/words";
import { classicScoringColumns, SCORING_TAB_TITLE, scoringColumns } from "../../../src/scoring/words";
import { expectColumnHeads } from "../../support/src/columnHeads";
import { REVISION } from "../../support/src/leagueSettings.harness";
import { openedSettings, openTab, RULES_PAGE } from "../../support/src/leagueSettingsScreen.harness";
import { CHANGES_FROM } from "../../support/src/scoring.harness";
import { commissioner, league, managerIn, openApp } from "../../support/src/shell.harness";

const tabNames = () => within(screen.getByRole("group", { name: settingsTabsLabel })).getAllByRole("button").map((tab) => tab.textContent);
const scoringTable = () => within(screen.getByRole("region", { name: SCORING_TAB_TITLE })).getByRole("table");

describe("S12.77 Rules' Scoring tab", () => {
  it.each([
    ["a manager", managerIn(league)],
    ["the commissioner", commissioner],
  ])("S12.77: %s finds it last in Rules' tabs, showing the league's scoring, read only once it is open", async (_, session) => {
    const app = openApp(RULES_PAGE, session);
    await screen.findByRole("heading", { level: 1, name: RULES_TITLE });
    expect(tabNames().at(-1)).toBe(settingsTabWords.scoring);
    expect(app.scoring.useScoring).not.toHaveBeenCalled();

    await openTab("scoring");
    expectColumnHeads(scoringTable(), Object.values(scoringColumns));
    expect(screen.queryByRole("region", { name: fixturesTitle })).toBeNull();
  });

  it("S12.77: a classic league's shows classic's own set by position", async () => {
    const classic = { view: { part: leagueSettingsOf({ ...FIRST_RULES, classic: true }), revision: REVISION, changesFrom: CHANGES_FROM } };
    openApp(RULES_PAGE, managerIn(league), { leagueSettings: classic });
    await screen.findByRole("button", { name: settingsTabWords.scoring });
    await openTab("scoring");
    expectColumnHeads(scoringTable(), Object.values(classicScoringColumns));
  });

  it("S12.77: a link to Rules naming the tab opens on it", async () => {
    openApp(`${RULES_PAGE}#scoring`, managerIn(league));
    expect(await screen.findByRole("region", { name: SCORING_TAB_TITLE })).toBeTruthy();
  });

  it("S12.77: the Commissioner section's Settings doesn't have it", async () => {
    await openedSettings();
    expect(tabNames()).not.toContain(settingsTabWords.scoring);
    expect(screen.queryByRole("region", { name: SCORING_TAB_TITLE })).toBeNull();
  });
});
