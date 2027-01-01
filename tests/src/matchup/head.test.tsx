// The matchup's head and each side's panel head, as the approved picture draws them (#1026): under
// each team's name how many of its men have played, are live and are still to play; over each
// pitch its formation, "Custom" once edited off every preset (#878), and the auto team's tag on a
// team nobody runs (#1207).

import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { MatchupSide } from "../../../convex/matchup/matchupShape";
import { LEAGUE_AVERAGE } from "../../../convex/table/roundRobin";
import { MATCHUP_PATH } from "../../../src/frame/menu";
import { otherTeamPath } from "../../../src/myTeam/paths";
import { customFormationWords, leagueAverageWords, livePointsDelayedWords, needWords, SCORE_LABEL, standingWords } from "../../../src/matchup/words";
import { autoTeamWords } from "../../../src/shared/words";
import { fixtureOpponent, harnessTeamId, headToHead, playing, slot, SLOT_MATCH, teamSide } from "../../support/src/matchup.harness";
import { league, manager, openApp } from "../../support/src/shell.harness";

/** The colour a team's name is drawn on, from its name or the link inside it. */
const colourOf = (name: HTMLElement) => name.closest<HTMLElement>("[data-team-colour]")?.dataset.teamColour;

describe("the matchup's heads", () => {
  // In a matchup that isn't the manager's, which has no line by the score (S10.34).
  it("says under each team's name how many of its men have played, are live and are still to play", async () => {
    const team = teamSide("Team 3", [slot("Raya", { area: "goalkeeper", status: { kind: "finished", fixtureCode: SLOT_MATCH } }), slot("Coyle", { status: playing(60) }), slot("Delap", { area: "attack" })], []);
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent: teamSide("Team 2", [], []) }) } });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    expect(head.textContent).toContain(`${standingWords.played(1)}, ${standingWords.live(1)}, ${standingWords.toPlay(1)}`);
    expect(head.textContent).toContain(`${standingWords.played(0)}, ${standingWords.live(0)}, ${standingWords.toPlay(0)}`);
  });

  it("S05.49: leaves out of the played count a finished starter no sub could replace", async () => {
    const finished = { kind: "finished" as const, fixtureCode: SLOT_MATCH };
    const team = teamSide("Team 3", [slot("Raya", { area: "goalkeeper", status: finished }), slot("Jaouen", { status: finished, points: 0, autoSub: { kind: "unreplaced" } })], []);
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
    // Without who is on or still to play, which the line by the score says (S10.34).
    const standing = standingWords.played(0);
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent: teamSide("Team 2", [], []) }) } });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    const under = (name: string) => within(head).getByText(name).closest("span[class*=display-face]")!.nextElementSibling!.textContent;
    expect(under("Team 1")).toBe(`annie, ${standing}`);
    expect(under("Team 2")).toBe(standing);
  });

  it("S12.27: puts each team's name on its own first colour when the two are far enough apart", async () => {
    const team = { ...teamSide("Team 1", [], []), colours: ["red" as const, "white" as const] };
    const opponent = { ...teamSide("Team 2", [], []), colours: ["royalBlue" as const, "white" as const] };
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent }) } });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    expect(colourOf(within(head).getByText("Team 1"))).toBe("red");
    expect(colourOf(within(head).getByText("Team 2"))).toBe("royalBlue");
  });

  it("S12.27: in a clash, the second team listed shows its second colour", async () => {
    const team = { ...teamSide("Team 1", [], []), colours: ["red" as const, "white" as const] };
    const opponent = { ...teamSide("Team 2", [], []), colours: ["claret" as const, "skyBlue" as const] };
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent }) } });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    expect(colourOf(within(head).getByText("Team 1"))).toBe("red");
    expect(colourOf(within(head).getByText("Team 2"))).toBe("skyBlue");
  });

  it.each([
    ["not yet begun", { kind: "notBegun" as const }],
    ["unscored", { kind: "unscored" as const, reason: "a rule is broken" }],
  ])("S12.27: a game %s puts each name on its colour too, the second team's first that doesn't clash", async (_, game) => {
    const opponent = fixtureOpponent("Team 2", ["claret", "skyBlue"]);
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ ...game, opponent }, { colours: ["red", "white"] }) } });
    expect(colourOf(await screen.findByText("Team 1"))).toBe("red");
    expect(colourOf(screen.getByText("Team 2"))).toBe("skyBlue");
  });

  it.each([
    ["scored", headToHead({ kind: "scored", team: teamSide("Team 1", [], []), opponent: teamSide("Team 2", [], []) })],
    ["not yet begun", headToHead({ kind: "notBegun", opponent: fixtureOpponent("Team 2") })],
    ["unscored", headToHead({ kind: "unscored", opponent: fixtureOpponent("Team 2"), reason: "a rule is broken" })],
  ])("S12.68: in a game %s each team's name opens its team", async (_, matchup) => {
    const app = openApp(MATCHUP_PATH, manager, { matchup: { matchup } });
    for (const name of ["Team 1", "Team 2"]) {
      // The head's comes first; a scored game's Stats view names the teams again below it.
      await userEvent.click((await screen.findAllByRole("link", { name }))[0]);
      expect(decodeURIComponent(app.path())).toBe(otherTeamPath(league.leagueId, harnessTeamId(name)));
      app.back();
    }
  });

  it("S12.68: League average is no team, so its name is never a link", async () => {
    const average = { kind: LEAGUE_AVERAGE, points: 0, provisional: true } as const;
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [], []), opponent: average }) } });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    expect(within(head).getByText(leagueAverageWords).closest("a")).toBeNull();
    expect(within(head).getByRole("link", { name: "Team 1" })).toBeTruthy();
  });

  it("S12.68: a name on its team's colour keeps that colour's ink as a link", async () => {
    const team = { ...teamSide("Team 1", [], []), colours: ["red" as const, "white" as const] };
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent: teamSide("Team 2", [], []) }) } });
    const link = await within(await screen.findByRole("region", { name: SCORE_LABEL })).findByRole("link", { name: "Team 1" });
    expect(colourOf(link)).toBe("red");
    expect(link.classList).toContain("text-inherit");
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

