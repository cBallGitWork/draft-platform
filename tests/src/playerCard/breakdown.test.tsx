// A match's breakdown on the player card says why each category scored what it did (spec/14, On
// screen; #797): the stat, the rule's value for his area or position, a points limit or minutes
// rule that cut it, and the version of the site's scoring it was scored under. The words come
// from the scoring rows the server sends, never written apart from them.

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CLASSIC_SET_NAME } from "../../../convex/scoring/scoredUnder";
import type { PlayedMatch, PlayerCard } from "../../../src/playerCard/seam";
import { breakdownLabel, roleLineLabel, RULED_GOALS_LABEL } from "../../../src/playerCard/words";
import { STAT_POINTS_WORDS, TOTAL_WORDS } from "../../../src/shared/words";
import { scoredUnderWords } from "../../../src/shared/match/words";
import { AT_ONE, AT_W, breakdownLines, category, openCard, perAction, type Category, type Why } from "../../support/src/playerCardScreen.harness";

/** The card priced at one position, holding one match with these categories and version. */
function cardWith(categories: Category[], version: string | null = "26_27.1"): PlayerCard {
  const match: PlayedMatch = { ...AT_W, version, points: [{ position: "CB", total: 0, categories }] };
  return { ...AT_ONE, matches: [match] };
}

async function linesOf(card: PlayerCard) {
  openCard(card, { cards: [card] });
  // His one match, the newest, is selected as the card opens, so its breakdown shows.
  await screen.findByLabelText(breakdownLabel(AT_W.gameweek));
  return breakdownLines(AT_W.gameweek!);
}

const inDefence = (why: Why): Why => ({ ...why, pricedBy: { by: "area", area: "defence" } });

describe("each line says why", () => {
  it("a per-action rule priced by area: how many, at how much each, and for which area", async () => {
    expect(await linesOf(cardWith([category("goals_scored", "Goals scored", 12, inDefence(perAction(2, 6)))]))).toContain("Goals scored 2 at 6 each for defenders 12");
  });

  it("a per-count rule: how many, and the points for each whole number of them", async () => {
    const saves: Why = { actions: 7, value: { shape: "perCount", every: 3, points: 1 }, pricedBy: { by: "all" }, cut: null };
    expect(await linesOf(cardWith([category("saves", "Saves", 2, saves)]))).toContain("Saves 7, 1 for every 3 2");
  });

  it("stacked bands: each band he reached", async () => {
    const bands: Why = { actions: 14, value: { shape: "bands", earned: [{ atLeast: 10, points: 2 }, { atLeast: 12, points: 1 }] }, pricedBy: { by: "all" }, cut: null };
    expect(await linesOf(cardWith([category("defensive_contribution", "Defensive contribution", 3, bands)]))).toContain("Defensive contribution 14, 2 for 10 or more and 1 for 12 or more 3");
  });

  it("a points limit that held his points says so", async () => {
    const held: Why = { actions: 14, value: { shape: "bands", earned: [{ atLeast: 10, points: 2 }, { atLeast: 12, points: 2 }] }, pricedBy: { by: "all" }, cut: { by: "max", limit: 2 } };
    expect(await linesOf(cardWith([category("defensive_contribution", "Defensive contribution", 2, held)]))).toContain(
      "Defensive contribution 14, 2 for 10 or more and 2 for 12 or more, limited to 2 2",
    );
  });

  it("a least limit says so, with the true minus", async () => {
    const floor: Why = { ...perAction(3, -2), cut: { by: "min", limit: -4 } };
    expect(await linesOf(cardWith([category("own_goals", "Own goals", -4, floor)]))).toContain("Own goals 3 at −2 each, no lower than −4 −4");
  });

  it("landing exactly on a limit says he reached it, though it cost him nothing (#863)", async () => {
    const atMost: Why = { ...perAction(2, 1), cut: { by: "atMax", limit: 2 } };
    const atLeast: Why = { ...perAction(2, -2), cut: { by: "atMin", limit: -4 } };
    const lines = await linesOf(cardWith([category("won_tackle", "Tackles won", 2, atMost), category("own_goals", "Own goals", -4, atLeast)]));
    expect(lines).toContain("Tackles won 2 at 1 each, right on its limit of 2 2");
    expect(lines).toContain("Own goals 2 at −2 each, right on its limit of −4 −4");
  });

  it("a minutes rule that took his points away shows its line at 0, though it earned nothing", async () => {
    const short: Why = { ...inDefence(perAction(1, 4)), cut: { by: "minutes", atLeast: 60 } };
    expect(await linesOf(cardWith([category("clean_sheets", "Clean sheets", 0, short)]))).toContain("Clean sheets 1 at 4 each for defenders, but none under 60 minutes 0");
  });

  it("a rule priced by position names the position", async () => {
    const atCb: Why = { ...perAction(1, 3), pricedBy: { by: "position", position: "CB" } };
    expect(await linesOf(cardWith([category("assists", "Assists", 3, atCb)]))).toContain("Assists 1 at 3 each for CB 3");
  });
});

