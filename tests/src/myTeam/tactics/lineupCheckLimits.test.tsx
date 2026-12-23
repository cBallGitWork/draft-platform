// What stops the eleven standing, said in the Tactics tab's toolbar row for as long as it is true: a
// man short, no keeper, and an area a league's changed limits on the pitch leave outside them (S03.10,
// S03.11), for the manager to fix before the deadline (Craig, 2 Dec 2026, on #2788).

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GOALKEEPER_AREA } from "../../../../convex/lineup/pitch";
import { FIRST_RULES } from "../../../../convex/rules/firstRules";
import { standingIssue } from "../../../../src/myTeam/tactics/standing";
import { areaLimitLineWords, selectionTableLabel, standingLineWords, startingWords } from "../../../../src/myTeam/tactics/words";
import { IN_A_442, openTacticsTab } from "../../../support/src/tacticsScreen.harness";

const { squad, lineup } = IN_A_442.tactics;
const limited = (areaLimits: typeof FIRST_RULES.areaLimits) => ({ tactics: { ...IN_A_442.tactics, areaLimits } });
const starting = (starters: typeof lineup.starters) => ({ tactics: { ...IN_A_442.tactics, lineup: { ...lineup, starters } } });
const outfielders = lineup.starters.filter(({ area }) => area !== GOALKEEPER_AREA);
const opened = () => screen.findByRole("table", { name: selectionTableLabel });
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

  it("says a line-up is a man short with no keeper, and counts who starts", async () => {
    openTacticsTab(starting(outfielders));
    await opened();

    expect(alertSays("A man short, no keeper")).toBe(true);
    expect(screen.getByText(startingWords(10))).toBeTruthy();
  });
});

describe("what stops an eleven standing", () => {
  const members = new Map(squad.map((member) => [member.playerCode, member]));
  const issueOf = (starters: typeof lineup.starters) => standingIssue({ ...lineup, starters }, members, FIRST_RULES.areaLimits);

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

  it("ends the men's line before an area's", () => {
    const line = areaLimitLineWords("attack", 2, { minimum: 0, maximum: 1 });
    expect(standingLineWords({ short: 0, noKeeper: true, areas: [line] })).toBe(`No keeper. ${line}`);
  });
});
