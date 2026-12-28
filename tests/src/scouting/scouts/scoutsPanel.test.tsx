// Scouting's Scouts panel (#375, spec/19 Scouts; Craig, 6 Nov 2026, answer 4; the approved Scouting
// picture): each of the team's three scouts out with the time left, back with a report in, or free,
// then the team's other reports; Read › opens one above the shortlist, where Scout him again sends a
// scout to him and Player card › opens his card. Someone who runs no team has no scouts.

import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HOUR_MS, DAY_MS, MINUTE_MS } from "../../../../convex/shared/time";
import { SCOUTING_PATH } from "../../../../src/frame/menu";
import { playerCardPath } from "../../../../src/playerCard/paths";
import type { MyScouts } from "../../../../src/scouting/scouts/seam";
import {
  backFromWords,
  closeReportLabel,
  playerLeftWords,
  earlierReportWords,
  freeScoutWords,
  outOnWords,
  readNamedLabel,
  reportInOnWords,
  reportTitle,
  reportsListLabel,
  scoutAgainWords,
  SCOUTS_TITLE,
  scoutsOutWords,
  writtenWords,
} from "../../../../src/scouting/scouts/words";
import { scoutingTabWords } from "../../../../src/scouting/words";
import type { ScoutsData } from "../../../support/src/scouts.harness";
import { league, manager, openApp } from "../../../support/src/shell.harness";

const PALMER = 4;
const WOOD = 7;
const SAKA = 9;
// The start of a minute, so the panel's minute clock (useMinute) reads it exactly.
const now = Date.UTC(2026, 10, 11, 9, 30);
const WOOD_REPORT = { playerCode: WOOD, name: "Wood", sentAt: now - 2 * DAY_MS, writtenAt: now - DAY_MS, text: "A natural target man." };
const SAKA_REPORT = { playerCode: SAKA, name: "Saka", sentAt: now - 9 * DAY_MS, writtenAt: now - 8 * DAY_MS, text: "Starts every week." };
const MINE: MyScouts = {
  scouts: 3,
  out: [{ playerCode: PALMER, name: "Palmer", sentAt: now - 10 * HOUR_MS, dueAt: now + 14 * HOUR_MS + 30 * MINUTE_MS }],
  reports: [WOOD_REPORT, SAKA_REPORT],
  left: [],
};

const openScouting = (scouts: ScoutsData, session = manager) => openApp(SCOUTING_PATH, session, { scouting: { scouts } });
const scoutsPanel = () => screen.findByRole("region", { name: SCOUTS_TITLE });

