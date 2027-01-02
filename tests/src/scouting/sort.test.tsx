// Scouting's sort (#373, spec/19 The players list): a column's head asks the server to sort by it,
// and any catalogue stat is shown as a season total and sorted by.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { STAT_CATALOGUE } from "../../../convex/scoring/statCatalogueList";
import { NO_FIGURES } from "../../../convex/scouting/playersOrder";
import { categoryName } from "../../../convex/scoring/categories";
import { LIST_FIGURES } from "../../../convex/scouting/playersOrder";
import { columns, noFigureWords, noStatWords, statLabel } from "../../../src/scouting/words";
import { ownStatsGroupWords, scoredGroupWords, statKindWords } from "../../../src/shared/words";
import { OFFERED_STATS } from "../../../src/shared/offeredStats";
import { columnHeadIn, sortLabelOf } from "../../support/src/columnHeads";
import { HELD, lastAsk, namesShown, openOnAll, PALMER, RICE, rowOf, SAKA, table } from "../../support/src/scoutingScreen.harness";

describe("the sort asks the server", () => {
  // Rice has played the most minutes, Saka the fewest; Palmer has the goals.
  const FIGURED = {
    ...HELD,
    players: [
      { ...SAKA, figures: { ...NO_FIGURES, minutes: 90 } },
      { ...RICE, figures: { ...NO_FIGURES, minutes: 540, goals: 1 } },
      { ...PALMER, figures: { ...NO_FIGURES, minutes: 300, goals: 4 } },
    ],
  };

  it("a column's head sorts by it, and again the other way", async () => {
    const app = await openOnAll(FIGURED);
    const byMinutes = await screen.findByRole("button", { name: sortLabelOf(columns.minutes) });
    await userEvent.click(byMinutes);
    expect(lastAsk(app)[2]).toEqual({ by: "minutes", descending: true });
    expect(namesShown()).toEqual(["Rice", "Palmer", "Saka"]);
    expect(byMinutes.closest("th")!.getAttribute("aria-sort")).toBe("descending");

    await userEvent.click(byMinutes);
    expect(lastAsk(app)[2]).toEqual({ by: "minutes", descending: false });
    expect(namesShown()).toEqual(["Saka", "Palmer", "Rice"]);
    expect(byMinutes.closest("th")!.getAttribute("aria-sort")).toBe("ascending");
  });

  it.each([
    ["goals", columns.goals],
    ["assists", columns.assists],
    ["shotsOnTarget", columns.shotsOnTarget],
  ] as const)("by %s, the most first", async (by, head) => {
    const app = await openOnAll(FIGURED);
    await userEvent.click(await screen.findByRole("button", { name: sortLabelOf(head) }));
    expect(lastAsk(app)[2]).toEqual({ by, descending: true });
  });

  it("each row shows his minutes, points, goals, assists and shots on target", async () => {
    await openOnAll(FIGURED);
    const cells = within(rowOf("Palmer")).getAllByRole("cell").slice(-5);
    expect(cells.map((cell) => cell.textContent)).toEqual(["300", noFigureWords, "4", "0", "0"]);
  });

  it("by name, pressed again, Z to A", async () => {
    const app = await openOnAll();
    const byName = await screen.findByRole("button", { name: sortLabelOf(columns.name) });
    await userEvent.click(byName);
    expect(lastAsk(app)[2]).toEqual({ by: "name", descending: false });
    await userEvent.click(byName);
    expect(lastAsk(app)[2]).toEqual({ by: "name", descending: true });
    expect(namesShown()).toEqual(["Saka", "Rice", "Palmer"]);
  });

  it("by season points, the most first as it opens, pressed again the fewest", async () => {
    const app = await openOnAll();
    expect(lastAsk(app)[2]).toEqual({ by: "points", descending: true });
    await userEvent.click(await screen.findByRole("button", { name: sortLabelOf(columns.seasonPoints) }));
    expect(lastAsk(app)[2]).toEqual({ by: "points", descending: false });
  });
});

