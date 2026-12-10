// Test mode's panel on the admin's dashboard (spec/20 S20.25, S20.26; #3081): shown only while the
// server says test mode is on: it sets a gameweek's deadline, runs a league's next waiver run
// (#3083), and resets a league to before its draft (#3074).

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ADMIN_PATH } from "../../../src/admin/paths";
import { noDeadlineToComeRefusal } from "../../../convex/gameweeks/setDeadline";
import { miniBeta, proLeague } from "../../../src/shared/preview";
import {
  commissionerAsksTitle,
  deadlineSetWords,
  leagueResetWords,
  moreTestLeaguesWords,
  moveGameweekLabel,
  nextDeadlineDoneWords,
  nextDeadlineWords,
  nextWaiverRunDoneWords,
  nextWaiverRunWords,
  noTestLeaguesWords,
  resetLeagueTitle,
  resetLeagueWords,
  setDeadlineWords,
  testDeadlineLabel,
  testLeagueLabel,
  testModeTitle,
} from "../../../src/admin/words";
import { NEXT_WAIVER_RUN } from "../../support/src/admin.harness";
import { admin, openApp } from "../../support/src/shell.harness";

/** Two leagues test mode's league pickers offer. */
const LEAGUES = { leagues: [proLeague, miniBeta].map(({ leagueId, name }) => ({ leagueId, name })), more: false };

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

  it("S20.26 moves on to the next deadline and says which gameweek it moved", async () => {
    const app = openApp(ADMIN_PATH, admin, { admin: { testMode: true } });
    await userEvent.click(await screen.findByRole("button", { name: nextDeadlineWords }));

    expect(app.admin.nextDeadline).toHaveBeenCalledOnce();
    expect(await screen.findByText(nextDeadlineDoneWords(14))).toBeTruthy();
  });

  it("S20.26 says why, when there's no deadline left to move on to", async () => {
    const app = openApp(ADMIN_PATH, admin, { admin: { testMode: true } });
    app.admin.nextDeadline.mockResolvedValue(noDeadlineToComeRefusal);
    await userEvent.click(await screen.findByRole("button", { name: nextDeadlineWords }));

    expect(await screen.findByText(noDeadlineToComeRefusal)).toBeTruthy();
    expect(screen.queryByText(nextDeadlineDoneWords(14))).toBeNull();
  });

  it("S20.26 runs the picked league's next waiver run and says which run time it used", async () => {
    const app = openApp(ADMIN_PATH, admin, { admin: { testMode: true, testLeagues: LEAGUES } });
    // The reset panel has a League picker too: this one is the next waiver run's, the first.
    await userEvent.selectOptions((await screen.findAllByLabelText(testLeagueLabel))[0]!, miniBeta.name);
    await userEvent.click(screen.getByRole("button", { name: nextWaiverRunWords }));

    expect(app.admin.nextWaiverRun).toHaveBeenCalledExactlyOnceWith(miniBeta.leagueId);
    expect(await screen.findByText(nextWaiverRunDoneWords(NEXT_WAIVER_RUN))).toBeTruthy();
  });

  it("S20.26 says so when the league has no waiver run times", async () => {
    const app = openApp(ADMIN_PATH, admin, { admin: { testMode: true, testLeagues: LEAGUES } });
    app.admin.nextWaiverRun.mockResolvedValue(null);
    await userEvent.click(await screen.findByRole("button", { name: nextWaiverRunWords }));

    expect(app.admin.nextWaiverRun).toHaveBeenCalledExactlyOnceWith(proLeague.leagueId);
    expect(await screen.findByText(nextWaiverRunDoneWords(null))).toBeTruthy();
  });

  it("S20.25 offers no reset while test mode is off", async () => {
    openApp(ADMIN_PATH, admin, { admin: { testLeagues: LEAGUES } });
    await screen.findByText(commissionerAsksTitle);
    expect(screen.queryByText(resetLeagueTitle)).toBeNull();
  });

  it("S20.26 resets the league picked to before its draft", async () => {
    const app = openApp(ADMIN_PATH, admin, { admin: { testMode: true, testLeagues: LEAGUES } });
    await userEvent.selectOptions((await screen.findAllByLabelText(testLeagueLabel)).at(-1)!, miniBeta.name);
    await userEvent.click(screen.getByRole("button", { name: resetLeagueWords }));

    expect(app.admin.resetLeague).toHaveBeenCalledExactlyOnceWith(miniBeta.leagueId);
    expect(await screen.findByText(leagueResetWords(miniBeta.name))).toBeTruthy();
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
