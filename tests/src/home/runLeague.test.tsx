// League home's Run the league in a league with no commissioner (spec/01 S01.2; #2662): every
// manager sees it, with the ask to be commissioner; the commissioner's pages wait for one. Who sees
// it in a league with one is board.test.tsx's.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { HOME_PATH } from "../../../src/frame/menu";
import { RUN_LEAGUE_TITLE, runLeagueLink } from "../../../src/home/words";
import { askedToRunWords, askToRunWords } from "../../../src/shared/words";
import { withHome } from "../../support/src/homeScreen.harness";
import { commissioner, league, openApp, panel } from "../../support/src/shell.harness";

describe(`${RUN_LEAGUE_TITLE} in a league with no commissioner`, () => {
  it("S01.2 shows to a manager, with the ask to be commissioner, which asks for this league", async () => {
    const app = withHome({ askToRun: { asked: false, voteRunning: false } });
    const run = await panel(RUN_LEAGUE_TITLE);
    await userEvent.click(within(run).getByRole("button", { name: askToRunWords }));
    expect(app.home.askToRun).toHaveBeenCalledExactlyOnceWith(league.leagueId);
  });

  it("S01.2 a job only a commissioner can do waits for one: no way into the commissioner's pages", async () => {
    withHome({ askToRun: { asked: false, voteRunning: false } });
    expect(within(await panel(RUN_LEAGUE_TITLE)).queryByRole("link", { name: runLeagueLink })).toBeNull();
  });

  it("S01.3 once asked, says so in place of the button", async () => {
    withHome({ askToRun: { asked: true, voteRunning: false } });
    const run = await panel(RUN_LEAGUE_TITLE);
    expect(within(run).getByText(askedToRunWords)).toBeTruthy();
    expect(within(run).queryByRole("button", { name: askToRunWords })).toBeNull();
  });

  it("S01.2 in a league with a commissioner, whoever runs it has no ask", async () => {
    openApp(HOME_PATH, commissioner);
    const run = await panel(RUN_LEAGUE_TITLE);
    expect(within(run).getByRole("link", { name: runLeagueLink })).toBeTruthy();
    expect(screen.queryByRole("button", { name: askToRunWords })).toBeNull();
  });
});
