// A player's breakdown on the matchup (#798; spec/10: "the opposition manager needs to see why his
// opponent got the points"): tapping any man, mine or my opponent's, opens his matches' lines,
// each saying why, his role's line included, leading on to his player card. Under best match, the
// match that doesn't count is greyed with "Not counted: best match" (Craig, 6 Nov 2026).

import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { MatchBreakdown } from "../../../convex/matchup/matchupShape";
import { MINUTES_STAT } from "../../../convex/stats/matchRecords";
import { MATCHUP_PATH } from "../../../src/frame/menu";
import { playerCardPath } from "../../../src/playerCard/paths";
import { matchPath } from "../../../src/competition/paths";
import { breakdownRoleWords, closeBreakdownLabel, playerCardWords, roleLineLabel, totalWords } from "../../../src/matchup/words";
import { breakdownMatchWords, didNotPlayWords, notArrivedWords, notCountedWords, nothingEarnedWords, overriddenWords } from "../../../src/shared/match/words";
import { tileOf } from "../../support/src/matchupScreen.harness";
import { finished, headToHead, roleOf, slot, subbed, teamSide } from "../../support/src/matchup.harness";
import { league, manager, openApp } from "../../support/src/shell.harness";
import { TWELVE_HOUR } from "../../support/src/twelveHour";

const ALL = { by: "all" } as const;

/** One match of his: goals at 4 each, and his role's line. */
const match = (fixtureCode: number, kickoff: number, goals: number, rolePoints: number, counted = true): MatchBreakdown => ({
  fixtureCode,
  kickoff,
  home: "NFO",
  away: "BRE",
  homeName: "Nottingham Forest",
  awayName: "Brentford",
  score: null,
  points: goals * 4 + rolePoints,
  minutes: 90,
  counted,
  categories: [{ stat: "goals_scored", name: "Goals scored", points: goals * 4, why: { actions: goals, value: { shape: "perAction", points: 4 }, pricedBy: ALL, cut: null } }],
  role: { name: "Poacher", points: rolePoints, sides: [{ points: rolePoints, lines: [{ stat: "goals_scored", name: "Goals scored", actions: goals }] }] },
  override: null,
});

/** Team 2's striker in a double gameweek under best match: 9 in his first, 5 in his second. */
const DELAP = slot("Delap", { area: "attack", points: 9, breakdown: [match(201, Date.UTC(2026, 10, 7, 15), 2, 1), match(202, Date.UTC(2026, 10, 10, 20), 1, 1, false)] });
const game = headToHead({ kind: "scored", team: teamSide("Team 1", [slot("Coyle")], []), opponent: teamSide("Team 2", [DELAP], []), version: "26_27.1" });

/** The breakdown's panel, headed by his slot's label, his name, his role and his team (the approved
 *  picture). */
const BREAKDOWN_NAME = `ST Delap ${breakdownRoleWords(roleOf("attack").name, "Team 2")}`;

