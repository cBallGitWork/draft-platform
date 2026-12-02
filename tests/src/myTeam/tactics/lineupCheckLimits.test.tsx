// A saved line-up that a league's changed limits on the pitch leave outside them (S03.10, S03.11):
// the Tactics tab's Line-up check flags each area outside its limit, for the manager to fix before
// the deadline (Craig, 2 Dec 2026, on #2788).

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FIRST_RULES } from "../../../../convex/rules/firstRules";
import { LINEUP_CHECK_TITLE, nothingToCheckWords } from "../../../../src/myTeam/tactics/words";
import { IN_A_442, openTacticsTab } from "../../../support/src/tacticsScreen.harness";

const limited = (areaLimits: typeof FIRST_RULES.areaLimits) => ({ tactics: { ...IN_A_442.tactics, areaLimits } });
const lineupCheck = async () => (await screen.findByRole("heading", { name: LINEUP_CHECK_TITLE })).closest("section")!;

describe("the Line-up check, under the gameweek's limits on the pitch", () => {
  it("S03.11: flags each area a saved line-up starts more or fewer in than the league now allows", async () => {
    openTacticsTab(limited({ ...FIRST_RULES.areaLimits, defence: { minimum: 5, maximum: 6 }, attack: { minimum: 0, maximum: 1 } }));

    expect(within(await lineupCheck()).getAllByRole("listitem").map((line) => line.textContent)).toEqual([
      "Defence: 4 starting, the league's fewest is 5",
      "Attack: 2 starting, the league's most is 1",
    ]);
  });

  it("S03.10: flags nothing while every area is inside its limits", async () => {
    openTacticsTab(limited(FIRST_RULES.areaLimits));

    expect(within(await lineupCheck()).getByText(nothingToCheckWords)).toBeTruthy();
  });
});
