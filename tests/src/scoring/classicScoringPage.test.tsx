// Player scoring in a classic league (spec/22 S22.27): classic's own set, read only, as the Table
// page's Scoring tab draws it; a normal league's page is the site's set as before.

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { leagueTableOf } from "../../../src/table/drawnTable";
import { classicScoringColumns, classicSetWords, readOnlyWords, SCORING_TAB_TITLE, SCORING_TITLE, scoringRowWords, THIS_SET_TITLE } from "../../../src/scoring/words";
import { statColumns } from "../../../src/shared/words";
import { expectColumnHeads } from "../../support/src/columnHeads";
import { SCORING_PAGE } from "../../support/src/scoringScreen.harness";
import { manager, openApp } from "../../support/src/shell.harness";

const CLASSIC = { ...leagueTableOf(["Ann's", "Bob's"]), classic: true as const };
const CLEAN_SHEET = scoringRowWords(statColumns.cleanSheets.long, { kind: "each" });

describe("S22.27 Player scoring in a classic league", () => {
  it("S22.27 shows classic's own set by line, clean sheets 4, 4, 2 and none up front, read only", async () => {
    openApp(SCORING_PAGE, manager, { table: { leagueTable: CLASSIC } });
    expect(await screen.findByRole("heading", { level: 1, name: SCORING_TITLE })).toBeTruthy();
    const table = within(await screen.findByRole("region", { name: SCORING_TAB_TITLE })).getByRole("table");
    expectColumnHeads(table, Object.values(classicScoringColumns));
    const cells = within(within(table).getByRole("button", { name: CLEAN_SHEET }).closest("tr")!).getAllByRole("cell").map((cell) => cell.textContent);
    // GK, DEF, CM, AM, FWD (spec/22 S22.13).
    expect(cells.slice(0, 3)).toEqual(["4", "4", "2"]);
    expect(cells.slice(3).some((cell) => /\d/.test(cell ?? ""))).toBe(false);
    expect(within(screen.getByRole("region", { name: THIS_SET_TITLE })).getByText(classicSetWords)).toBeTruthy();
    expect(screen.queryByText(readOnlyWords)).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("S22.27 a normal league's page still shows the site's set as before", async () => {
    openApp(SCORING_PAGE, manager);
    expect(await screen.findByText(readOnlyWords)).toBeTruthy();
    expect(screen.queryByText(classicSetWords)).toBeNull();
  });
});
