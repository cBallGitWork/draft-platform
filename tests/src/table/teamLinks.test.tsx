// A team's name on the Table opens its team (S12.68; the page is S12.35's): in the league table, a
// head-to-head or a total points one, the reader's own included, and on both sides of a fixture;
// the league's average is no team, so never a link.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { otherTeamPath } from "../../../src/myTeam/paths";
import { idOf, leagueTableOf } from "../../../src/table/drawnTable";
import { fixturesListLabel, leagueAverageWords } from "../../../src/table/words";
import { league } from "../../support/src/shell.harness";
import { openTable } from "../../support/src/tableScreen.harness";

describe("a team's name on the Table", () => {
  it.each(["headToHead", "totalPoints"] as const)("S12.68: in a %s table opens its team, the reader's own included, its chip outside the link", async (format) => {
    const app = openTable({ leagueTable: leagueTableOf(["Team 1", "Team 2"], { format, autoTeams: ["Team 2"] }) });
    expect(within(await screen.findByRole("table")).getByRole("link", { name: "Team 2" }).textContent).toBe("Team 2");
    for (const name of ["Team 1", "Team 2"]) {
      await userEvent.click(within(await screen.findByRole("table")).getByRole("link", { name }));
      expect(decodeURIComponent(app.path())).toBe(otherTeamPath(league.leagueId, idOf(name)));
      app.back();
    }
  });

  it("S12.68: in the fixtures opens each side's team, the league's average no link", async () => {
    const drawn = leagueTableOf(["Ann's", "Bob's", "Cat's"], { gameweeks: [1] });
    const app = openTable({ leagueTable: drawn });
    const list = await screen.findByRole("list", { name: fixturesListLabel(1) });
    expect(within(list).getByTitle(leagueAverageWords).querySelector("a")).toBeNull();
    const { team, opponent } = drawn.gameweeks[0].fixtures.find((fixture) => fixture.opponent !== null)!;
    for (const name of [team, opponent!]) {
      await userEvent.click(within(await screen.findByRole("list", { name: fixturesListLabel(1) })).getByRole("link", { name }));
      expect(decodeURIComponent(app.path())).toBe(otherTeamPath(league.leagueId, idOf(name)));
      app.back();
    }
  });
});
