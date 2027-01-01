// What each side's tactics earned and who each sub came on for, on the matchup (spec/10 S10.28,
// S10.29; the third playtest, #5069): one Tactics figure a side under its standing, already in its
// score, over the men and matches that count; and a sub's "On for Scott", and the man he replaced's
// "Saka came on", on his tile, his Stats row and at the top of his breakdown, in words as well as
// the orange edge.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { MatchBreakdown } from "../../../convex/matchup/matchupShape";
import { gameModeOf } from "../../../convex/rules/gameMode";
import { LEAGUE_AVERAGE } from "../../../convex/table/roundRobin";
import { autoSubWords, closeBreakdownLabel, figureWords, SCORE_LABEL, statsTableLabel, STATS_TITLE, tacticsInScoreWords, tacticsWords } from "../../../src/matchup/words";
import { finished, headToHead, slot, subbed, teamSide } from "../../support/src/matchup.harness";
import { openMatchup, tileOf } from "../../support/src/matchupScreen.harness";

/** One match worth `rolePoints` from his role and `instructionPoints` from one instruction, counted
 *  unless `rest` says. */
const match = (rolePoints: number, instructionPoints = 0, rest: Partial<MatchBreakdown> = {}): MatchBreakdown => ({
  fixtureCode: 1,
  kickoff: null,
  home: "ARS",
  away: "CHE",
  homeName: "Arsenal",
  awayName: "Chelsea",
  score: null,
  points: 2 + rolePoints + instructionPoints,
  minutes: 90,
  counted: true,
  categories: [],
  role: { name: "Poacher", points: rolePoints, sides: [] },
  instructions: instructionPoints === 0 ? [] : [{ name: "Press high", points: instructionPoints, sides: [] }],
  override: null,
  ...rest,
});
const scoredMan =(name: string, breakdown: MatchBreakdown[], rest: Parameters<typeof slot>[1] = {}) =>
  slot(name, { status: finished, points: breakdown.reduce((sum, { points }) => sum + (points ?? 0), 0), breakdown, ...rest });

const opponent = teamSide("Team 2", [slot("Beto", { area: "attack" })], []);
const openHead = async (team: ReturnType<typeof teamSide>, rest = {}) => {
  openMatchup({ matchup: { ...headToHead({ kind: "scored", team, opponent }), ...rest } });
  return screen.findByRole("region", { name: SCORE_LABEL });
};
/** The Tactics figure under a team's name, if any. */
const tacticsIn = (head: HTMLElement) => within(head).queryAllByText(/^Tactics /).map((each) => ({ words: each.textContent, hover: each.getAttribute("title") }));

describe("the matchup's Tactics figure", () => {
  it("S10.28: adds up a side's roles worth +3 and -1 and an instruction worth -4 to Tactics -2, already in the score, which it leaves alone", async () => {
    const team = teamSide("Team 1", [scoredMan("Havertz", [match(3)], { area: "attack" }), scoredMan("Rice", [match(-1, -4)])], [], 18);
    const head = await openHead(team);
    expect(tacticsIn(head)).toEqual([{ words: tacticsWords(-2), hover: tacticsInScoreWords }]);
    expect(within(head).getAllByText(figureWords(18)).length).toBeGreaterThan(0);
  });

  it("S10.28: leaves out a benched man's role, a greyed match's and an overridden match's, and takes in a sub who came on", async () => {
    const team = teamSide(
      "Team 1",
      [
        scoredMan("Havertz", [match(3), match(5, -2, { counted: false })], { area: "attack" }),
        scoredMan("Rice", [match(0, 0, { role: undefined, instructions: undefined, override: { points: 10, reason: "Stats were wrong" } })]),
        scoredMan("Saka", [], { points: 0, counts: false, autoSub: subbed("off", "Trossard") }),
      ],
      [scoredMan("Trossard", [match(2)], { autoSub: subbed("on", "Saka") }), scoredMan("Nwaneri", [match(4, -1)], { counts: false })],
    );
    const head = await openHead(team);
    expect(tacticsIn(head).map(({ words }) => words)).toEqual([tacticsWords(5)]);
  });

  it("S10.28: shows Tactics 0 once somebody has played, and nothing before then", async () => {
    const head = await openHead(teamSide("Team 1", [scoredMan("Havertz", [match(0)], { area: "attack" })], []));
    // Team 2's Beto is yet to play: no figure for them yet.
    expect(tacticsIn(head).map(({ words }) => words)).toEqual([tacticsWords(0)]);
  });

  it("S10.28: a classic league, with no roles or instructions, shows no figure", async () => {
    const team = teamSide("Team 1", [scoredMan("Havertz", [match(3)], { area: "attack" })], []);
    const classic = await openHead(team, { mode: gameModeOf({ format: "headToHead", classic: true }) });
    expect(tacticsIn(classic)).toEqual([]);
  });

  it("S10.28: against the average, only the team has a figure", async () => {
    const average = { kind: LEAGUE_AVERAGE, points: 0, provisional: true } as const;
    openMatchup({ matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [scoredMan("Havertz", [match(3)], { area: "attack" })], []), opponent: average }) });
    const head = await screen.findByRole("region", { name: SCORE_LABEL });
    expect(tacticsIn(head).map(({ words }) => words)).toEqual([tacticsWords(3)]);
  });
});

describe("who each sub came on for", () => {
  const rice = scoredMan("Rice", [match(1)], { autoSub: subbed("on", "Saka") });
  const saka = scoredMan("Saka", [], { points: 0, counts: false, autoSub: subbed("off", "Rice") });
  const subs = teamSide("Team 1", [scoredMan("Havertz", [match(0)], { area: "attack" }), saka], [rice]);

  it("S10.29: a sub's tile says who he came on for, and the man he replaced's says who came on, beside the orange edge", async () => {
    openMatchup({ matchup: headToHead({ kind: "scored", team: subs, opponent }) });
    const side = within(await screen.findByRole("region", { name: "Team 1" }));
    expect(within(side.getByRole("button", { name: tileOf("Rice") })).getByText(autoSubWords.on("Saka"))).toBeTruthy();
    expect(within(side.getByRole("button", { name: tileOf("Saka") })).getByText(autoSubWords.cameOn("Rice"))).toBeTruthy();
  });

  it("S10.29: each shows it in his Stats row and at the top of his breakdown", async () => {
    openMatchup({ matchup: headToHead({ kind: "scored", team: subs, opponent }) });
    await userEvent.click(await screen.findByRole("button", { name: STATS_TITLE }));
    const table = within(screen.getByRole("table", { name: statsTableLabel("Team 1") }));
    expect(table.getByText(autoSubWords.on("Saka"))).toBeTruthy();
    expect(table.getByText(autoSubWords.cameOn("Rice"))).toBeTruthy();
    const side = within(screen.getByRole("region", { name: "Team 1" }));
    await userEvent.click(side.getByRole("button", { name: tileOf("Rice") }));
    const breakdown = screen.getByRole("button", { name: closeBreakdownLabel }).closest("section")!;
    expect(within(breakdown).getAllByText(autoSubWords.on("Saka")).length).toBe(1);
  });

  it("S10.29: a sub who filled a slot saved empty says he came on, for nobody", async () => {
    const filler = scoredMan("Nwaneri", [match(0)], { autoSub: { kind: "on", playerCode: 1, playerName: null } });
    openMatchup({ matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [], [filler]), opponent }) });
    const side = within(await screen.findByRole("region", { name: "Team 1" }));
    expect(within(side.getByRole("button", { name: tileOf("Nwaneri") })).getByText(autoSubWords.on(null))).toBeTruthy();
  });
});
