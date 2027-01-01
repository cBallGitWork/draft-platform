// The match page's marks on the matchup's shirts (spec/10 S10.35): a ball a goal, a boot an assist
// and a card a booking, on both sides and the bench, read out on the tile, over the matches his
// points count.

import { screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import type { MatchBreakdown } from "../../../convex/matchup/matchupShape";
import type { MatchMarks } from "../../../convex/match/matchMarks";
import { benchLabel, marksWords, sidePitchLabel } from "../../../src/matchup/words";
import { markLabels } from "../../../src/shared/match/words";
import { finished, headToHead, slot, teamSide } from "../../support/src/matchup.harness";
import { openMatchup } from "../../support/src/matchupScreen.harness";

const NONE: MatchMarks = { goals: 0, assists: 0, yellowCards: 0, redCards: 0 };
const match = (marks: Partial<MatchMarks> | null, counted = true): MatchBreakdown => ({
  fixtureCode: 1,
  kickoff: null,
  home: "ARS",
  away: "CHE",
  homeName: "Arsenal",
  awayName: "Chelsea",
  score: null,
  points: 2,
  minutes: 90,
  counted,
  categories: [],
  override: null,
  ...(marks !== null && { marks: { ...NONE, ...marks } }),
});
const playedMan = (name: string, breakdown: MatchBreakdown[], rest: Parameters<typeof slot>[1] = {}) => slot(name, { status: finished, points: 2, breakdown, ...rest });

/** A man's tile in the list called `list`, and the marks drawn in each corner of his shirt, by name. */
const tileIn = (list: string, name: string) => within(screen.getByRole("list", { name: list })).getByRole("listitem", { name: new RegExp(`^${name},`) });
const marksOn = (tile: HTMLElement) =>
  Object.fromEntries([...tile.querySelectorAll<HTMLElement>("[data-marks]")].map((corner) => [corner.dataset.marks, [...corner.children].map((mark) => mark.getAttribute("aria-label"))]));

it("S10.35: marks a man's goals, assists and cards on his shirt on both sides and the bench, one mark each, and reads them out", async () => {
  const team = teamSide("Team 1", [playedMan("Saka", [match({ goals: 2, assists: 1, yellowCards: 1 })]), playedMan("Rice", [match(null)], { area: "defence" })], [playedMan("Nwaneri", [match({ assists: 1 })], { counts: false })]);
  openMatchup({ matchup: headToHead({ kind: "scored", team, opponent: teamSide("Team 2", [playedMan("Palmer", [match({ redCards: 1 })])], []) }) });
  await screen.findByRole("list", { name: sidePitchLabel("Team 1") });

  const saka = tileIn(sidePitchLabel("Team 1"), "Saka");
  expect(marksOn(saka)).toEqual({ left: [markLabels.goals, markLabels.goals], right: [markLabels.assists, markLabels.yellowCards] });
  expect(saka.getAttribute("aria-label")).toContain("2 goals, assist, yellow card");
  expect(marksOn(tileIn(sidePitchLabel("Team 1"), "Rice"))).toEqual({});
  expect(marksOn(tileIn(benchLabel("Team 1"), "Nwaneri"))).toEqual({ left: [markLabels.assists] });
  expect(marksOn(tileIn(sidePitchLabel("Team 2"), "Palmer"))).toEqual({ left: [markLabels.redCards] });
});

it("S10.35: adds up a double gameweek's two matches, and leaves out one his points don't count", async () => {
  const both = playedMan("Saka", [match({ goals: 1 }), match({ goals: 1 })]);
  const best = playedMan("Palmer", [match({ goals: 1 }), match({ goals: 3 }, false)]);
  openMatchup({ matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [both], []), opponent: teamSide("Team 2", [best], []) }) });
  await screen.findByRole("list", { name: sidePitchLabel("Team 1") });
  expect(tileIn(sidePitchLabel("Team 1"), "Saka").getAttribute("aria-label")).toContain(marksWords({ ...NONE, goals: 2 }));
  expect(marksOn(tileIn(sidePitchLabel("Team 2"), "Palmer"))).toEqual({ left: [markLabels.goals] });
});

it("S10.35: more than four marks are one of each kind with its count, in one row", async () => {
  const haaland = playedMan("Haaland", [match({ goals: 4, assists: 2, yellowCards: 1, redCards: 1 })]);
  const saka = playedMan("Saka", [match({ goals: 5 })]);
  openMatchup({ matchup: headToHead({ kind: "scored", team: teamSide("Team 1", [haaland], []), opponent: teamSide("Team 2", [saka], []) }) });
  await screen.findByRole("list", { name: sidePitchLabel("Team 1") });
  const cornersOf = (tile: HTMLElement) =>
    Object.fromEntries([...tile.querySelectorAll<HTMLElement>("[data-marks]")].map((corner) => [corner.dataset.marks, [...corner.children].map((mark) => mark.getAttribute("aria-label") ?? mark.textContent)]));
  expect(cornersOf(tileIn(sidePitchLabel("Team 1"), "Haaland"))).toEqual({ left: [markLabels.goals, "4", markLabels.yellowCards], right: [markLabels.assists, "2", markLabels.redCards] });
  expect(cornersOf(tileIn(sidePitchLabel("Team 2"), "Saka"))).toEqual({ left: [markLabels.goals, "5"] });
});