describe("the version it was scored under", () => {
  it("names the site's version", async () => {
    expect((await linesOf(cardWith([category("goals_scored", "Goals scored", 5)], "26_27.3"))).at(-1)).toBe(scoredUnderWords("26_27.3"));
    expect(scoredUnderWords("26_27.3")).toBe("Scored under version 26_27.3");
  });

  // "31 on the site's ranking" showed its working, and so did this line (Craig, 30 Dec 2026).
  it("S14.45 names no version before the scoring's first change, when there is only one", async () => {
    const lines = await linesOf(cardWith([category("goals_scored", "Goals scored", 5)], null));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^Goals scored/);
  });

  it("S22.13 in a classic league names classic's own set, never a site version", async () => {
    const lines = await linesOf(cardWith([category("goals_scored", "Goals scored", 5)], CLASSIC_SET_NAME));
    expect(lines.at(-1)).toBe(scoredUnderWords(CLASSIC_SET_NAME));
    expect(lines.join(" ")).not.toMatch(/version|first scoring set/);
  });
});

describe("his goals the site ruled the assist of", () => {
  const card: PlayerCard = { ...AT_ONE, matches: [AT_W] };
  const ruledGoals = new Map([
    [
      AT_W.fixtureCode,
      [
        { minute: "13'", assist: { underReview: true, assister: null, reason: null } },
        { minute: "60'", assist: { underReview: false, assister: "Muñoz", reason: "last pass" } },
      ],
    ],
  ]);

  it("S24.18: each says under review, then the man and why, under the match's breakdown", async () => {
    openCard(card, { cards: [card], ruledGoals });
    const list = await screen.findByRole("list", { name: RULED_GOALS_LABEL });
    expect(within(list).getAllByRole("listitem").map((line) => line.textContent)).toEqual(["Goal 13': assist under review", "Goal 60': assist Muñoz (last pass)"]);
  });

  it("S24.18: a match he didn't score in asks for none", async () => {
    const goalless = { ...card, matches: [{ ...AT_W, stats: { minutes: 90 } }] };
    const app = openCard(goalless, { cards: [goalless], ruledGoals });
    await screen.findByLabelText(breakdownLabel(AT_W.gameweek));
    expect(app.playerCard.useRuledGoals).not.toHaveBeenCalled();
    expect(screen.queryByRole("list", { name: RULED_GOALS_LABEL })).toBeNull();
  });
});

// SPEC.md's Glossary, Total: "his base points and role adjustment together in that match" (Craig,
// 19 Nov 2026), on his card as on the matchup (#5055); his season points stay stat points (S12.52).
describe("the Total under the breakdown", () => {
  const role = { name: "Pressing 10", points: -2, sides: [{ points: -2, lines: [{ stat: "fouls", name: "Fouls", actions: 3 }] }] };
  const instructions = [{ name: "Press high", points: -4, sides: [] }];
  const started: PlayedMatch = { ...AT_W, points: [{ ...AT_W.points[0], total: 6 }], role, instructions, forTeam: 0 };
  /** The breakdown's line starting with `words`, as it reads. */
  const lineOf = (words: string) => breakdown().getByText(words).parentElement!.textContent;
  /** The breakdown's panel, apart from the game log, whose points' head says "Stat points" too (S12.110). */
  const breakdown = () => within(screen.getByLabelText(breakdownLabel(AT_W.gameweek)).closest("section")!);

  async function openWith(match: PlayedMatch) {
    openCard(AT_ONE, { cards: [{ ...AT_ONE, matches: [match] }] });
    await screen.findByLabelText(breakdownLabel(AT_W.gameweek));
  }

  it("Glossary Total: a started man's is what his team got, his stat points, role and instructions listed above it", async () => {
    await openWith(started);
    expect(lineOf(STAT_POINTS_WORDS)).toBe(`${STAT_POINTS_WORDS} 6`);
    expect(screen.getByLabelText(roleLineLabel("Pressing 10")).textContent).toBe("Role points, Pressing 10: −2 (−2: 3 fouls)");
    expect(screen.getByLabelText("Press high").textContent).toBe("Press high: −4");
    expect(lineOf(TOTAL_WORDS)).toBe(`${TOTAL_WORDS} 0`);
  });

  it("S12.52: a benched man's has no Stat points line and totals his stat points", async () => {
    await openWith(AT_W);
    expect(breakdown().queryByText(STAT_POINTS_WORDS)).toBeNull();
    expect(lineOf(TOTAL_WORDS)).toBe(`${TOTAL_WORDS} 11`);
  });

  it("S12.52: an overridden match shows the override alone, the lot replaced", async () => {
    await openWith({ ...started, forTeam: 9, override: { points: 9, reason: "A goal the feed gave someone else" } });
    expect(breakdown().queryByText(STAT_POINTS_WORDS)).toBeNull();
    expect(screen.queryByLabelText("Press high")).toBeNull();
    expect(screen.queryByText(TOTAL_WORDS)).toBeNull();
  });
});
