// The co-commissioner's League tab (#3730; docs/design/approved/settings/1440-league-co-commissioner.png):
// Step down in place of Hand the league on, asking first, and the league then has no co-commissioner
// (spec/25 S25.10).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { refusals } from "../../../convex/shared/leagueAccess";
import { COMMISSIONER_SETTINGS_PATH } from "../../../src/frame/menu";
import { handOnTitle, keepTeamWords } from "../../../src/leagueSettings/handOn/words";
import { confirmStepDown, stepDownHint, stepDownWords } from "../../../src/leagueSettings/stepDown/words";
import { settingsTabWords } from "../../../src/leagueSettings/words";
import { deleteLeagueWords } from "../../../src/leagues/words";
import { cancelWords } from "../../../src/shared/controls/words";
import { coCommissioned, commissioned, league, managerIn, openApp } from "../../support/src/shell.harness";

type Session = Parameters<typeof openApp>[1];

const stepDownPanel = () => within(screen.getByRole("region", { name: stepDownWords }));
const stepDown = () => stepDownPanel().getByRole("button", { name: stepDownWords });

/** Commissioner › Settings opened on the League tab by `session`, the co-commissioner with a team unless a test says. */
async function openedOnLeague(session: Session = managerIn({ ...coCommissioned, roles: ["co-commissioner", "manager"] })) {
  const app = openApp(COMMISSIONER_SETTINGS_PATH, session, { leagueSettings: {} });
  await userEvent.click(await screen.findByRole("button", { name: settingsTabWords.league }));
  return app;
}

describe("the co-commissioner's League tab (#3730)", () => {
  it("S25.10: the co-commissioner has Step down, and neither handing the league on nor deleting it", async () => {
    await openedOnLeague();
    expect(stepDownPanel().getByText(`${stepDownHint} ${keepTeamWords}`)).toBeTruthy();
    expect(screen.queryByRole("region", { name: handOnTitle })).toBeNull();
    expect(screen.queryByRole("button", { name: deleteLeagueWords })).toBeNull();
  });

  it("S25.10: keeping his team is said only to a co-commissioner with one", async () => {
    await openedOnLeague(managerIn({ ...coCommissioned, teamName: null }));
    expect(stepDownPanel().getByText(stepDownHint)).toBeTruthy();
    expect(stepDownPanel().queryByText(keepTeamWords, { exact: false })).toBeNull();
  });

  it("S25.10: Step down asks first, and its yes steps him down", async () => {
    const app = await openedOnLeague();
    await userEvent.click(stepDown());
    expect(stepDownPanel().getByText(confirmStepDown(league.name))).toBeTruthy();
    expect(app.leagueSettings.stepDownAsCoCommissioner).not.toHaveBeenCalled();

    await userEvent.click(stepDown());
    expect(app.leagueSettings.stepDownAsCoCommissioner).toHaveBeenCalledExactlyOnceWith(league.leagueId);
  });

  it("S25.10: Cancel steps nobody down", async () => {
    const app = await openedOnLeague();
    await userEvent.click(stepDown());
    await userEvent.click(stepDownPanel().getByRole("button", { name: cancelWords }));
    expect(stepDownPanel().queryByText(confirmStepDown(league.name))).toBeNull();
    expect(app.leagueSettings.stepDownAsCoCommissioner).not.toHaveBeenCalled();
  });

  it("S25.10: a refusal shows by Step down", async () => {
    const app = await openedOnLeague();
    app.leagueSettings.stepDownAsCoCommissioner.mockResolvedValueOnce(refusals.notCoCommissioner);
    await userEvent.click(stepDown());
    await userEvent.click(stepDown());
    expect((await stepDownPanel().findByRole("alert")).textContent).toBe(refusals.notCoCommissioner);
  });

  it("S25.10: the commissioner has no Step down", async () => {
    await openedOnLeague(managerIn(commissioned));
    expect(screen.queryByRole("region", { name: stepDownWords })).toBeNull();
  });
});
