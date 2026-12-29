// What stops the eleven standing, said in the Tactics tab's toolbar row for as long as it is true: a
// man short, no keeper, and an area a league's changed limits on the pitch leave outside them (S03.10,
// S03.11), for the manager to fix before the deadline (Craig, 2 Dec 2026, on #2788).

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GOALKEEPER_AREA } from "../../../../convex/lineup/pitch";
import { lineupProblems, NOT_CLASSIC } from "../../../../convex/lineup/lineup";
import { problemWords } from "../../../../convex/lineup/lineupWords";
import { FIRST_RULES } from "../../../../convex/rules/firstRules";
import { refusalBesides, standingIssue } from "../../../../src/myTeam/tactics/standing";
import { areaLimitLineWords, selectionTableLabel, standingLineWords, startingWords } from "../../../../src/myTeam/tactics/words";
import { IN_A_442, openTacticsTab, swap } from "../../../support/src/tacticsScreen.harness";

const { squad, lineup } = IN_A_442.tactics;
const limited = (areaLimits: typeof FIRST_RULES.areaLimits) => ({ tactics: { ...IN_A_442.tactics, areaLimits } });
/** The 4-4-2 with only `starters` on the pitch, the rest moved to the bench. */
const benchedBut = (starters: typeof lineup.starters) => ({
  ...lineup,
  starters,
  bench: lineup.starters.filter((starter) => !starters.includes(starter)).map(({ playerCode }) => playerCode),
});
const starting = (starters: typeof lineup.starters) => ({ tactics: { ...IN_A_442.tactics, lineup: benchedBut(starters) } });
const outfielders = lineup.starters.filter(({ area }) => area !== GOALKEEPER_AREA);
const opened = () => screen.findByRole("table", { name: selectionTableLabel });
const SHORT = "A man short, no keeper";
/** The save's own refusal of these starters, as the server words it (convex/lineup/lineups.ts). */
const refusedAs = (starters: typeof lineup.starters) =>
  lineupProblems(benchedBut(starters), new Map(squad.map(({ playerCode, positions }) => [playerCode, positions])), { areaLimits: FIRST_RULES.areaLimits, mode: NOT_CLASSIC })
    .map((problem) => problemWords(problem, String))
    .join(" ");
/** What the toolbar's alert says: it is read out as it changes. */
const alertSays = (words: string) => screen.getAllByRole("status").some((line) => line.textContent === words);

describe("the toolbar's alert, under the gameweek's fewest and most starting", () => {
  it("S03.11: flags each area a saved line-up starts more or fewer in than the league now allows", async () => {
    const defence = { minimum: 5, maximum: 6 };
    const attack = { minimum: 0, maximum: 1 };
    openTacticsTab(limited({ ...FIRST_RULES.areaLimits, defence, attack }));
    await opened();

    // The 4-4-2 starts four in defence and two in attack.
    expect(alertSays(`${areaLimitLineWords("defence", 4, defence)} ${areaLimitLineWords("attack", 2, attack)}`)).toBe(true);
  });

  it("S03.10: flags nothing while every area is inside its limits", async () => {
    openTacticsTab(limited(FIRST_RULES.areaLimits));
    await opened();

    expect(screen.queryAllByRole("status").filter((line) => /starting|short|keeper/i.test(line.textContent ?? ""))).toEqual([]);
    expect(screen.queryByText(startingWords(lineup.starters.length))).toBeNull();
  });

  it("says a line-up is a man short with no keeper, and counts who starts", async () => { // one-home-ok: a test's name, not the screen's words
    openTacticsTab(starting(outfielders));
    await opened();

    expect(alertSays(SHORT)).toBe(true);
    expect(screen.getByText(startingWords(10))).toBeTruthy();
  });

  it("says a short line-up once, though the save refuses it for the same", async () => {
    const app = openTacticsTab({ ...starting(outfielders), saveAnswer: refusedAs(outfielders) });
    await opened();
    const [one, other] = outfielders.filter(({ area }) => area === "midfield").map(({ playerCode }) => squad.find((each) => each.playerCode === playerCode)!);
    await swap(one, other);

    expect(app.myTeam.lineupChanges.save).toHaveBeenCalledOnce();
    expect(alertSays(SHORT)).toBe(true);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("what stops an eleven standing", () => {
  const members = new Map(squad.map((member) => [member.playerCode, member]));
  const issueOf = (starters: typeof lineup.starters) => standingIssue(benchedBut(starters), members, FIRST_RULES.areaLimits);

  it("is nothing for eleven inside the league's limits", () => {
    expect(issueOf(lineup.starters)).toBeNull();
  });

  it("is two men short for nine", () => {
    // One gone from midfield and one from defence: each area still inside its limits.
    const nine = lineup.starters.filter((starter) => starter !== lineup.starters.find(({ area }) => area === "midfield") && starter !== lineup.starters.find(({ area }) => area === "defence"));
    expect(issueOf(nine)).toBe("Two men short");
  });

  it("never says a missing keeper twice, as an area under its fewest too", () => {
    expect(issueOf(outfielders)).toBe("A man short, no keeper");
  });

  it("S05.49 S05.94 is nothing for a keeper's slot nobody left in the squad can fill", () => {
    const noKeeper = new Map([...members].filter(([, { positions }]) => !positions.includes("GK")));
    expect(standingIssue({ ...lineup, starters: outfielders, bench: [] }, noKeeper, FIRST_RULES.areaLimits)).toBeNull();
  });

  it("S05.94 says no keeper once a keeper is on the bench to fill the slot saved empty", () => {
    expect(standingIssue(benchedBut(outfielders), members, FIRST_RULES.areaLimits)).toBe(SHORT);
  });

  it("ends the men's line before an area's", () => {
    const line = areaLimitLineWords("attack", 2, { minimum: 0, maximum: 1 });
    expect(standingLineWords({ short: 0, noKeeper: true, areas: [line] })).toBe(`No keeper. ${line}`);
  });

  it("leaves out of a refusal what it says itself, and keeps the rest", () => {
    const short = benchedBut(outfielders);
    const besides = (refusal: string | null) => refusalBesides(refusal, short, members, FIRST_RULES.areaLimits);
    const other = "Player 2 isn't in your squad.";
    expect(refusedAs(outfielders)).toContain("This one starts 10.");
    expect(besides(refusedAs(outfielders))).toBeNull();
    expect(besides(`${refusedAs(outfielders)} ${other}`)).toBe(other);
    expect(besides(null)).toBeNull();
  });
});
