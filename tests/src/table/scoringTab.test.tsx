// The Table page's Scoring tab (spec/12 S12.19; docs/design/approved/table, 1440-scoring.png): every
// stat by area, the picked one's points and the set in force, read only, for every manager in either
// format, on its own address.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { GOALS } from "../../../convex/scoring/statKeys";
import { DAY_MS, WEEK_MS } from "../../../convex/shared/time";
import { TABLE_PATH } from "../../../src/frame/menu";
import { PATCH_NOTES_PATH } from "../../../src/patches/paths";
import type { VersionNotes } from "../../../src/patches/seam";
import type { Scoring } from "../../../src/scoring/editing";
import type { ScoringVersion } from "../../../src/scoring/seam";
import { leagueTableOf } from "../../../src/table/drawnTable";
import { tableTabLink } from "../../../src/table/paths";
import {
  changedWords,
  classicScoringColumns,
  classicSetWords,
  loadingWords,
  minutesNeededWords,
  noVersionsWords,
  patchNotesLinkWords,
  SCORING_TAB_TITLE,
  scoresByLineWords,
  scoresByPositionWords,
  scoringColumns,
  scoringRowWords,
  THIS_SET_TITLE,
} from "../../../src/scoring/words";
import { FIXTURES_TITLE, tableTabsLabel, tableTabWords } from "../../../src/table/words";
import { statColumns } from "../../../src/shared/words";
import { dateWords, gameweekWords } from "../../../src/shared/when/words";
import { nextGameweekLabel } from "../../../src/shared/controls/words";
import { expectColumnHeads } from "../../support/src/columnHeads";
import { ADMINS_VIEW } from "../../support/src/scoring.harness";
import { commissioner, manager, openApp } from "../../support/src/shell.harness";

const SCORING_ADDRESS = `${TABLE_PATH}?tab=${tableTabLink("scoring").search.tab}`;
const region = (name: string) => within(screen.getByRole("region", { name }));
const tabNames = () => within(screen.getByRole("group", { name: tableTabsLabel })).getAllByRole("button").map((tab) => tab.textContent);
/** The picked stat's panel, as label and points. */
const lines = (name: string) => region(name).getAllByRole("term").map((term) => [term.textContent, term.nextElementSibling!.textContent]);

const CLEAN_SHEETS = statColumns.cleanSheets.long;
const CHANGE = "Penalties missed: 1 → −1";
const YESTERDAY = Date.now() - DAY_MS;
const FIX = { name: "26_27.1", kind: "fix", announcedAt: YESTERDAY, takesEffectAt: YESTERDAY } as const;
const PATCH = { name: "26_27.2", kind: "patch", announcedAt: YESTERDAY, takesEffectAt: Date.now() + WEEK_MS } as const;
const setVersions: ScoringVersion[] = [
  { ...FIX, id: "one" as Id<"siteScoring">, fromGameweek: 9 },
  { ...PATCH, id: "two" as Id<"siteScoring">, fromGameweek: 11 },
];
const notesOf = (changes: string[]): VersionNotes[] => [{ ...PATCH, changes: ["Assists: 3 → 4"] }, { ...FIX, changes }];

