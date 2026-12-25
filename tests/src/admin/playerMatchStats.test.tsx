// The picked man's stats beside his match on the Matches tab (#3881, part of #2194; spec/07 S07.13,
// S07.16, S07.17, S07.19; docs/design/approved/admin-matches/1440.png and 1440-newer.png).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ASSISTS, GOALS, MINUTES_STAT, RED_CARDS, SAVES, YELLOW_CARDS } from "../../../convex/stats/matchRecords";
import { anotherStatWords, saveStatsWords, statColumns, takeLabel, yoursLabel } from "../../../src/admin/matchesTab/words";
import { ADMIN_MATCHES_PATH } from "../../../src/admin/paths";
import { statColumns as sharedStatColumns } from "../../../src/shared/words";
import type { GameweekMatch, PlayedMatch, PlayerMatchStats } from "../../../src/admin/seam";
import { admin, openApp } from "../../support/src/shell.harness";

const FULHAM_BURNLEY: GameweekMatch = { fixtureCode: 141, match: "Fulham v Burnley", kickoff: Date.parse("2026-12-06T15:00:00Z"), score: null, move: null };
const FOSTER = 21;
const YELLOWS = sharedStatColumns.yellowCards.long;
const REDS = sharedStatColumns.redCards.long;
/** Fulham v Burnley, Foster the one man shown: Sportmonks sent nothing for him. */
const fulhamBurnley = (locked: boolean): PlayedMatch => ({
  state: locked ? "locked" : "provisional",
  locksAt: null,
  goals: [],
  sides: [
    { clubCode: 1, name: "Fulham", marks: { noStats: 0, newer: 0 }, men: [] },
    {
      clubCode: 2,
      name: "Burnley",
      marks: { noStats: 1, newer: 0 },
      men: [{ playerCode: FOSTER, name: "Lyle Foster", position: "ST", started: true, minutes: 78, goals: 1, assists: null, sources: { minutes: "workedOut", goals: "workedOut", assists: "sportmonks" }, noStats: true, newer: false }],
    },
  ],
});
const row = (stat: string, given: Partial<PlayerMatchStats["stats"][number]>) => ({ stat, sportmonks: null, workedOut: null, yours: null, newer: false, ...given });
/** Full time worked out Foster's figures: Sportmonks sent nothing (1440.png). */
const WORKED_OUT: PlayerMatchStats = { locked: false, stats: [row(MINUTES_STAT, { workedOut: 78 }), row(GOALS, { workedOut: 1 }), row(SAVES, {})] };
/** Sportmonks has since sent 79 minutes and no yellow; the admin had typed 78 and 1 (1440-newer.png). */
const NEWER: PlayerMatchStats = {
  locked: false,
  stats: [row(MINUTES_STAT, { sportmonks: 79, yours: 78, newer: true }), row(ASSISTS, { sportmonks: 0 }), row(YELLOW_CARDS, { sportmonks: 0, yours: 1, newer: true })],
};

function openStats(figures: PlayerMatchStats, locked = false) {
  return openApp(ADMIN_MATCHES_PATH, admin, {
    admin: { gameweekMatches: [FULHAM_BURNLEY], playedMatches: { [FULHAM_BURNLEY.fixtureCode]: fulhamBurnley(locked) }, playerMatchStats: { [FOSTER]: { ...figures, locked } } },
  }).admin;
}
const statsPanel = async () => within(await screen.findByRole("region", { name: "Lyle Foster" }));

describe("a man's stats on the Matches tab", () => {
  it("S07.16: opens the marked man's worked-out figures with empty boxes, his goals set on the goal, Save muted", async () => {
    openStats(WORKED_OUT);
    const panel = await statsPanel();
    expect(panel.getByRole("columnheader", { name: new RegExp(`^${statColumns(true).figure.short}`) })).toBeTruthy();
    expect(panel.getByRole("rowheader", { name: "Minutes" }).nextElementSibling?.className).toContain("text-derived");
    expect((panel.getByRole("spinbutton", { name: yoursLabel("Minutes") }) as HTMLInputElement).value).toBe("");
    expect(panel.queryByRole("rowheader", { name: "Goals scored" })).toBeNull();
    expect((panel.getByRole("button", { name: saveStatsWords }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("S07.17: a typed figure is saved as his, and an emptied box clears his", async () => {
    const seam = openStats(NEWER);
    const panel = await statsPanel();
    await userEvent.type(panel.getByRole("spinbutton", { name: yoursLabel("Assists") }), "2");
    await userEvent.clear(panel.getByRole("spinbutton", { name: yoursLabel(YELLOWS) }));
    await userEvent.click(panel.getByRole("button", { name: saveStatsWords }));
    expect(seam.setMatchStat).toHaveBeenCalledWith(FULHAM_BURNLEY.fixtureCode, FOSTER, ASSISTS, 2);
    expect(seam.clearMatchStat).toHaveBeenCalledWith(FULHAM_BURNLEY.fixtureCode, FOSTER, YELLOW_CARDS);
    expect(seam.setMatchStat).toHaveBeenCalledTimes(1);
  });

  it("S07.17: Take 79 takes Sportmonks' figure in one press, clearing his", async () => {
    const seam = openStats(NEWER);
    const panel = await statsPanel();
    expect(panel.getByRole("columnheader", { name: new RegExp(`^${statColumns(false).figure.short}`) })).toBeTruthy();
    await userEvent.click(panel.getByRole("button", { name: takeLabel(79, "Minutes") }));
    expect(seam.clearMatchStat).toHaveBeenCalledWith(FULHAM_BURNLEY.fixtureCode, FOSTER, MINUTES_STAT);
    expect(seam.setMatchStat).not.toHaveBeenCalled();
  });

  it("S07.13: Another stat adds a row for him to type, and never offers a stat set on the goal", async () => {
    const seam = openStats(WORKED_OUT);
    const panel = await statsPanel();
    const another = panel.getByRole("combobox", { name: anotherStatWords });
    expect(within(another).queryByRole("option", { name: "Goals scored" })).toBeNull();
    await userEvent.selectOptions(another, REDS);
    await userEvent.type(panel.getByRole("spinbutton", { name: yoursLabel(REDS) }), "1");
    await userEvent.click(panel.getByRole("button", { name: saveStatsWords }));
    expect(seam.setMatchStat).toHaveBeenCalledWith(FULHAM_BURNLEY.fixtureCode, FOSTER, RED_CARDS, 1);
  });

  it("S07.19: once the match locks the panel only shows his figures", async () => {
    openStats(NEWER, true);
    const panel = await statsPanel();
    expect(panel.getByRole("rowheader", { name: YELLOWS }).parentElement?.textContent).toBe(`${YELLOWS}01`);
    expect(panel.queryByRole("spinbutton")).toBeNull();
    expect(panel.queryByRole("button")).toBeNull();
    expect(panel.queryByRole("combobox")).toBeNull();
  });
});
