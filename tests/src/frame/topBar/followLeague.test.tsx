// A league page left behind in the history, or open while another tab switches league, follows the
// league in the top bar, so it never acts for one league under another's name (S16.1, #4444).

import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { HOME_PATH } from "../../../../src/frame/menu";
import { currentLeagueLabel } from "../../../../src/frame/words";
import { rulesPath } from "../../../../src/leagueSettings/paths";
import { otherTeamPath } from "../../../../src/myTeam/paths";
import { playerCardPath } from "../../../../src/playerCard/paths";
import { league, managerIn, miniBeta, openApp } from "../../../support/src/shell.harness";

const inTwo = managerIn(league, miniBeta);
const inMiniBeta = { ...inTwo, currentLeagueId: miniBeta.leagueId };
const switcher = () => screen.findByRole("button", { name: new RegExp(`^${currentLeagueLabel} `) });

describe("a league page that names another league than the top bar (S16.1)", () => {
  it("S16.1 Back to a card from the old league opens it in the league picked", async () => {
    const app = openApp(playerCardPath(league.leagueId, 5), inTwo);
    await switcher();
    app.go(rulesPath(league.leagueId));
    await userEvent.click(await switcher());
    await userEvent.click(screen.getByRole("button", { name: /^Mini beta/ }));
    app.becomes(inMiniBeta);
    await waitFor(() => expect(app.path()).toBe(rulesPath(miniBeta.leagueId)));

    app.back();
    await waitFor(() => expect(app.path()).toBe(playerCardPath(miniBeta.leagueId, 5)));
  });

  it("S16.1 follows a switch made in another tab, on a card or a team's page", async () => {
    const card = openApp(playerCardPath(league.leagueId, 5), inTwo);
    await switcher();
    card.becomes(inMiniBeta);
    await waitFor(() => expect(card.path()).toBe(playerCardPath(miniBeta.leagueId, 5)));
    cleanup();

    const team = openApp(otherTeamPath(league.leagueId, "team-2"), inTwo);
    await switcher();
    team.becomes(inMiniBeta);
    await waitFor(() => expect(team.path()).toBe(HOME_PATH));
  });

  it("S16.1 a card for another league opened by its address opens in the league picked", async () => {
    const app = openApp(playerCardPath(miniBeta.leagueId, 5), inTwo);
    await waitFor(() => expect(app.path()).toBe(playerCardPath(league.leagueId, 5)));
  });
});
