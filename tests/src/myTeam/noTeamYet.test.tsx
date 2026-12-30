import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { refusals } from "../../../convex/shared/leagueAccess";
import { makeYourTeamWords } from "../../../src/myTeam/words";
import { noTeamWords } from "../../../src/shared/words";
import { coCommissioned, commissioner, league, managerIn } from "../../support/src/shell.harness";
import { openSquad } from "../../support/src/squadTab.harness";

// My team for someone running no team in the league (spec/13 S13.23; #4938).

describe("S13.23: a commissioner with no team", () => {
  it("gets Make your team under the no-team line, which makes it in one press", async () => {
    const app = openSquad({}, commissioner);
    expect(await screen.findByText(noTeamWords)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: makeYourTeamWords }));
    expect(app.myTeam.makeOwnTeam).toHaveBeenCalledWith(league.leagueId);
  });

  it("finds it off, saying why, when no new team can be made", async () => {
    const app = openSquad({ ownTeamRoom: { noRoom: refusals.full(4) } }, commissioner);
    const button = await screen.findByRole("button", { name: makeYourTeamWords });
    expect(button).toHaveProperty("disabled", true);
    expect(button.getAttribute("aria-describedby")).toBe(screen.getByText(refusals.full(4)).id);
    await userEvent.click(button);
    expect(app.myTeam.makeOwnTeam).not.toHaveBeenCalled();
  });

  it("is told when the server refuses it", async () => {
    openSquad({ makeOwnTeamAnswer: refusals.draftStarted }, commissioner);
    await userEvent.click(await screen.findByRole("button", { name: makeYourTeamWords }));
    expect(await screen.findByText(refusals.draftStarted)).toBeTruthy();
  });
});

describe("S13.23: anyone else running no team", () => {
  it("is only told so: no button, and nothing asked of the server", async () => {
    const app = openSquad({}, managerIn({ ...coCommissioned, teamName: null }));
    expect(await screen.findByText(noTeamWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: makeYourTeamWords })).toBeNull();
    expect(app.myTeam.useOwnTeamRoom).not.toHaveBeenCalled();
  });
});
