// The matchup's Stats view beside the vidiprinter (spec/10 S10.14 to S10.20; the approved
// 1440-stats and 1440-stats-every pictures, #2334): both teams' players, starters then the bench
// greyed and not counted, opening lean on his minutes, how he scored in words and his points, the
// Every stat switch showing a column for each stat someone scored and his role's points; pitch
// order while anyone is still to finish, highest points first after; Pts last; the vidiprinter
// first while anyone is still to finish, Stats once the gameweek is over; a row opening his
// breakdown as his tile does.

import { act, cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { MatchBreakdown, TeamsCommentary } from "../../../convex/matchup/matchupShape";
import { STAT_CATALOGUE } from "../../../convex/scoring/statCatalogueList";
import { autoSubWords, badgeText, closeBreakdownLabel, everyStatWords, figureWords, overriddenLabel, statsBenchWords, statsColumnWords, statsTableLabel, STATS_TITLE, unreadCommentaryWords, VIDIPRINTER_TITLE } from "../../../src/matchup/words";
import { otherTeamPath } from "../../../src/myTeam/paths";
import { commentaryLine, finished, harnessTeamId, headToHead, liveMatchup, slot, teamSide } from "../../support/src/matchup.harness";
import { openMatchup } from "../../support/src/matchupScreen.harness";
import { league } from "../../support/src/shell.harness";

const PRICED_FOR_ALL = { by: "all" } as const;
const GOALS = { stat: "goals_scored", shortCode: "G", name: "Goals scored" };
const ASSISTS = { stat: "assists", shortCode: "A", name: "Assists" };

/** His one match: `minutes` played, goals at 4 and assists at 3 each, and his role's line. */
const match = (minutes: number, goals: number, assists: number, rolePoints: number): MatchBreakdown => ({
  fixtureCode: 1,
  kickoff: null,
  home: "MCI",
  away: "BRE",
  homeName: "Man City",
  awayName: "Brentford",
  score: null,
  points: goals * 4 + assists * 3 + rolePoints,
  minutes,
  counted: true,
  categories: [
    { ...GOALS, points: goals * 4, why: { actions: goals, value: { shape: "perAction", points: 4 }, pricedBy: PRICED_FOR_ALL, cut: null } },
    { ...ASSISTS, points: assists * 3, why: { actions: assists, value: { shape: "perAction", points: 3 }, pricedBy: PRICED_FOR_ALL, cut: null } },
  ],
  role: { name: "Poacher", points: rolePoints, sides: [] },
  override: null,
});

const CITY = { name: "Manchester City", shortName: "MCI" };
const HAALAND = slot("Haaland", { area: "attack", club: CITY, status: finished, points: 11, breakdown: [match(90, 2, 0, 3)] });
const SANCHEZ = { ...slot("Sanchez", { area: "defence", status: finished, points: 2, counts: false, breakdown: [match(90, 0, 0, 0)] }), position: "CB" as const };
const WOOD = slot("Wood", { area: "attack", status: finished, points: 3, breakdown: [match(67, 0, 1, 0)] });

/** A stat the league scores that nobody in the matchup did. */
const SAVES = { stat: "saves", shortCode: "S", name: "Saves" };

const scored = (overrides: { wood?: typeof WOOD; starters?: (typeof HAALAND)[]; lines?: ReturnType<typeof commentaryLine>[]; commentary?: TeamsCommentary } = {}) =>
  headToHead({
    kind: "scored",
    team: teamSide("Saka Potatoes", overrides.starters ?? [HAALAND], [SANCHEZ], 11),
    opponent: teamSide("Kroos Control", [overrides.wood ?? WOOD], [], 3),
    stats: [GOALS, ASSISTS, SAVES],
    commentary: overrides.commentary ?? { kind: "read", lines: overrides.lines ?? [], delayed: false },
  });

/** The window the desk's width for the rest of the test, where the test setup's is a phone's. */
function onTheDesk() {
  const phone = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((media) => ({ ...phone(media), matches: true }));
}
afterEach(() => vi.restoreAllMocks());

const rowsOf = (teamName: string) =>
  within(screen.getByRole("table", { name: statsTableLabel(teamName) }))
    .getAllByRole("row")
    .map((row) => [...row.querySelectorAll("th, td")].map((cell) => cell.textContent));

const everyStat = () => userEvent.click(screen.getByRole("checkbox", { name: everyStatWords }));

describe("the matchup's Stats view", () => {
  it("S10.14, S10.17: opens lean on both teams' starters then the bench, not counted, each with his minutes, how he scored in words and his points", async () => {
    openMatchup({ matchup: scored() });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    const { position, player, minutes, howHeScored, points } = statsColumnWords;
    expect(rowsOf("Saka Potatoes")).toEqual([
      [position.short, player.short, minutes.short, howHeScored.short, points.short],
      ["ST", "Haaland MCI", "90", "2 goals, role +3", "11"],
      [statsBenchWords],
      // His minutes alone: How he scored stays empty.
      ["CB", "Sanchez", "90", "", "2"],
    ]);
    expect(rowsOf("Kroos Control").slice(1)).toEqual([["ST", "Wood", "67", "Assist", "3"]]);
  });

  it("S10.17: a bench man's position is his own, a winger W and a full-back FB, never his area's centre; a starter out of position reads his slot", async () => {
    const winger = { ...slot("Iwobi", { area: "midfield", status: finished, points: 1, counts: false }), position: "W" as const };
    const fullBack = { ...slot("Kerkez", { area: "defence", status: finished, points: 1, counts: false }), position: "FB" as const };
    // A winger at centre forward.
    const striker = { ...slot("Barcola", { area: "attack", club: CITY, status: finished, points: 11, breakdown: [match(90, 2, 0, 3)] }), place: { lane: "centre" as const, label: "ST" as const } };
    openMatchup({ matchup: headToHead({ kind: "scored", team: teamSide("Saka Potatoes", [striker], [winger, fullBack, SANCHEZ], 11), opponent: teamSide("Kroos Control", [WOOD], [], 3), stats: [GOALS, ASSISTS] }) });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    expect(rowsOf("Saka Potatoes").map((cells) => cells[0])).toEqual([statsColumnWords.position.short, "ST", statsBenchWords, "CB", "W", "FB"]);
  });

  it("S12.68: each team's name over its men opens its team", async () => {
    const app = openMatchup({ matchup: scored() });
    for (const name of ["Saka Potatoes", "Kroos Control"]) {
      const section = (await screen.findByRole("table", { name: statsTableLabel(name) })).closest("section")!;
      await userEvent.click(within(section).getByRole("link", { name }));
      expect(decodeURIComponent(app.path())).toBe(otherTeamPath(league.leagueId, harnessTeamId(name)));
      app.back();
    }
  });

  it("S10.14: greys a starter yet to play with no points, his points among it, and no one who has played", async () => {
    openMatchup({ matchup: scored({ wood: { ...WOOD, points: null, breakdown: [], status: { kind: "yetToPlay", fixtureCode: 1, kickoff: null } } }) });
    await userEvent.click(await screen.findByRole("button", { name: STATS_TITLE }));
    const rowOf = (teamName: string) => within(screen.getByRole("table", { name: statsTableLabel(teamName) })).getAllByRole("row")[1];
    expect(rowOf("Kroos Control").className).toContain("text-muted");
    expect(rowOf("Kroos Control").querySelector(".text-figure")).toBeNull();
    expect(rowOf("Saka Potatoes").className).not.toContain("text-muted");
  });

  it("S10.14, S10.17: a starter with points from his first match of a double gameweek, his second still to come, is not greyed and shows the minutes he has played", async () => {
    const saka = { ...WOOD, points: 9, breakdown: [match(90, 1, 1, 2)], status: { kind: "yetToPlay" as const, fixtureCode: 2, kickoff: null } };
    openMatchup({ matchup: scored({ wood: saka }) });
    await userEvent.click(await screen.findByRole("button", { name: STATS_TITLE }));
    const row = within(screen.getByRole("table", { name: statsTableLabel("Kroos Control") })).getAllByRole("row")[1];
    expect(row.className).not.toContain("text-muted");
    expect(row.querySelector("td:last-child")?.className).toContain("text-figure");
    expect(row.querySelector("td:last-child")?.textContent).toBe(figureWords(9));
    expect(row.querySelectorAll("td")[1]?.textContent).toBe(figureWords(90));
  });

  it("S10.14, S10.17: a starter unused in his first match of a double gameweek, 0 minutes and 0 points, his second still to come, shows the day of his next", async () => {
    const status = { kind: "yetToPlay" as const, fixtureCode: 2, kickoff: null };
    const saka = { ...WOOD, points: 0, breakdown: [match(0, 0, 0, 0)], status };
    openMatchup({ matchup: scored({ wood: saka }) });
    await userEvent.click(await screen.findByRole("button", { name: STATS_TITLE }));
    const row = within(screen.getByRole("table", { name: statsTableLabel("Kroos Control") })).getAllByRole("row")[1];
    expect(row.querySelectorAll("td")[1]?.textContent).toBe(badgeText(status));
  });

  it("S14.31 a man whose points the league overrode shows them in a colour of their own, and is read out as overridden", async () => {
    openMatchup({ matchup: scored({ starters: [{ ...HAALAND, points: 9, overridden: true }] }) });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    const pointsOf = (teamName: string) => within(screen.getByRole("table", { name: statsTableLabel(teamName) })).getAllByRole("row")[1].querySelector("td:last-child");
    expect(pointsOf("Saka Potatoes")?.className).toContain("text-overridden");
    expect(pointsOf("Saka Potatoes")?.textContent).toBe(`${figureWords(9)}, ${overriddenLabel}`);
    expect(pointsOf("Kroos Control")?.className).toContain("text-figure");
    expect(pointsOf("Kroos Control")?.textContent).toBe(figureWords(3));
  });

  it("S10.14: a sub who came on is listed with the men who count, and the man he replaced is not", async () => {
    const off = slot("Saka", { area: "attack", status: finished, points: 0, counts: false, autoSub: { kind: "off", playerCode: WOOD.playerCode, playerName: "Wood" } });
    const on = { ...WOOD, autoSub: { kind: "on" as const, playerCode: off.playerCode, playerName: "Saka" } };
    openMatchup({
      matchup: headToHead({
        kind: "scored",
        team: teamSide("Saka Potatoes", [HAALAND, off], [on, SANCHEZ], 14),
        opponent: teamSide("Kroos Control", [HAALAND], [], 11),
        stats: [GOALS, ASSISTS],
      }),
    });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    const listed = rowsOf("Saka Potatoes").slice(1).map((cells) => cells[1] ?? cells[0]);
    // Each sub says who for under his name (S10.29).
    expect(listed.slice(0, 3)).toEqual(["Haaland MCI", `Wood ${autoSubWords.on("Saka")}`, statsBenchWords]);
    expect(listed.slice(3).toSorted()).toEqual([`Saka ${autoSubWords.cameOn("Wood")}`, "Sanchez"]);
  });

  it("S10.14: a sub on for a man who has left the squad is listed once, with the men who count", async () => {
    const on = { ...WOOD, autoSub: { kind: "on" as const, playerCode: 999, playerName: "Gone" } };
    openMatchup({
      matchup: headToHead({
        kind: "scored",
        team: teamSide("Saka Potatoes", [HAALAND], [on, SANCHEZ], 14),
        opponent: teamSide("Kroos Control", [HAALAND], [], 11),
        stats: [GOALS, ASSISTS],
      }),
    });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    const listed = rowsOf("Saka Potatoes").slice(1).map((cells) => cells[1] ?? cells[0]);
    expect(listed).toEqual(["Haaland MCI", `Wood ${autoSubWords.on("Gone")}`, statsBenchWords, "Sanchez"]);
  });

  it("S10.17: the Every stat switch shows the full table, a column per stat with his role's points", async () => {
    openMatchup({ matchup: scored() });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    await everyStat();
    const { position, player, minutes, role, points } = statsColumnWords;
    expect(rowsOf("Saka Potatoes")).toEqual([
      [position.short, player.short, minutes.short, "G", "A", role.short, points.short],
      ["ST", "Haaland MCI", "90", "2", "", "+3", "11"],
      [statsBenchWords],
      ["CB", "Sanchez", "90", "", "", "", "2"],
    ]);
    expect(rowsOf("Kroos Control").slice(1)).toEqual([["ST", "Wood", "67", "", "1", "", "3"]]);
    // Each code's full name on hover (spec/14 S14.30).
    expect(screen.getAllByRole("columnheader", { name: /Goals scored/ })[0].title).toBe("Goals scored");
  });

  it("says what his team's instructions did to his points, so the row adds up, with a column of theirs in the full table", async () => {
    const his = { ...match(90, 2, 0, 3), points: 6, instructions: [{ name: "Keep it tight early", points: -2, sides: [] }, { name: "Play out from the back", points: -3, sides: [] }] };
    openMatchup({ matchup: scored({ starters: [{ ...HAALAND, points: 6, breakdown: [his] }] }) });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    expect(rowsOf("Saka Potatoes")[1]).toEqual(["ST", "Haaland MCI", "90", "2 goals, role +3, instructions −5", "6"]);
    await everyStat();
    expect(rowsOf("Saka Potatoes")[0].slice(-3)).toEqual([statsColumnWords.role.short, statsColumnWords.instructions.short, statsColumnWords.points.short]);
    expect(rowsOf("Saka Potatoes")[1].slice(-3)).toEqual(["+3", "−5", "6"]);
    // A man with none is blank under them.
    expect(rowsOf("Kroos Control")[1].slice(-3)).toEqual(["", "", "3"]);
  });

  it("S10.18: the full table has no column for a stat nobody in the matchup scored", async () => {
    openMatchup({ matchup: scored() });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    await everyStat();
    expect(screen.queryByRole("columnheader", { name: /Saves/ })).toBeNull();
  });

  it("S14.30: the full table's heads are the catalogue's G, A, CS, KP and Tkl, each giving its full name on hover", async () => {
    const codes = ["G", "A", "CS", "KP", "Tkl"];
    const stats = codes.map((code) => STAT_CATALOGUE.find(({ shortCode }) => shortCode === code)!);
    // One of each, a point apiece, so every stat gets its column (S10.18).
    const categories = stats.map(({ stat, name }) => ({ stat, name, points: 1, why: { actions: 1, value: { shape: "perAction" as const, points: 1 }, pricedBy: PRICED_FOR_ALL, cut: null } }));
    const doneItAll = slot("Rice", { area: "midfield", status: finished, points: 5, breakdown: [{ ...match(90, 0, 0, 0), points: 5, categories }] });
    openMatchup({ matchup: headToHead({ kind: "scored", team: teamSide("Saka Potatoes", [doneItAll], [], 5), opponent: teamSide("Kroos Control", [WOOD], [], 3), stats }) });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    await everyStat();
    const table = within(screen.getByRole("table", { name: statsTableLabel("Saka Potatoes") }));
    for (const { shortCode, name } of stats) {
      const head = table.getByRole("columnheader", { name: `${shortCode}, ${name}` });
      expect([head.textContent, head.title]).toEqual([shortCode, name]);
    }
  });

  describe("S10.19: the order of its players", () => {
    const PALMER = slot("Palmer", { area: "midfield", status: finished, points: 13, breakdown: [match(90, 1, 3, 0)] });
    const startersShown = () => rowsOf("Saka Potatoes").slice(1, 3).map(([, name]) => name);

    // The lineup comes back to front; the pitch on screen runs front to back.
    it("S10.19: pitch order, top of the pitch first, while anyone is still to finish", async () => {
      openMatchup({ matchup: scored({ starters: [PALMER, HAALAND], wood: { ...WOOD, status: { kind: "yetToPlay", fixtureCode: 1, kickoff: null } } }) });
      await userEvent.click(await screen.findByRole("button", { name: STATS_TITLE }));
      expect(startersShown()).toEqual(["Haaland MCI", "Palmer"]);
    });

    it("S10.19: highest points first once the gameweek is over", async () => {
      openMatchup({ matchup: scored({ starters: [PALMER, HAALAND] }) });
      await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
      expect(startersShown()).toEqual(["Palmer", "Haaland MCI"]);
    });
  });

  it("S10.20: points stay the last column, lean or full", async () => {
    openMatchup({ matchup: scored() });
    await screen.findByRole("table", { name: statsTableLabel("Saka Potatoes") });
    expect(rowsOf("Saka Potatoes")[0].at(-1)).toBe(statsColumnWords.points.short);
    await everyStat();
    expect(rowsOf("Saka Potatoes")[0].at(-1)).toBe(statsColumnWords.points.short);
  });

  const YET_TO_PLAY = { ...WOOD, status: { kind: "yetToPlay", fixtureCode: 1, kickoff: null } } as const;
  const LINE = commentaryLine("1", "KO MCI v BRE");
  const beforeTheEnd = (lines: (typeof LINE)[]) => scored({ wood: YET_TO_PLAY, lines });
  const pressed = async (name: string) => (await screen.findByRole("button", { name })).getAttribute("aria-pressed");

  it("S10.15: opens on the vidiprinter while anyone is still to finish, Stats a tap away", async () => {
    openMatchup({ matchup: beforeTheEnd([LINE]) });
    expect(await pressed(VIDIPRINTER_TITLE)).toBe("true");
    expect(screen.queryByRole("table", { name: statsTableLabel("Saka Potatoes") })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: STATS_TITLE }));
    expect(screen.getByRole("table", { name: statsTableLabel("Saka Potatoes") })).toBeTruthy();
  });

  it("S10.15: opens on Stats once the gameweek is over", async () => {
    openMatchup({ matchup: scored({ lines: [LINE] }) });
    expect(await pressed(STATS_TITLE)).toBe("true");
  });

  it("S10.33: opens on Stats while the feed has no lines, and a feed that can't be read opens to say why", async () => {
    openMatchup({ matchup: beforeTheEnd([]) });
    expect(await pressed(STATS_TITLE)).toBe("true");
    cleanup();
    const reason = "the feed is down";
    openMatchup({ matchup: scored({ wood: YET_TO_PLAY, commentary: { kind: "unread", reason } }) });
    expect(await screen.findByText(unreadCommentaryWords(reason))).toBeTruthy();
  });

  it("S10.33: the first line brings the feed up on the desk, but not over a view he picked himself", async () => {
    onTheDesk();
    const untouched = liveMatchup(beforeTheEnd([]));
    openMatchup({ live: untouched });
    expect(await pressed(STATS_TITLE)).toBe("true");
    act(() => untouched.play(beforeTheEnd([LINE])));
    expect(await pressed(VIDIPRINTER_TITLE)).toBe("true");
    cleanup();

    const picked = liveMatchup(beforeTheEnd([]));
    openMatchup({ live: picked });
    await userEvent.click(await screen.findByRole("button", { name: STATS_TITLE }));
    act(() => picked.play(beforeTheEnd([LINE])));
    expect(await pressed(STATS_TITLE)).toBe("true");
  });

  it("S10.33: on a phone, where the swap would move the page under him, the first line leaves him on Stats", async () => {
    const live = liveMatchup(beforeTheEnd([]));
    openMatchup({ live });
    expect(await pressed(STATS_TITLE)).toBe("true");
    act(() => live.play(beforeTheEnd([LINE])));
    expect(await pressed(STATS_TITLE)).toBe("true");
  });

  it("S10.16: tapping a player's row opens his breakdown, as tapping his tile does", async () => {
    openMatchup({ matchup: scored() });
    const table = await screen.findByRole("table", { name: statsTableLabel("Kroos Control") });
    await userEvent.click(within(table).getByRole("button", { name: /Wood/ }));
    expect(screen.getByRole("button", { name: closeBreakdownLabel })).toBeTruthy();
  });
});
