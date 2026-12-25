// A played match on the dashboard's Matches tab (#3880, part of #2194; spec/07 S07.13, S07.17;
// docs/design/approved/admin-matches/1440.png): its goals and each club's men who played, marked on the
// tab, the fixture, the club and the man where Sportmonks sent nothing or differs from the admin.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { tabWaitingLabel, matchesTabWords } from "../../../src/admin/words";
import { clubTabsLabel, fixturesTitle, notPlayedWords, matchStateWords, pickMatchLabel, scorerWords } from "../../../src/admin/matchesTab/words";
import { ADMIN_MATCHES_PATH } from "../../../src/admin/paths";
import type { GameweekMatch, PlayedMatch } from "../../../src/admin/seam";
import type { AdminData } from "../../support/src/admin.harness";
import { admin, openApp } from "../../support/src/shell.harness";

const FULHAM_BURNLEY: GameweekMatch = { fixtureCode: 141, match: "Fulham v Burnley", kickoff: Date.parse("2026-12-06T15:00:00Z"), move: null };
const MAN_CITY_EVERTON: GameweekMatch = { fixtureCode: 142, match: "Man City v Everton", kickoff: Date.parse("2026-12-06T17:30:00Z"), move: null };

/** A man who played all 90, with no goal, no assist and no mark. */
const FULL_MATCH = { position: "CM" as const, started: true, minutes: 90, goals: 0, assists: 0, noStats: false, newer: false };
/** When Fulham 1–1 Burnley locks: 3 hours after full time, Foster's stats worked out (S07.16). */
const LOCKS_AT = Date.parse("2026-12-06T19:56:00Z");
/** Fulham 1–1 Burnley: Sportmonks sent nothing for Foster, and Walker's minutes differ from the admin's.
 *  No feed has named Foster's position. */
const PLAYED: PlayedMatch = {
  state: "provisional",
  locksAt: LOCKS_AT,
  goals: [
    { eventId: 1, minute: "41'", clubCode: 2, scorer: { playerCode: 21, name: "Lyle Foster" }, ownGoal: false, sportmonks: { playerCode: 21, name: "Lyle Foster" }, moved: false, winner: false, answer: null },
    { eventId: 2, minute: "63'", clubCode: 1, scorer: { playerCode: 22, name: "Kyle Walker" }, ownGoal: true, sportmonks: { playerCode: 22, name: "Kyle Walker" }, moved: false, winner: false, answer: null },
  ],
  sides: [
    { clubCode: 1, name: "Fulham", marks: { noStats: 0, newer: 0 }, men: [{ ...FULL_MATCH,playerCode: 11, name: "Raúl Jiménez" }] },
    {
      clubCode: 2,
      name: "Burnley",
      marks: { noStats: 1, newer: 1 },
      men: [
        { ...FULL_MATCH,playerCode: 21, name: "Lyle Foster", position: null, minutes: 78, goals: 1, assists: null, noStats: true },
        { ...FULL_MATCH,playerCode: 22, name: "Kyle Walker", position: "FB", minutes: 71, newer: true },
      ],
    },
  ],
};

const openMatches = (data: AdminData = {}) =>
  openApp(ADMIN_MATCHES_PATH, admin, {
    admin: {
      gameweekMatches: [FULHAM_BURNLEY, MAN_CITY_EVERTON],
      playedMatches: { [FULHAM_BURNLEY.fixtureCode]: PLAYED },
      matchMarks: { total: { noStats: 1, newer: 1 }, matches: [{ fixtureCode: FULHAM_BURNLEY.fixtureCode, marks: { noStats: 1, newer: 1 } }] },
      ...data,
    },
  });

const matchPanel = async () => within(await screen.findByRole("region", { name: "Fulham 1–1 Burnley" }));

describe("a played match on the Matches tab", () => {
  it("S07.13: opens the picked fixture's goals beside it, an own goal counting for the other side", async () => {
    openMatches();
    const panel = await matchPanel();
    const [first, second] = panel.getByRole("table", { name: "Fulham 1–1 Burnley" }).querySelectorAll("tbody tr");
    expect(first.textContent).toBe("41'Lyle FosterBurnley");
    expect(second.textContent).toBe(`63'${scorerWords(PLAYED.goals[1])}Fulham`);
  });

  it("S07.16: the match says it is provisional and when it locks, and only when it locks once every man's stats are in", async () => {
    openMatches();
    expect((await matchPanel()).getByText(matchStateWords("provisional", LOCKS_AT))).toBeTruthy();
    expect(matchStateWords("provisional", LOCKS_AT)).toMatch(/^Provisional, locks \S+$/);
    expect(matchStateWords("complete", LOCKS_AT)).toMatch(/^Locks \S+$/);
    expect(matchStateWords("provisional", null)).toBe("Provisional");
    expect(matchStateWords("locked", null)).toBe("Locked");
  });

  it("S07.13: a club's name shows its men who played, with minutes, goals and assists, and no figure where Sportmonks sent none", async () => {
    openMatches();
    const panel = await matchPanel();
    await userEvent.click(within(panel.getByRole("group", { name: clubTabsLabel })).getByRole("button", { name: /Fulham/ }));
    expect(panel.getByRole("table", { name: "Fulham" }).textContent).toContain("CMRaúl Jiménez9000");
    await userEvent.click(within(panel.getByRole("group", { name: clubTabsLabel })).getByRole("button", { name: /Burnley/ }));
    const rows = panel.getByRole("table", { name: "Burnley" }).querySelectorAll("tbody tr");
    expect(rows[0].textContent).toBe("—Lyle FosterNo stats781—");
    expect(rows[1].textContent).toBe("FBKyle WalkerTo check7100");
  });

  it("S07.13 S07.17: marks the tab, the fixture and the club with the men to look at", async () => {
    openMatches();
    expect(await screen.findByRole("link", { name: tabWaitingLabel(matchesTabWords, 2) })).toBeTruthy();
    const fixtures = within(await screen.findByRole("table", { name: fixturesTitle }));
    expect(fixtures.getByRole("row", { name: /Fulham v Burnley/ }).textContent).toContain("1 missing, 1 to check");
    expect(fixtures.getByRole("row", { name: /Man City v Everton/ }).textContent).not.toContain("missing");
    const clubs = within((await matchPanel()).getByRole("group", { name: clubTabsLabel }));
    expect(clubs.getByRole("button", { name: /Burnley/ }).textContent).toContain("2");
    expect(clubs.getByRole("button", { name: /Fulham/ }).textContent).toBe("Fulham");
  });

  it("S07.13: a fixture not played yet shows no goals or men", async () => {
    openMatches();
    await userEvent.click(await screen.findByRole("button", { name: pickMatchLabel(MAN_CITY_EVERTON.match) }));
    expect(await screen.findByText(notPlayedWords)).toBeTruthy();
    expect(screen.queryByRole("group", { name: clubTabsLabel })).toBeNull();
  });
});
