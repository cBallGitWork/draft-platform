// The team override on the Table (spec/14 S14.46; #4390): a total points league has no matchups,
// so whoever runs it sets or removes a team's gameweek total from the Table, with the matchup's own
// control and words (tests/src/matchup/teamOverride.test.tsx). The server's side is
// tests/convex/table/teamOverrides.test.ts.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TABLE_PATH } from "../../../src/frame/menu";
import { otherTeamPath } from "../../../src/myTeam/paths";
import { nextGameweekLabel, previousGameweekLabel } from "../../../src/shared/controls/words";
import { idOf, leagueTableOf } from "../../../src/table/drawnTable";
import type { LeagueTable } from "../../../src/table/seam";
import { overrideTeamsLabel } from "../../../src/table/words";
import { OVERRIDE_TOTAL_TITLE, overriddenDoneWords, overrideTotalLabel, overrideTotalLabels, overrideWords, removeTotalOverrideLabel, totalOverrideRemovedWords } from "../../../src/shared/match/words";
import type { Session } from "../../../src/signIn/seam";
import { coCommissioned, commissioned, league, manager, managerIn, openApp } from "../../support/src/shell.harness";

const TEAMS = ["Ann's", "Bob's"];
/** Two gameweeks scored, GW11 and GW12. */
const scores = new Map([
  [11, new Map([["Ann's", 40], ["Bob's", 52]])],
  [12, new Map([["Ann's", 61], ["Bob's", 47]])],
]);
const totalPoints = (overridden: LeagueTable["overridden"] = []) => ({ ...leagueTableOf(TEAMS, { format: "totalPoints", gameweeks: [11, 12], scores }), overridden });

const openTableAs = (session: Session, leagueTable: LeagueTable = totalPoints()) => openApp(TABLE_PATH, session, { table: { leagueTable } });
const gameweekList = (gameweek: number) => screen.findByRole("list", { name: overrideTeamsLabel(gameweek) });

describe("S14.46: Override total on a total points league's Table", () => {
  it.each([
    ["the commissioner", managerIn(commissioned)],
    ["the co-commissioner", managerIn(coCommissioned)],
  ])("is offered to %s for each team, on the latest gameweek scored with its points", async (_who, session) => {
    openTableAs(session);
    const list = within(await gameweekList(12));
    expect(list.getAllByRole("listitem").map((item) => item.textContent)).toEqual([`Ann's61.0${OVERRIDE_TOTAL_TITLE}`, `Bob's47.0${OVERRIDE_TOTAL_TITLE}`]);
  });

  it("S12.68: each team's name in the panel opens its team", async () => {
    const app = openTableAs(managerIn(commissioned));
    for (const name of TEAMS) {
      await userEvent.click(within(await gameweekList(12)).getByRole("link", { name }));
      expect(decodeURIComponent(app.path())).toBe(otherTeamPath(league.leagueId, idOf(name)));
      app.back();
    }
  });

  it("sets GW12's total for a team, with why, sends it as the matchup's override does, and says it's done", async () => {
    const user = userEvent.setup();
    const app = openTableAs(managerIn(commissioned));
    await user.click(await screen.findByRole("button", { name: overrideTotalLabel("Bob's") }));
    await user.type(screen.getByLabelText(overrideTotalLabels.points), "60");
    await user.type(screen.getByLabelText(overrideTotalLabels.reason), "Two subs the auto-subs missed");
    await user.click(screen.getByRole("button", { name: overrideWords }));

    expect(app.table.overrideTeam).toHaveBeenCalledWith(league.leagueId, { gameweek: 12, teamId: idOf("Bob's"), points: 60, reason: "Two subs the auto-subs missed" });
    await screen.findByText(overriddenDoneWords);
    expect(screen.queryByRole("form")).toBeNull();
  });

  it("steps back to GW11, and overrides a team's total there", async () => {
    const user = userEvent.setup();
    const app = openTableAs(managerIn(commissioned));
    await gameweekList(12);
    expect((screen.getByRole("button", { name: nextGameweekLabel }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole("button", { name: previousGameweekLabel }));
    await gameweekList(11);
    await user.click(screen.getByRole("button", { name: overrideTotalLabel("Ann's") }));
    await user.type(screen.getByLabelText(overrideTotalLabels.points), "45");
    await user.type(screen.getByLabelText(overrideTotalLabels.reason), "A goal the feed gave to the wrong man");
    await user.click(screen.getByRole("button", { name: overrideWords }));
    expect(app.table.overrideTeam).toHaveBeenCalledWith(league.leagueId, expect.objectContaining({ gameweek: 11, teamId: idOf("Ann's") }));
  });

  it("offers Remove override for a team whose total that gameweek is overridden, and removes it", async () => {
    const user = userEvent.setup();
    const app = openTableAs(managerIn(commissioned), totalPoints([{ gameweek: 12, teamId: idOf("Ann's") }]));
    await user.click(await screen.findByRole("button", { name: removeTotalOverrideLabel("Ann's") }));
    expect(app.table.removeTeamOverride).toHaveBeenCalledWith(league.leagueId, { gameweek: 12, teamId: idOf("Ann's") });
    await screen.findByText(totalOverrideRemovedWords);
    expect(screen.getByRole("button", { name: overrideTotalLabel("Bob's") })).toBeTruthy();
  });

  it("isn't there for a manager who doesn't run the league", async () => {
    openTableAs(manager);
    await screen.findByRole("table");
    expect(screen.queryByRole("region", { name: OVERRIDE_TOTAL_TITLE })).toBeNull();
    expect(screen.queryByRole("button", { name: overrideTotalLabel("Ann's") })).toBeNull();
  });

  it("isn't on a head-to-head league's Table, even for the commissioner", async () => {
    openTableAs(managerIn(commissioned), leagueTableOf(TEAMS, { gameweeks: [11, 12], scores }));
    await screen.findByRole("table");
    expect(screen.queryByRole("region", { name: OVERRIDE_TOTAL_TITLE })).toBeNull();
    expect(screen.queryByRole("button", { name: overrideTotalLabel("Ann's") })).toBeNull();
  });
});