describe("S12.19 the Scoring tab", () => {
  it.each([
    ["a manager", manager],
    ["a commissioner", commissioner],
  ])("%s opens it from the tabs, on its own address, with nothing to edit", async (_, session) => {
    const app = openApp(TABLE_PATH, session);
    await userEvent.click(await screen.findByRole("button", { name: tableTabWords.scoring }));
    expect(tabNames()).toEqual([tableTabWords.league, tableTabWords.scoring]);
    expect(screen.getByRole("button", { name: tableTabWords.scoring }).getAttribute("aria-pressed")).toBe("true");
    expect(app.path()).toBe(TABLE_PATH);
    expectColumnHeads(region(SCORING_TAB_TITLE).getByRole("table"), Object.values(scoringColumns));
    for (const role of ["textbox", "spinbutton", "combobox"]) expect(screen.queryByRole(role)).toBeNull();
    // The table and the matchups are put away under it.
    expect(screen.queryByRole("region", { name: FIXTURES_TITLE })).toBeNull();
  });

  it("opens on it from its address", async () => {
    openApp(SCORING_ADDRESS, manager);
    expect(await screen.findByRole("region", { name: SCORING_TAB_TITLE })).toBeTruthy();
  });

  it("opens on League for a tab it doesn't have", async () => {
    openApp(`${TABLE_PATH}?tab=trophies`, manager);
    expect((await screen.findByRole("button", { name: tableTabWords.league })).getAttribute("aria-pressed")).toBe("true");
  });

  it("is a total-points league's too, beside League", async () => {
    openApp(SCORING_ADDRESS, manager, { table: { leagueTable: leagueTableOf(["Ann's", "Bob's"], { format: "totalPoints" }) } });
    expect(await screen.findByRole("region", { name: SCORING_TAB_TITLE })).toBeTruthy();
    expect(tabNames()).toEqual([tableTabWords.league, tableTabWords.scoring]);
  });

  it("keeps the matchups on their gameweek while it is open", async () => {
    openApp(TABLE_PATH, manager, { table: { leagueTable: leagueTableOf(["Ann's", "Bob's"], { gameweeks: [1, 2, 3] }) } });
    await userEvent.click(await screen.findByRole("button", { name: nextGameweekLabel }));
    await userEvent.click(screen.getByRole("button", { name: tableTabWords.scoring }));
    await userEvent.click(screen.getByRole("button", { name: tableTabWords.league }));
    expect(screen.getByRole("heading", { level: 3, name: gameweekWords(2) })).toBeTruthy();
  });

  it("says so while it loads", async () => {
    openApp(SCORING_ADDRESS, manager, { scoring: { loading: true } });
    expect(await screen.findByText(loadingWords)).toBeTruthy();
  });

  it("opens on the first stat, and a press or a tap on another shows its points by area and what it needs", async () => {
    openApp(SCORING_ADDRESS, manager);
    const goals = await screen.findByRole("button", { name: "Goals" });
    expect(goals.getAttribute("aria-pressed")).toBe("true");
    expect(region("Goals").getByText(scoresByPositionWords)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: CLEAN_SHEETS }));
    expect(goals.getAttribute("aria-pressed")).toBe("false");
    expect(lines(CLEAN_SHEETS)).toHaveLength(6);
    expect(region(CLEAN_SHEETS).getByText(minutesNeededWords([60]))).toBeTruthy();

    const saves = scoringRowWords("Saves", { kind: "every", every: 3 });
    await userEvent.click(within(screen.getByRole("button", { name: saves }).closest("tr")!).getAllByRole("cell")[0]);
    expect(screen.getByRole("region", { name: saves })).toBeTruthy();
  });

  it("shows an area's positions apart where they score differently", async () => {
    const rules = FIRST_SCORING.rules.map((rule) =>
      rule.stat === GOALS ? { ...rule, values: { byPosition: { GK: 10, FB: 6, CB: 6, WB: 6, CDM: 5, WM: 5, CM: 5, W: 5, CAM: 5, ST: 4 } } } : rule,
    );
    openApp(SCORING_ADDRESS, manager, { scoring: { view: { ...ADMINS_VIEW, inForce: { ...FIRST_SCORING, rules } as Scoring } } });
    expect(await screen.findByRole("cell", { name: "6 or 5" })).toBeTruthy();
    expect(lines("Goals")).toHaveLength(7);
  });

  it("names the set in force, not one to come: when it was announced, from when, and what it changed", async () => {
    openApp(SCORING_ADDRESS, manager, { scoring: { view: { ...ADMINS_VIEW, versions: setVersions } }, patches: { notes: notesOf([CHANGE, "Assists: 2 → 3"]) } });
    await screen.findByRole("region", { name: THIS_SET_TITLE });
    expect(lines(THIS_SET_TITLE).map(([, value]) => value)).toEqual([dateWords(FIX.announcedAt), "GW9", changedWords(CHANGE, 1)]);
    // Its stored name stays off a manager's screen (Craig, 18 Nov 2026).
    expect(screen.queryByText(new RegExp(FIX.name))).toBeNull();
    expect(region(THIS_SET_TITLE).getByRole("link", { name: patchNotesLinkWords }).getAttribute("href")).toBe(PATCH_NOTES_PATH);
  });

  it("S22.13 S22.19 in a classic league lists classic's own set by its five positions, defcon too, and names no site version", async () => {
    const classic = { ...leagueTableOf(["Ann's", "Bob's"]), classic: true as const };
    openApp(SCORING_ADDRESS, manager, { table: { leagueTable: classic }, scoring: { view: { ...ADMINS_VIEW, versions: setVersions } }, patches: { notes: notesOf([CHANGE]) } });
    const table = within(await screen.findByRole("region", { name: SCORING_TAB_TITLE })).getByRole("table");
    expectColumnHeads(table, Object.values(classicScoringColumns));
    const cellsOf = (name: string) => within(within(table).getByRole("button", { name }).closest("tr")!).getAllByRole("cell").map((cell) => cell.textContent);
    // GK, DEF, CM, AM, FWD.
    expect(cellsOf("Goals")).toEqual(["5", "5", "5", "5", "4"]);
    expect(cellsOf(scoringRowWords("Defender stat", { kind: "every", every: 4 }))[1]).toBe("1");
    expect(cellsOf(scoringRowWords("Saves", { kind: "every", every: 2 }))[0]).toBe("1");
    expect(region("Goals").getByText(scoresByLineWords)).toBeTruthy();
    expect(region(THIS_SET_TITLE).getByText(classicSetWords)).toBeTruthy();
    expect(region(THIS_SET_TITLE).queryByText(changedWords(CHANGE, 0))).toBeNull();
    expect(region(THIS_SET_TITLE).queryAllByRole("term")).toEqual([]);
  });

  it("says there have been no changes before the first", async () => {
    openApp(SCORING_ADDRESS, manager);
    expect(await screen.findByText(noVersionsWords)).toBeTruthy();
  });
});
