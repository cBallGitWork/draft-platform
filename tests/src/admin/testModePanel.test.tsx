// Test mode's panel on the admin's dashboard (spec/20 S20.25, S20.26; #3081): shown only while the
// server says test mode is on: it sets a gameweek's deadline, and resets a league to before its
// draft (#3074).

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ADMIN_PATH } from "../../../src/admin/paths";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  commissionerAsksTitle,
  deadlineSetWords,
  leagueResetWords,
  moreTestLeaguesWords,
  moveGameweekLabel,
  noTestLeaguesWords,
  resetLeagueLabel,
  resetLeagueTitle,
  resetLeagueWords,
  setDeadlineWords,
  testDeadlineLabel,
  testModeTitle,
} from "../../../src/admin/words";
import { admin, openApp } from "../../support/src/shell.harness";

/** Two leagues test mode can reset. */
const LEAGUES = {
  leagues: [
    { leagueId: "pro-league" as Id<"leagues">, name: "Tim Hortons Pro League" },
    { leagueId: "mini-beta" as Id<"leagues">, name: "Mini beta" },
  ],
  more: false,
};

describe("test mode's panel", () => {
  it("S20.25 shows no panel while test mode is off, as on the live site", async () => {
    openApp(ADMIN_PATH, admin, { admin: {} });
    await screen.findByText(commissionerAsksTitle);
    expect(screen.queryByText(testModeTitle)).toBeNull();
  });

  it("S20.26 sets the gameweek's deadline to the time typed, read in the admin's own zone", async () => {
    const app = openApp(ADMIN_PATH, admin, { admin: { testMode: true } });
    await screen.findByText(testModeTitle);
    // Move a match's panel has a Gameweek box too: this one is test mode's, its last.
    await userEvent.type(screen.getAllByLabelText(moveGameweekLabel).at(-1)!, "16");
    fireEvent.change(screen.getByLabelText(testDeadlineLabel), { target: { value: "2026-12-12T14:00" } });
    await userEvent.click(screen.getByRole("button", { name: setDeadlineWords }));

    expect(app.admin.setDeadline).toHaveBeenCalledExactlyOnceWith(16, new Date("2026-12-12T14:00").getTime());
    expect(await screen.findByText(deadlineSetWords(16))).toBeTruthy();
  });

  it("S20.25 offers no reset while test mode is off", async () => {
    openApp(ADMIN_PATH, admin, { admin: { testLeagues: LEAGUES } });
    await screen.findByText(commissionerAsksTitle);
    expect(screen.queryByText(resetLeagueTitle)).toBeNull();
  });

  it("S20.26 resets the league picked to before its draft", async () => {
    const app = openApp(ADMIN_PATH, admin, { admin: { testMode: true, testLeagues: LEAGUES } });
    await userEvent.selectOptions(await screen.findByLabelText(resetLeagueLabel), "Mini beta");
    await userEvent.click(screen.getByRole("button", { name: resetLeagueWords }));

    expect(app.admin.resetLeague).toHaveBeenCalledExactlyOnceWith("mini-beta");
    expect(await screen.findByText(leagueResetWords("Mini beta"))).toBeTruthy();
  });

  it("S20.26 says so when there are no leagues to reset", async () => {
    openApp(ADMIN_PATH, admin, { admin: { testMode: true } });
    expect(await screen.findByText(noTestLeaguesWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: resetLeagueWords })).toBeNull();
  });

  it("S20.26 says when there are more leagues than it lists", async () => {
    openApp(ADMIN_PATH, admin, { admin: { testMode: true, testLeagues: { ...LEAGUES, more: true } } });
    expect(await screen.findByText(moreTestLeaguesWords)).toBeTruthy();
  });
});
