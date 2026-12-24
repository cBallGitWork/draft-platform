// The rules editor as the admin dashboard's Scoring tab (spec/14, The rules editor, S14.35;
// docs/design/approved/admin-scoring): the admin alone reaches it, beside the dashboard's other
// tabs, with Live and Draft patch; a league's Player scoring only reads the set, the admin's too.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ADMIN_PATH, ADMIN_SCORING_PATH } from "../../../src/admin/paths";
import { ADMIN_TITLE, adminTabsLabel, feedsTabWords, dubiousGoalsTabWords, matchesTabWords, scoringTabWords } from "../../../src/admin/words";
import { saveWords } from "../../../src/rules/words";
import { draftTabWords, liveTabWords, readOnlyWords } from "../../../src/scoring/words";
import { categories, openScoring, SCORING_PAGE } from "../../support/src/scoringScreen.harness";
import { admin, commissioner, expectSentToLeagues, league, openApp, withNoPart, adminSeeing } from "../../support/src/shell.harness";

describe("S14.35 the rules editor is the admin dashboard's Scoring tab", () => {
  it("the admin opens it from the dashboard's tabs, between Matches and Feeds", async () => {
    const app = openApp(ADMIN_PATH, admin);
    const tabs = within(await screen.findByRole("navigation", { name: adminTabsLabel })).getAllByRole("link").map((link) => link.textContent);
    expect(tabs.slice(2, 6)).toEqual([matchesTabWords, dubiousGoalsTabWords, scoringTabWords, feedsTabWords]);

    await userEvent.click(screen.getByRole("link", { name: scoringTabWords }));
    expect(app.path()).toBe(ADMIN_SCORING_PATH);
    expect(screen.getByRole("heading", { level: 1, name: ADMIN_TITLE })).toBeTruthy();
    expect(screen.getByRole("link", { name: scoringTabWords }).getAttribute("aria-current")).toBe("page");
  });

  it("it has the Live and Draft patch tabs and saves", async () => {
    openScoring();
    await categories();
    for (const name of [liveTabWords, draftTabWords, saveWords]) expect(screen.getByRole("button", { name })).toBeTruthy();
  });

  it("anyone else is sent back to Your leagues", async () => {
    await expectSentToLeagues(ADMIN_SCORING_PATH, commissioner);
  });

  it("a league's Player scoring only reads the set, for the admin too", async () => {
    openApp(SCORING_PAGE, adminSeeing(withNoPart(league)));
    await categories();
    expect(screen.getByText(readOnlyWords)).toBeTruthy();
    for (const name of [liveTabWords, draftTabWords, saveWords]) expect(screen.queryByRole("button", { name })).toBeNull();
  });
});
