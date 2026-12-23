import { expect, test } from "vitest";
import { HELD_STATS } from "../../../convex/football/sportmonks/sportmonksPlayerStats";
import { CLASSIC_SCORING } from "../../../convex/scoring/classicScoring";
import { FIRST_INSTRUCTION_SCORING } from "../../../convex/scoring/draftedInstructionScoring";
import { FIRST_SCORING_WITH_ROLES } from "../../../convex/scoring/draftedRoleAdjustments";
import type { StoredScoringSet } from "../../../convex/scoring/scoringSetShape";

// Every stat any starting value scores is one Sportmonks sends or we work out (spec/05 S05.37), so
// none quietly scores nothing: the base rules, the roles, the instructions and classic's rules.

/** What each rule, role and instruction of a set scores that no match record holds, an own stat
 *  followed to the stats it is made of. */
function unsentStats(set: StoredScoringSet): [scoredBy: string, stat: string][] {
  const scored: [string, string][] = [
    ...set.rules.map(({ stat }): [string, string] => ["rules", stat]),
    ...(set.roles ?? []).flatMap(({ role, bonus, cost }) => [...bonus.parts, ...cost.parts].map(({ stat }): [string, string] => [role, stat])),
    ...(set.instructions ?? []).flatMap(({ instruction, lines }) => lines.flatMap(({ stats }) => stats.map(({ stat }): [string, string] => [instruction, stat]))),
  ];
  const madeOf = new Map((set.ownStats ?? []).map(({ stat, parts }) => [stat, parts.map((part) => part.stat)]));
  return scored.flatMap(([by, stat]) => (madeOf.get(stat) ?? [stat]).map((each): [string, string] => [by, each])).filter(([, stat]) => !HELD_STATS.has(stat));
}

test("S05.37: every stat the site's rules, roles and instructions score is one Sportmonks sends or we work out", () => {
  expect(unsentStats({ ...FIRST_SCORING_WITH_ROLES, instructions: [...FIRST_INSTRUCTION_SCORING] })).toEqual([]);
});

test("every stat classic scores is one Sportmonks sends or we work out", () => {
  expect(unsentStats(CLASSIC_SCORING)).toEqual([]);
});
