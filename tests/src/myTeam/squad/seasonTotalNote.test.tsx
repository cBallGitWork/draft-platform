// My team's Squad tab says its season total leaves out role points (S12.52, #3830): on the Pts
// head's hover and by the total in his season panel. The total itself is the card's and Scouting's
// (S12.34), and the other screens sharing the head keep their words.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  lastWords,
  openPanelLabel,
  panelRows,
  seasonNoteWords,
  seasonWords,
  squadColumns,
  withoutRolePointsWords,
} from "../../../../src/myTeam/squad/words";
import { seasonPointsHead } from "../../../../src/shared/words";
import { columnHeadIn } from "../../../support/src/columnHeads";
import { openSquad, SAKA, squadOf } from "../../../support/src/squadTab.harness";

describe("the season total's note", () => {
  it("S12.52: Pts' hover says his season total leaves out role points, on My team only", async () => {
    openSquad({ squad: squadOf([SAKA]) });
    await screen.findByRole("table");
    const title = columnHeadIn(screen.getByRole("table"), squadColumns.season).getAttribute("title");
    expect(title).toBe(`${seasonPointsHead.long}, ${withoutRolePointsWords}`);
    expect(seasonPointsHead.long).not.toContain(withoutRolePointsWords);
  });

  it("S12.52: his season panel says it by the total, which stays the same", async () => {
    openSquad({ squad: squadOf([{ ...SAKA, rolePoints: 3 }]) });
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: openPanelLabel("Saka") }));
    const panel = screen.getByRole("region", { name: "Saka" });
    const points = within(panel).getByText(panelRows.points, { selector: "dt" }).nextElementSibling!.textContent;
    expect(points).toBe(`${seasonWords} 42 ${seasonNoteWords} ${lastWords} 7`);
  });
});