describe("the Scouts panel", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now, shouldAdvanceTime: true });
  });

  it("shows each scout: out with the time left, back with the newest report in, or free", async () => {
    const app = openScouting({ mine: MINE });
    const panel = await scoutsPanel();
    expect(panel.textContent).toContain(scoutsOutWords(1, 3));
    const rows = within(within(panel).getByRole("list", { name: SCOUTS_TITLE })).getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain(outOnWords("Palmer"));
    expect(rows[0].textContent).toContain("report in 14h 30m");
    expect(rows[1].textContent).toContain(reportInOnWords("Wood"));
    expect(rows[2].textContent).toContain(reportInOnWords("Saka"));
    expect(app.scouting.useMyScouts.mock.lastCall).toEqual([league.leagueId]);
  });

  it("counts a scout's time left down each minute, in minutes in his last hour", async () => {
    openScouting({ mine: { ...MINE, out: [{ ...MINE.out[0], dueAt: now + 34 * MINUTE_MS + 59_000 }] } });
    const [row] = within(await scoutsPanel()).getAllByRole("listitem");
    expect(row.textContent).toContain("report in 35m");
    await act(() => vi.advanceTimersByTimeAsync(MINUTE_MS));
    expect(row.textContent).toContain("report in 34m");
  });

  it("says a scout with nothing to do is free", async () => {
    openScouting({ mine: { scouts: 3, out: [], reports: [WOOD_REPORT], left: [] } });
    const rows = within(await scoutsPanel()).getAllByRole("listitem");
    expect(rows.map((row) => row.textContent?.includes(freeScoutWords))).toEqual([false, true, true]);
  });

  it("BG-220 (spec/19 Scouts): a scout back from a player who left the Premier League says so on his row, newest back first", async () => {
    const left = { playerCode: PALMER, name: "Palmer", sentAt: now - 3 * DAY_MS };
    openScouting({ mine: { scouts: 3, out: [], reports: [WOOD_REPORT, SAKA_REPORT], left: [left] } });
    const rows = within(within(await scoutsPanel()).getByRole("list", { name: SCOUTS_TITLE })).getAllByRole("listitem");
    expect(rows[0].textContent).toContain(reportInOnWords("Wood"));
    expect(rows[1].textContent).toContain(backFromWords("Palmer"));
    expect(rows[1].textContent).toContain(playerLeftWords);
    expect(rows[2].textContent).toContain(reportInOnWords("Saka"));
  });

  it("lists the team's earlier reports under the scouts", async () => {
    openScouting({ mine: { ...MINE, scouts: 2 } });
    const earlier = within(await scoutsPanel()).getByRole("list", { name: reportsListLabel });
    expect(within(earlier).getAllByRole("listitem").map((row) => row.textContent)).toEqual([expect.stringContaining(earlierReportWords("Saka", SAKA_REPORT.writtenAt))]);
  });

  it("Read › opens the report, dated, with Scout him again and his card; ✕ closes it", async () => {
    const app = openScouting({ mine: MINE });
    await userEvent.click(within(await scoutsPanel()).getByRole("button", { name: readNamedLabel("Wood", WOOD_REPORT.writtenAt) }));
    const report = screen.getByRole("region", { name: reportTitle("Wood") });
    expect(report.textContent).toContain(writtenWords(WOOD_REPORT.writtenAt));
    expect(report.textContent).toContain(WOOD_REPORT.text);

    await userEvent.click(within(report).getByRole("button", { name: scoutAgainWords }));
    expect(app.scouting.sendScout).toHaveBeenCalledWith(league.leagueId, WOOD);

    await userEvent.click(within(report).getByRole("button", { name: closeReportLabel }));
    expect(screen.queryByRole("region", { name: reportTitle("Wood") })).toBeNull();
  });

  it("S16.10: a report letter's link opens Scouting on that report (#4137)", async () => {
    openApp(`${SCOUTING_PATH}?report=${SAKA_REPORT.writtenAt}`, manager, { scouting: { scouts: { mine: MINE } } });
    const report = await screen.findByRole("region", { name: reportTitle("Saka") });
    expect(report.textContent).toContain(SAKA_REPORT.text);
  });

  it("Read › on the Leaders tab opens the report on Players, and Escape closes it", async () => {
    openScouting({ mine: MINE });
    await userEvent.click(await screen.findByRole("button", { name: scoutingTabWords.statRace }));
    await userEvent.click(within(await scoutsPanel()).getByRole("button", { name: readNamedLabel("Wood", WOOD_REPORT.writtenAt) }));
    expect(screen.getByRole("region", { name: reportTitle("Wood") })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Players" })).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: reportTitle("Wood") })).toBeNull();
  });

  it("a player's name in a scout's line opens his card", async () => {
    const app = openScouting({ mine: MINE });
    await userEvent.click(within(await scoutsPanel()).getAllByRole("link", { name: "Palmer" })[0]);
    expect(app.path()).toBe(playerCardPath(league.leagueId, PALMER));
  });

  it("Player card › opens his card", async () => {
    const app = openScouting({ mine: MINE });
    await userEvent.click(within(await scoutsPanel()).getByRole("button", { name: readNamedLabel("Saka", SAKA_REPORT.writtenAt) }));
    await userEvent.click(within(screen.getByRole("region", { name: reportTitle("Saka") })).getByRole("link", { name: /Player card/ }));
    expect(app.path()).toBe(playerCardPath(league.leagueId, SAKA));
  });

  it("can't send a scout again to a player one is already out on", async () => {
    openScouting({ mine: { ...MINE, out: [{ playerCode: WOOD, name: "Wood", sentAt: now, dueAt: now + DAY_MS }] } });
    await userEvent.click(within(await scoutsPanel()).getByRole("button", { name: readNamedLabel("Wood", WOOD_REPORT.writtenAt) }));
    expect(within(screen.getByRole("region", { name: reportTitle("Wood") })).getByRole("button", { name: scoutAgainWords }).hasAttribute("disabled")).toBe(true);
  });

  it("doesn't show for someone who runs no team", async () => {
    openScouting({ mine: null });
    await screen.findByRole("region", { name: "Players" });
    expect(screen.queryByRole("region", { name: SCOUTS_TITLE })).toBeNull();
  });
});