describe("any stat, as a season total", () => {
  const GOALS = STAT_CATALOGUE.find((each) => each.stat === "goals_scored")!;
  const GOALS_HEAD = { short: GOALS.shortCode, long: GOALS.name };
  const XG = STAT_CATALOGUE.find((each) => each.stat === "expected_goals")!;
  // Saka has no goals held: he hasn't scored, so his total is 0.
  const TOTALS = { [RICE.playerId]: { goals_scored: 2, expected_goals: 1.234 }, [PALMER.playerId]: { goals_scored: 5, expected_goals: 4.5 } };
  const openWithTotals = () => openOnAll({ ...HELD, totals: TOTALS });
  const chooseStat = async (name: string) => userEvent.selectOptions(await screen.findByRole("combobox", { name: statLabel }), name);
  const optionsIn = (groups: readonly HTMLElement[]) => groups.flatMap((group) => within(group).getAllByRole("option").map((option) => option.textContent));
  const statCells = () => within(table()).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").at(-1)!.textContent);

  it("S14.43: offers every stat Sportmonks sends or we work out, and none by default", async () => {
    const app = await openWithTotals();
    const picker = await screen.findByRole("combobox", { name: statLabel });
    const offered = within(picker).getAllByRole("option").map((option) => option.textContent);
    expect(offered[0]).toBe(noStatWords);
    expect(offered.slice(1).sort()).toEqual(OFFERED_STATS.map((each) => each.name).sort());
    // Sportmonks never sends it, so its column could only ever be empty.
    expect(offered).not.toContain("Att obxd left");
    expect((picker as HTMLSelectElement).value).toBe("");
    expect(lastAsk(app)[3]).toBeNull();
  });

  it("a stat chosen is asked for and sorted by, the most first, in a column headed by its short code", async () => {
    const app = await openWithTotals();
    await chooseStat(GOALS.name);
    expect(lastAsk(app).slice(2, 4)).toEqual([{ by: "stat", descending: true }, GOALS.stat]);
    expect(namesShown()).toEqual(["Palmer", "Rice", "Saka"]);
    expect(statCells()).toEqual(["5", "2", "0"]);
    const head = screen.getByRole("button", { name: sortLabelOf(GOALS_HEAD) });
    expect(head.textContent).toContain(GOALS.shortCode);
    expect(head.closest("th")).toBe(columnHeadIn(table(), GOALS_HEAD));
    expect(head.closest("th")!.getAttribute("title")).toBe(GOALS.name);
    expect(head.closest("th")!.getAttribute("aria-sort")).toBe("descending");
  });

  it.each(Object.values(LIST_FIGURES))("shows %s once when it is chosen, though the list has a column for it", async (stat) => {
    await openWithTotals();
    const before = within(table()).getAllByRole("columnheader").length;
    await chooseStat(categoryName(stat));
    const heads = within(table()).getAllByRole("columnheader");
    expect(heads).toHaveLength(before);
    expect(heads.filter((head) => head.title.startsWith(categoryName(stat)))).toHaveLength(1);
  });

  it("its head pressed again sorts the fewest first", async () => {
    const app = await openWithTotals();
    await chooseStat(GOALS.name);
    await userEvent.click(screen.getByRole("button", { name: sortLabelOf(GOALS_HEAD) }));
    expect(lastAsk(app)[2]).toEqual({ by: "stat", descending: false });
    expect(namesShown()).toEqual(["Saka", "Rice", "Palmer"]);
  });

  it("shows a total to two decimal places at most", async () => {
    await openWithTotals();
    await chooseStat(XG.name);
    expect(statCells()).toEqual(["4.5", "1.23", "0"]);
  });

  it("stays shown while another column sorts the list", async () => {
    const app = await openWithTotals();
    await chooseStat(GOALS.name);
    await userEvent.click(screen.getByRole("button", { name: sortLabelOf(columns.name) }));
    expect(lastAsk(app).slice(2, 4)).toEqual([{ by: "name", descending: false }, GOALS.stat]);
    expect(statCells()).toEqual(["5", "2", "0"]);
  });

  it("offers the site set's own stats in a group above the feeds' (#910), and shows one chosen", async () => {
    const OWN = { stat: "league:involvements", name: "Involvements", shortCode: "INV" };
    const app = await openOnAll({ ...HELD, ownStats: [OWN], totals: { [RICE.playerId]: { [OWN.stat]: 1.5 }, [PALMER.playerId]: { [OWN.stat]: 3 } } });
    const picker = await screen.findByRole("combobox", { name: statLabel });
    const groups = within(picker).getAllByRole("group");
    expect(groups.map((group) => group.getAttribute("label"))).toEqual([ownStatsGroupWords, ...Object.values(statKindWords)]);
    expect(within(groups[0]).getAllByRole("option").map((option) => option.textContent)).toEqual([OWN.name]);
    expect(optionsIn(groups.slice(1)).sort()).toEqual(OFFERED_STATS.map((each) => each.name).sort());

    await chooseStat(OWN.name);
    expect(lastAsk(app).slice(2, 4)).toEqual([{ by: "stat", descending: true }, OWN.stat]);
    expect(statCells()).toEqual(["3", "1.5", "0"]);
    expect(screen.getByRole("button", { name: sortLabelOf({ short: OWN.shortCode, long: OWN.name }) })).toBeTruthy();
  });

  it("leads with the stats the site's set scores, in its order, the rest grouped by kind (S19.5)", async () => {
    const OWN = { stat: "league:involvements", name: "Involvements", shortCode: "INV" };
    const ASSISTS = STAT_CATALOGUE.find((each) => each.stat === "assists")!;
    const SCORED = [GOALS.stat, OWN.stat, ASSISTS.stat];
    await openOnAll({ ...HELD, ownStats: [OWN], scored: SCORED });
    const groups = within(await screen.findByRole("combobox", { name: statLabel })).getAllByRole("group");
    expect(groups.map((group) => group.getAttribute("label"))).toEqual([scoredGroupWords, ...Object.values(statKindWords)]);
    expect(optionsIn(groups.slice(0, 1))).toEqual([GOALS.name, OWN.name, ASSISTS.name]);
    const rest = optionsIn(groups.slice(1));
    expect(rest.sort()).toEqual(OFFERED_STATS.filter((each) => !SCORED.includes(each.stat)).map((each) => each.name).sort());
    expect(optionsIn(groups.slice(1, 2))).toContain(XG.name);
    expect(optionsIn(groups.slice(4, 5))).toContain("Saves");
  });

  it("none chosen again drops the column, and a sort by it goes back to points", async () => {
    const app = await openWithTotals();
    await chooseStat(GOALS.name);
    await chooseStat(noStatWords);
    expect(lastAsk(app).slice(2, 4)).toEqual([{ by: "points", descending: true }, null]);
    expect(screen.queryByRole("button", { name: sortLabelOf(GOALS_HEAD) })).toBeNull();
  });
});
