// League settings' draft order (#1087): saved a move or a random draw at a time, with no switch
// between random and the commissioner's (Craig, 4 Nov 2026, on #1089: "Drop it"), and an "I'll pick"
// tick on each team with no manager (S04.31), its column drawn only while one has none (S04.49).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { draftOrderRefusals } from "../../../convex/draft/draftOrder";
import {
  draftOverOrderWords,
  draftStartedWords,
  drawOrderWords,
  iPickLabel,
  moveDownLabel,
  moveUpLabel,
  orderSavedWords,
  RULES_TITLE,
  teamOrderTitle,
} from "../../../src/leagueSettings/words";
import { TEAMS_IN_ORDER } from "../../support/src/leagueSettings.harness";
import { openedOn, openTab, RULES_PAGE } from "../../support/src/leagueSettingsScreen.harness";
import { manager, openApp } from "../../support/src/shell.harness";

const orderPanel = () => screen.queryByRole("region", { name: teamOrderTitle });

describe("the commissioner's draft order (#1087)", () => {
  const [saka, kroos, pique] = TEAMS_IN_ORDER;

  const bodyRows = () => within(orderPanel()!).getAllByRole("row").slice(1);

  it("lists the teams first pick first, offering no Up for the first and no Down for the last", async () => {
    await openedOn("draftOrder");

    expect(bodyRows().map((row) => row.textContent)).toEqual([`1${saka.name}UpDown`, `2${kroos.name}UpDown`, `3${pique.name}${iPickLabel(pique.name)}UpDown`]);
    expect((screen.getByRole("button", { name: moveUpLabel(saka.name) }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole("button", { name: moveDownLabel(pique.name) }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("S04.31 offers an I'll pick tick only on a team with no manager, and saves a tick at once, without the settings' Save", async () => {
    const app = await openedOn("draftOrder");
    expect(within(orderPanel()!).getAllByRole("checkbox")).toHaveLength(1);
    await userEvent.click(screen.getByRole("checkbox", { name: iPickLabel(pique.name) }));

    expect(app.leagueSettings.markForCommissioner).toHaveBeenCalledExactlyOnceWith(expect.anything(), pique.teamId, true);
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
    expect(await within(orderPanel()!).findByText(orderSavedWords)).toBeTruthy();
  });

  it("S04.31 unticks a team the commissioner picks for", async () => {
    const app = await openedOn("draftOrder", { teamOrder: [saka, { ...pique, commissionerPicks: true }] });
    await userEvent.click(screen.getByRole("checkbox", { name: iPickLabel(pique.name) }));

    expect(app.leagueSettings.markForCommissioner).toHaveBeenCalledExactlyOnceWith(expect.anything(), pique.teamId, false);
  });

  it("S04.49 with every team managed, draws no I'll pick column, and the moves still work", async () => {
    const app = await openedOn("draftOrder", { teamOrder: [saka, kroos] });

    expect(within(orderPanel()!).queryByRole("columnheader", { name: /I'll pick/ })).toBeNull();
    expect(within(orderPanel()!).queryByRole("checkbox")).toBeNull();
    expect(bodyRows().map((row) => (row as HTMLTableRowElement).cells.length)).toEqual([3, 3]);
    await userEvent.click(screen.getByRole("button", { name: moveDownLabel(saka.name) }));
    expect(app.leagueSettings.saveTeamOrder).toHaveBeenCalledExactlyOnceWith(expect.anything(), [kroos.teamId, saka.teamId]);
    await userEvent.click(screen.getByRole("button", { name: moveUpLabel(kroos.name) }));
    expect(app.leagueSettings.saveTeamOrder).toHaveBeenCalledTimes(2);
  });

  it("S04.49 with one team without a manager and not ticked, draws the I'll pick column with its one tick", async () => {
    await openedOn("draftOrder", { teamOrder: [saka, pique] });

    expect(pique.commissionerPicks).toBe(false);
    expect(within(orderPanel()!).getByRole("columnheader", { name: /I'll pick/ })).toBeTruthy();
    expect(within(orderPanel()!).getAllByRole("checkbox")).toHaveLength(1);
  });

  it("saves a move at once, without the settings' Save", async () => {
    const app = await openedOn("draftOrder");
    await userEvent.click(screen.getByRole("button", { name: moveUpLabel(kroos.name) }));

    expect(app.leagueSettings.saveTeamOrder).toHaveBeenCalledExactlyOnceWith(expect.anything(), [kroos.teamId, saka.teamId, pique.teamId]);
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
  });

  it("shows the server's refusal of a move", async () => {
    const app = await openedOn("draftOrder");
    app.leagueSettings.saveTeamOrder.mockResolvedValueOnce(draftOrderRefusals.teamsChanged);
    await userEvent.click(screen.getByRole("button", { name: moveDownLabel(saka.name) }));

    expect((await within(orderPanel()!).findByRole("alert")).textContent).toBe(draftOrderRefusals.teamsChanged);
  });

  it("draws the order at random at once, without the settings' Save", async () => {
    const app = await openedOn("draftOrder");
    await userEvent.click(within(orderPanel()!).getByRole("button", { name: drawOrderWords }));

    expect(app.leagueSettings.drawTeamOrder).toHaveBeenCalledOnce();
    expect(app.leagueSettings.save).not.toHaveBeenCalled();
  });

  it("shows the server's refusal of a draw once the draft has started", async () => {
    const app = await openedOn("draftOrder");
    app.leagueSettings.drawTeamOrder.mockResolvedValueOnce(draftOrderRefusals.started);
    await userEvent.click(screen.getByRole("button", { name: drawOrderWords }));

    expect((await within(orderPanel()!).findByRole("alert")).textContent).toBe(draftOrderRefusals.started);
  });

  it("once the draft has started, shows the order fixed, with no moves, no draw and the ticks fixed", async () => {
    await openedOn("draftOrder", { draftStarted: true });

    expect(bodyRows().map((row) => row.textContent)).toEqual([`1${saka.name}`, `2${kroos.name}`, `3${pique.name}${iPickLabel(pique.name)}`]);
    expect(within(orderPanel()!).getByText(draftStartedWords)).toBeTruthy();
    expect(within(orderPanel()!).queryByRole("button")).toBeNull();
    expect((screen.getByRole("checkbox", { name: iPickLabel(pique.name) }) as HTMLInputElement).disabled).toBe(true);
  });

  it("S04.49 once the draft has started, with every team managed, draws no I'll pick column", async () => {
    await openedOn("draftOrder", { draftStarted: true, teamOrder: [saka, kroos] });

    expect(within(orderPanel()!).queryByRole("columnheader", { name: /I'll pick/ })).toBeNull();
  });

  it("once the draft is over, says so, with the order still fixed (#4537)", async () => {
    await openedOn("draftOrder", { draftOver: true });

    expect(within(orderPanel()!).getByText(draftOverOrderWords)).toBeTruthy();
    expect(within(orderPanel()!).queryByText(draftStartedWords)).toBeNull();
    expect(within(orderPanel()!).queryByRole("button")).toBeNull();
  });

  it("S03.17: on Rules, where nobody changes it, shows the order with no buttons, ticks or \"Saved\"", async () => {
    openApp(RULES_PAGE, manager);
    await screen.findByRole("heading", { level: 1, name: RULES_TITLE });
    await openTab("draftOrder");

    expect(bodyRows().map((row) => row.textContent)).toEqual([`1${saka.name}`, `2${kroos.name}`, `3${pique.name}`]);
    expect(within(orderPanel()!).queryByRole("button")).toBeNull();
    expect(within(orderPanel()!).queryByRole("checkbox")).toBeNull();
    expect(within(orderPanel()!).queryByText(orderSavedWords)).toBeNull();
  });

  it("offers no draw with one team or none", async () => {
    await openedOn("draftOrder", { teamOrder: [saka] });

    expect(screen.queryByRole("button", { name: drawOrderWords })).toBeNull();
  });
});
