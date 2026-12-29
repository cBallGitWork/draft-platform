// The matchup's head and each side's panel head, as the approved picture draws them (#1026): under
// each team's name how many of its men have played, are live and are still to play; over each
// pitch its formation, "Custom" once edited off every preset (#878), and the auto team's tag on a
// team nobody runs (#1207).

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MATCHUP_PATH } from "../../../src/frame/menu";
import { customFormationWords, livePointsDelayedWords, SCORE_LABEL, standingWords } from "../../../src/matchup/words";
import { autoTeamWords } from "../../../src/shared/words";
import { headToHead, playing, slot, SLOT_MATCH, teamSide } from "../../support/src/matchup.harness";
import { manager, openApp } from "../../support/src/shell.harness";

describe("the matchup's heads", () => {
  it("says under each team's name how many of its men have played, are live and are still to play", async () => {
    const team = teamSide("Team 1", [slot("Raya", { area: "goalkeeper", status: { kind: "finished", fixtureCode: SLOT_MATCH } }), slot("Coyle", { status: playing(60) }), slot("Delap", { area: "attack" })], []);
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent: teamSide("Team 2", [], []) }) } });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    expect(head.textContent).toContain(`${standingWords.played(1)}, ${standingWords.live(1)}, ${standingWords.toPlay(1)}`);
    expect(head.textContent).toContain(`${standingWords.played(0)}, ${standingWords.live(0)}, ${standingWords.toPlay(0)}`);
  });

  it("S05.49: leaves out of the played count a finished starter nobody on the bench could replace", async () => {
    const finished = { kind: "finished" as const, fixtureCode: SLOT_MATCH };
    const team = teamSide("Team 1", [slot("Raya", { area: "goalkeeper", status: finished }), slot("Jaouen", { status: finished, points: 0, autoSub: { kind: "unreplaced" } })], []);
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent: teamSide("Team 2", [], []) }) } });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    expect(head.textContent).toContain(`${standingWords.played(1)}, ${standingWords.live(0)}, ${standingWords.toPlay(0)}`);
  });

  it("heads each side's lineup with its formation, \"Custom\" once edited off every preset, and a team nobody runs with the auto team's tag", async () => {
    const team = { ...teamSide("Team 1", [], []), formation: "4-4-2" };
    const opponent = { ...teamSide("Team 2", [], []), autoTeam: true };
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent }) } });
    const mine = await screen.findByRole("region", { name: "Team 1" });
    expect(within(mine).getByText("4-4-2")).toBeTruthy();
    expect(within(mine).queryByText(autoTeamWords)).toBeNull();
    // The tag is in the panel's title, so it is read out with the team's name.
    const theirs = screen.getByRole("region", { name: `Team 2 ${autoTeamWords}` });
    expect(within(theirs).getByText(customFormationWords)).toBeTruthy();
    expect(within(theirs).getByText(autoTeamWords)).toBeTruthy();
  });

  it("S25.12: shows each team's manager's display name under its name in the head, and none for a team with no manager", async () => {
    const team = { ...teamSide("Team 1", [], []), managerName: "annie" };
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent: teamSide("Team 2", [], []) }) } });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    expect(within(head).getByText("annie").previousElementSibling?.textContent).toBe("Team 1");
    expect(within(head).getByText("Team 2").nextElementSibling?.textContent).not.toBe("annie");
  });

  it("S12.27: puts each team's name on its own first colour when the two are far enough apart", async () => {
    const team = { ...teamSide("Team 1", [], []), colours: ["red" as const, "white" as const] };
    const opponent = { ...teamSide("Team 2", [], []), colours: ["royalBlue" as const, "white" as const] };
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent }) } });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    expect(within(head).getByText("Team 1").dataset.teamColour).toBe("red");
    expect(within(head).getByText("Team 2").dataset.teamColour).toBe("royalBlue");
  });

  it("S12.27: in a clash, the second team listed shows its second colour", async () => {
    const team = { ...teamSide("Team 1", [], []), colours: ["red" as const, "white" as const] };
    const opponent = { ...teamSide("Team 2", [], []), colours: ["claret" as const, "skyBlue" as const] };
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent }) } });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    expect(within(head).getByText("Team 1").dataset.teamColour).toBe("red");
    expect(within(head).getByText("Team 2").dataset.teamColour).toBe("skyBlue");
  });

  it.each([
    ["not yet begun", { kind: "notBegun" as const }],
    ["unscored", { kind: "unscored" as const, reason: "a rule is broken" }],
  ])("S12.27: a game %s puts each name on its colour too, the second team's first that doesn't clash", async (_, game) => {
    const opponent = { kind: "team" as const, teamName: "Team 2", colours: ["claret" as const, "skyBlue" as const] };
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ ...game, opponent }, { colours: ["red", "white"] }) } });
    expect((await screen.findByText("Team 1")).dataset.teamColour).toBe("red");
    expect(screen.getByText("Team 2").dataset.teamColour).toBe("skyBlue");
  });

  it("says the live points are delayed under the score while a match the lineups' men play in has its points held as last read (S10.12)", async () => {
    const sides = { team: teamSide("Team 1", [], []), opponent: teamSide("Team 2", [], []) };
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", ...sides, pointsDelayed: true }) } });
    const status = await within(await screen.findByRole("region", { name: SCORE_LABEL })).findByText(livePointsDelayedWords);
    expect(status.getAttribute("role")).toBe("status");
  });

  it("says nothing of delayed points while they keep up (S10.12)", async () => {
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [], []), opponent: teamSide("Team 2", [], []) }) } });
    await screen.findByRole("region", { name: SCORE_LABEL });
    expect(screen.queryByText(livePointsDelayedWords)).toBeNull();
  });
});