describe("a player's breakdown", () => {
  it("opens on tapping my opponent's man: each match's lines saying why, his role's line, the uncounted one greyed, and his card", async () => {
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: game } });
    fireEvent.click(await screen.findByRole("button", { name: tileOf("Delap") }));

    const panel = screen.getByRole("region", { name: BREAKDOWN_NAME });
    const rows = [...panel.querySelectorAll("tr")].map((row) => [...row.children].map((cell) => cell.textContent));
    expect(rows).toEqual([
      ["Goals scored", "2 at 4 each", "8"],
      [roleLineLabel("Poacher"), "+1: 2 goals scored", "+1"],
      [totalWords, "", "9"],
      ["Goals scored", "1 at 4 each", "4"],
      [roleLineLabel("Poacher"), "+1: 1 goals scored", "+1"],
      [totalWords, "", "5"],
    ]);
    // His points in the match's head, and again on its Total line (Craig, 18 Nov 2026).
    expect(within(panel).getAllByText("9")).toHaveLength(2);
    expect(within(panel).getAllByText(notCountedWords)).toHaveLength(1);
    // One scoring set for the gameweek, said once however many matches he has in it.
    expect(within(panel).getAllByText("Scored under version 26_27.1")).toHaveLength(1);
    expect(within(panel).getByRole("link", { name: playerCardWords }).getAttribute("href")).toBe(playerCardPath(league.leagueId, DELAP.playerCode));
  });

  it("S05.6 S03.14: a match never played, his only one in a both-matches league, is greyed with no best match line (#4631)", async () => {
    const pickford = slot("Pickford", { area: "attack", breakdown: [{ ...match(201, Date.UTC(2026, 10, 7, 15), 0, 0, false), neverPlayed: true }] });
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [pickford], []), opponent: teamSide("Team 2", [], []) }) } });
    fireEvent.click(await screen.findByRole("button", { name: tileOf("Pickford") }));

    expect(screen.queryByText(notCountedWords)).toBeNull();
  });

  it("names each match by its clubs and score with its clock, or its kickoff before it starts, each opening its page", async () => {
    const live = { ...match(201, Date.UTC(2026, 10, 7, 15), 1, 0), score: { state: "live" as const, homeGoals: 1, awayGoals: 0, minutes: 67 } };
    const over = { ...match(202, Date.UTC(2026, 10, 10, 20), 1, 0), home: "BRE", away: "NFO", homeName: "Brentford", awayName: "Nottingham Forest", score: { state: "fullTime" as const, homeGoals: 2, awayGoals: 2, minutes: 90 } };
    const toCome = { ...match(203, Date.UTC(2026, 10, 12, 20), 0, 0), score: null };
    const wood = slot("Wood", { area: "attack", breakdown: [live, over, toCome] });
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [wood], []), opponent: teamSide("Team 2", [], []) }) } });
    fireEvent.click(await screen.findByRole("button", { name: tileOf("Wood") }));

    expect(screen.getByRole("link", { name: "NFO, Nottingham Forest 1–0 BRE, Brentford 67'" }).getAttribute("href")).toBe(matchPath(201));
    expect(screen.getByRole("link", { name: "BRE, Brentford 2–2 NFO, Nottingham Forest FT" }).getAttribute("href")).toBe(matchPath(202));
    expect(screen.getByRole("link", { name: breakdownMatchWords(toCome) }).textContent).toMatch(new RegExp(`^NFO v BRE \\S+ ${TWELVE_HOUR}$`));
  });

  it("marks his club beside the match, its score in the figure colour and a live clock in cyan, a finished one plain", async () => {
    const at = (fixtureCode: number, state: "live" | "fullTime") => ({ ...match(fixtureCode, 0, 1, 0), score: { state, homeGoals: 1, awayGoals: 0, minutes: 67 } });
    const wood = slot("Wood", { area: "attack", clubCode: 17, breakdown: [at(201, "live"), at(202, "fullTime")] });
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [wood], []), opponent: teamSide("Team 2", [], []) }) } });
    fireEvent.click(await screen.findByRole("button", { name: tileOf("Wood") }));

    const live = screen.getByRole("link", { name: "NFO, Nottingham Forest 1–0 BRE, Brentford 67'" });
    expect(live.querySelector("[data-club-mark]")).toBeTruthy();
    expect(within(live).getByText("1–0").className).toContain("text-figure");
    expect(within(live).getByText("67'").className).toContain("text-derived");
    expect(within(screen.getByRole("link", { name: "NFO, Nottingham Forest 1–0 BRE, Brentford FT" })).getByText("FT").className).not.toContain("text-derived");
  });

  it("shows the league's override and why in place of the lines, and says when there is nothing to show yet", async () => {
    const overridden = { ...match(201, 0, 1, 0), points: 12, role: undefined, override: { points: 12, reason: "Goal given back" } };
    const waiting = { ...match(202, 0, 1, 0), points: null };
    const wood = slot("Wood", { area: "attack", breakdown: [overridden, waiting] });
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [wood], []), opponent: teamSide("Team 2", [], []) }) } });
    fireEvent.click(await screen.findByRole("button", { name: tileOf("Wood") }));

    expect(screen.getByText(overriddenWords(12, "Goal given back"))).toBeTruthy();
    expect(screen.getByTitle(notArrivedWords)).toBeTruthy();
    expect(screen.queryByText(totalWords)).toBeNull();
  });

  /** What the open breakdown of `man` says, his side's starter. */
  async function opened(man: ReturnType<typeof slot>, bench: Parameters<typeof teamSide>[2] = []) {
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [man], bench), opponent: teamSide("Team 2", [], []) }) } });
    fireEvent.click(await screen.findByRole("button", { name: tileOf(man.name) }));
    return within(screen.getByRole("region", { name: new RegExp(man.name) }));
  }
  const noLines = { ...match(201, 0, 0, 0), role: undefined, categories: [] };
  const neverGotOn = { ...noLines, minutes: 0, didNotPlay: true } as const;

  it("S10.32 a starter who never got on says so, and that it is why the other man came on, once", async () => {
    const panel = await opened(slot("Murphy", { points: 0, counts: false, status: finished, autoSub: subbed("off", "Xhaka"), breakdown: [neverGotOn] }), [slot("Xhaka", { autoSub: subbed("on", "Murphy") })]);
    expect(panel.getByText("He didn't play, so Xhaka came on")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
    expect(panel.queryByText(nothingEarnedWords)).toBeNull();
    expect(panel.queryByText(didNotPlayWords)).toBeNull();
  });

  it("S10.32 a man who never got on with nobody on for him says he didn't play", async () => {
    const panel = await opened(slot("Murphy", { points: 0, status: finished, breakdown: [neverGotOn] }));
    expect(panel.getByText(didNotPlayWords)).toBeTruthy();
    expect(panel.queryByText(nothingEarnedWords)).toBeNull();
  });

  it("S10.32 a man who played and scored nothing still has no category that earned him points", async () => {
    const panel = await opened(slot("Murphy", { points: 0, status: finished, breakdown: [noLines] }));
    expect(panel.getByText(nothingEarnedWords)).toBeTruthy();
    expect(panel.queryByText(didNotPlayWords)).toBeNull();
  });

  it("S10.32 a man whose match hasn't kicked off says neither", async () => {
    const panel = await opened(slot("Murphy", { breakdown: [{ ...noLines, points: null, minutes: null }] }));
    expect(panel.queryByText(nothingEarnedWords)).toBeNull();
    expect(panel.queryByText(didNotPlayWords)).toBeNull();
  });

  it("S14.51 his minutes' line says minutes and points in words", async () => {
    const minutes = (actions: number, atLeast: number, points: number) => ({ stat: MINUTES_STAT, name: "Minutes", points, why: { actions, value: { shape: "bands" as const, earned: [{ atLeast, points }] }, pricedBy: ALL, cut: null } });
    const panel = await opened(slot("Van Dijk", { points: 3, breakdown: [{ ...noLines, points: 1, categories: [minutes(45, 1, 1)] }, { ...noLines, fixtureCode: 202, points: 2, categories: [minutes(90, 60, 2)] }] }));
    expect(panel.getByText("45, 1 point for 1 minute or more")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
    expect(panel.getByText("90, 2 points for 60 minutes or more")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
  });

  it("closes from its cross, or on tapping him again", async () => {
    openApp(MATCHUP_PATH, manager, { matchup: { matchup: game } });
    const name = await screen.findByRole("button", { name: tileOf("Delap") });
    fireEvent.click(name);
    fireEvent.click(screen.getByRole("button", { name: closeBreakdownLabel }));
    expect(screen.queryByRole("region", { name: BREAKDOWN_NAME })).toBeNull();
    fireEvent.click(name);
    expect(name.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(name);
    expect(screen.queryByRole("region", { name: BREAKDOWN_NAME })).toBeNull();
  });
});