describe("what the manager needs, by the score", () => {
  const finished = { kind: "finished" as const, fixtureCode: SLOT_MATCH };
  const men = (toPlay: number, rest: Parameters<typeof slot>[1][] = []) => [
    ...Array.from({ length: toPlay }, (_, at) => slot(`Waiting ${at}`)),
    ...rest.map((each, at) => slot(`Other ${at}`, each)),
  ];
  const openHead = async (team: MatchupSide, opponent: MatchupSide) => {
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team, opponent }) } });
    return screen.findByRole("region", { name: SCORE_LABEL });
  };

  /** A side's men still to play, and those on. */
  const left = (toPlay: number, live = 0) => ({ toPlay, live });

  it.each([
    [{ margin: -7, mine: left(2), theirs: left(4) }, "7 behind. You've 2 to play, they've 4."],
    [{ margin: 2.5, mine: left(0), theirs: left(4) }, "2.5 ahead. You've none to play, they've 4."],
    [{ margin: 0, mine: left(1, 3), theirs: left(0, 5) }, "Level. You've 1 to play, they've none."],
    [{ margin: 28, mine: left(0, 4), theirs: left(0, 9) }, "28 ahead. You've 4 still on, they've 9."],
    [{ margin: -7, mine: left(0, 3), theirs: left(0) }, "7 behind. You've 3 still on, they've none."],
    [{ margin: -7, mine: left(0), theirs: left(0) }, "7 behind. Nobody left to play."], // one-home-ok: pins the exact words a manager reads
    [{ margin: 3, mine: left(2), theirs: null }, "3 ahead. You've 2 to play."],
    [{ margin: 3, mine: left(0, 6), theirs: null }, "3 ahead. You've 6 still on."],
    [{ margin: 3, mine: left(0), theirs: null }, "3 ahead. Nobody left to play."], // one-home-ok: pins the exact words a manager reads
  ])("S10.34: says %o in words", (need, words) => {
    expect(needWords(need)).toBe(words);
  });

  it("S10.34: gives his margin and who each side has still to play, counted as the names' own counts are, and takes that count off them", async () => {
    // A live man and a finished one aren't to play, nor is the bench.
    const team = teamSide("Team 1", men(2, [{ status: playing(60) }, { status: finished }]), men(3), 30.2);
    const head = await openHead(team, teamSide("Team 2", men(4), [], 37.3));
    expect(within(head).getByText(needWords({ margin: -7.1, mine: left(2), theirs: left(4) }))).toBeTruthy();
    expect(head.textContent).toContain(`${standingWords.played(1)}, ${standingWords.live(1)}`);
    for (const count of [2, 4]) expect(head.textContent).not.toContain(`, ${standingWords.toPlay(count)}`);
  });

  it("S10.34: with nobody left to kick off, counts the men still on by the score and not under the names", async () => {
    const on = (count: number) => Array.from({ length: count }, () => ({ status: playing(60) }));
    const head = await openHead(teamSide("Team 1", men(0, on(4)), [], 48), teamSide("Team 2", men(0, [...on(9), { status: finished }]), [], 20));
    expect(within(head).getByText(needWords({ margin: 28, mine: left(0, 4), theirs: left(0, 9) }))).toBeTruthy();
    for (const count of [4, 9]) expect(head.textContent).not.toContain(standingWords.live(count));
    expect(head.textContent).toContain(standingWords.played(1));
  });

  it("S10.34: reads from his side when his team is listed second", async () => {
    const head = await openHead(teamSide("Team 2", men(4), [], 37), teamSide("Team 1", men(2), [], 30));
    expect(within(head).getByText(needWords({ margin: -7, mine: left(2), theirs: left(4) }))).toBeTruthy();
  });

  it("S10.34: against League average, only his own side's count shows", async () => {
    const head = await openHead(teamSide("Team 1", men(2), [], 30), { kind: LEAGUE_AVERAGE, points: 27, provisional: true });
    expect(within(head).getByText(needWords({ margin: 3, mine: left(2), theirs: null }))).toBeTruthy();
  });

  it("S10.34: goes once the gameweek is final, and is never in a matchup that isn't his", async () => {
    const over = [{ status: finished }];
    const final = await openHead(teamSide("Team 1", men(0, over), [], 30, false), teamSide("Team 2", men(0, over), [], 37, false));
    expect(final.textContent).not.toMatch(/behind|ahead|Level/);
    expect(final.textContent).toContain(standingWords.toPlay(0));
    cleanup();
    const others = await openHead(teamSide("Team 3", men(2), [], 30), teamSide("Team 2", men(4), [], 37));
    expect(others.textContent).not.toMatch(/behind|ahead|Level/);
  });
});
