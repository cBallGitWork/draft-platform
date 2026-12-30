// League home's Run the league (docs/design/approved/home/1440-commissioner.png; S12.17): what needs
// whoever runs the league, each line opening where it is done. In a league with no commissioner
// (spec/01 S01.2; #2662) every
// manager sees it, with the ask to be commissioner; the commissioner's pages wait for one. Who sees
// it in a league with one is board.test.tsx's.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { COMMISSIONER_INVITES_PATH, COMMISSIONER_SETTINGS_PATH, HOME_PATH, TRADES_PATH } from "../../../src/frame/menu";
import type { RunLeagueJobs } from "../../../src/home/seam";
import { draftOrderWords, joinRequestsWords, lineupNotSetWords, noLineupWords, nothingNeedsYouWords, premierLeagueTitle, RUN_LEAGUE_TITLE, runLeagueJobsLabel, teamNoManagerWords, teamsNoManagerWords, tradesToReviewWords } from "../../../src/home/words";
import { SETTINGS_DRAFT_HASH } from "../../../src/leagueSettings/paths";
import { askedToRunWords, askToRunWords } from "../../../src/shared/words";
import { quietJobs } from "../../support/src/home.harness";
import { follows, withHome } from "../../support/src/homeScreen.harness";
import { commissioner, league, openApp, panel } from "../../support/src/shell.harness";

const runs = async (change: Partial<RunLeagueJobs> = {}) => {
  const app = openApp(HOME_PATH, commissioner, { home: { jobs: { ...quietJobs, ...change } } });
  return { app, run: await panel(RUN_LEAGUE_TITLE) };
};

describe(`${RUN_LEAGUE_TITLE}, for whoever runs the league`, () => {
  it("S12.17 lists what needs him, in the picture's order, each line but the line-ups' opening where it is done", async () => {
    const { run } = await runs({ joinRequests: 2, noLineup: 3, draftOrderNotSet: true, tradesToReview: 1, noManager: ["Team 10"] });
    expect(within(run).getAllByRole("listitem").map((row) => [row.textContent, within(row).queryByRole("link")?.getAttribute("href") ?? null])).toEqual([
      [`${joinRequestsWords} 2`, COMMISSIONER_INVITES_PATH],
      [`${noLineupWords} 3`, null],
      [`${draftOrderWords} ${lineupNotSetWords}`, `${COMMISSIONER_SETTINGS_PATH}#${SETTINGS_DRAFT_HASH}`],
      [`${tradesToReviewWords} 1`, TRADES_PATH],
      [`${teamNoManagerWords} Team 10`, COMMISSIONER_INVITES_PATH],
    ]);
  });

  it("counts several teams with no manager, and says more join requests wait than it read", async () => {
    const { run } = await runs({ joinRequests: 20, joinRequestsCut: true, noManager: ["Team 9", "Team 10"] });
    expect(within(run).getAllByRole("listitem").map((row) => row.textContent)).toEqual([`${joinRequestsWords} 20+`, `${teamsNoManagerWords} 2`]);
  });

  it("sits on top of the right-hand column, and says so when nothing needs him", async () => {
    const { run } = await runs();
    expect(within(run).getByText(nothingNeedsYouWords)).toBeTruthy();
    expect(within(run).queryByRole("link")).toBeNull();
    expect(follows(run, await panel(premierLeagueTitle(1)))).toBe(true);
  });

  it("asks the server nothing for a manager who doesn't run it", async () => {
    const app = withHome({});
    await panel(premierLeagueTitle(1));
    expect(app.home.useRunLeagueJobs).not.toHaveBeenCalled();
  });
});

describe(`${RUN_LEAGUE_TITLE} in a league with no commissioner`, () => {
  it("S01.2 shows to a manager, with the ask to be commissioner, which asks for this league", async () => {
    const app = withHome({ askToRun: { asked: false, voteRunning: false } });
    const run = await panel(RUN_LEAGUE_TITLE);
    await userEvent.click(within(run).getByRole("button", { name: askToRunWords }));
    expect(app.home.askToRun).toHaveBeenCalledExactlyOnceWith(league.leagueId);
  });

  it("S01.2 a job only a commissioner can do waits for one: no way into the commissioner's pages", async () => {
    withHome({ askToRun: { asked: false, voteRunning: false } });
    expect(within(await panel(RUN_LEAGUE_TITLE)).queryByRole("link")).toBeNull();
  });

  it("S01.2 lists the jobs to every manager, as plain lines above the ask to be commissioner", async () => {
    withHome({ askToRun: { asked: false, voteRunning: false } }, { jobs: { ...quietJobs, joinRequests: 2, draftOrderNotSet: true, noManager: ["Rovers"] } });
    const run = await panel(RUN_LEAGUE_TITLE);
    const list = within(run).getByRole("list", { name: runLeagueJobsLabel });
    expect(within(list).getAllByRole("listitem").map((row) => row.textContent)).toEqual([`${joinRequestsWords} 2`, `${draftOrderWords} ${lineupNotSetWords}`, `${teamNoManagerWords} Rovers`]);
    expect(within(run).queryByRole("link")).toBeNull();
    expect(follows(list, within(run).getByRole("button", { name: askToRunWords }))).toBe(true);
  });

  it("S01.3 once asked, says so in place of the button", async () => {
    withHome({ askToRun: { asked: true, voteRunning: false } });
    const run = await panel(RUN_LEAGUE_TITLE);
    expect(within(run).getByText(askedToRunWords)).toBeTruthy();
    expect(within(run).queryByRole("button", { name: askToRunWords })).toBeNull();
  });

  it("S01.2 in a league with a commissioner, whoever runs it has no ask", async () => {
    const { run } = await runs();
    expect(within(run).getByText(nothingNeedsYouWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: askToRunWords })).toBeNull();
  });
});
