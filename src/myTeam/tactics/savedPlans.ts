// A manager's saved plans on the Tactics tab (spec/05, Saved plans; #992): what saving one takes
// from the pitch, and the pitch a plan loads onto. Pure, so the formation window and its tests read
// them alike. Loading reshapes the pitch keeping the players, as a preset does (reshaped), then
// gives each slot the plan's role. Under the league's rules as they are now (Craig, 6 Nov 2026): a
// plan whose formation is no longer one of the league's presets can't be loaded, and a slot whose
// role it no longer offers takes the player's best-star role, which the line under the toolbar says.

import { SIDES, type InstructionPair } from "../../../convex/lineup/instructions";
import { slotsSetIn } from "../../../convex/lineup/lineup";
import { sameCell, type Cell } from "../../../convex/lineup/pitch";
import { offersRole, roleIn } from "../../../convex/lineup/roles";
import { onSetRole, onStandingCells, presetOfCells, type EditedLineup, type ReshapeRules, type PresetShape as Preset, type RatingsOf } from "./lineupEdits";
import { reshaped } from "./reshape";

/** A saved plan: a formation, each slot's role and both team instructions (#990), by name, never
 *  players. A plan saved before the instructions holds none. */
export type Plan = { name: string; slots: readonly (Cell & { role: string })[]; instructions?: InstructionPair };

/** What Save preset… keeps of the pitch: each slot of its shape, one left empty by a starter gone from
 *  the squad too, and the role played there. */
export const planSlotsOf = (draft: EditedLineup): Plan["slots"] =>
  slotsSetIn(draft).map(({ area, lane, role }) => ({ area, lane, role: roleIn({ area, lane }, role).key }));

/** The saved plan the pitch stands on as it was saved: every slot, its role and, where the plan holds
 *  them, both instructions. What the formation window marks In use. */
export function planOnPitch(plans: readonly Plan[], draft: EditedLineup, inForce: InstructionPair): Plan | undefined {
  const pitch = planSlotsOf(draft);
  return plans.find(
    ({ slots, instructions }) =>
      slots.length === pitch.length &&
      slots.every((slot) => pitch.some((each) => sameCell(each, slot) && each.role === slot.role)) &&
      (instructions === undefined || SIDES.every((side) => instructions[side] === inForce[side])),
  );
}

/** The league's preset a plan stands in, undefined once the league no longer has it. */
export const presetOfPlan = (plan: Plan, presets: readonly Preset[]): Preset | undefined => presetOfCells(plan.slots, presets);

/** The plan loaded onto the pitch: its preset, the lineup it leaves (on the plan's instructions,
 *  where it holds them), and how many of its roles the league no longer offers in their slot. Null
 *  for a plan whose formation is no longer allowed. */
export function loadedPlan(
  draft: EditedLineup,
  plan: Plan,
  presets: readonly Preset[],
  rules: ReshapeRules,
  ratingsOf: RatingsOf,
): { preset: Preset; lineup: EditedLineup; rolesLost: number } | null {
  const preset = presetOfPlan(plan, presets);
  if (preset === undefined) return null;
  const formation = preset.cells;
  const keeps = (slot: Plan["slots"][number]) => offersRole(slot, slot.role, formation);
  const shaped = reshaped(draft, formation, rules, ratingsOf);
  const onPlan = shaped.starters.map((starter) => {
    const slot = plan.slots.find((each) => sameCell(each, starter))!;
    // A slot's role he can't take (spec/05 `S05.29`) goes as one the formation no longer offers does.
    return onSetRole(starter, keeps(slot) ? slot.role : undefined, formation, ratingsOf, rules.positionsOf);
  });
  const starters = onStandingCells(onPlan, ratingsOf, rules.positionsOf);
  // A slot nobody fits stays in the shape, empty, on the plan's role (spec/05 `S05.49`).
  const vacated = shaped.vacated?.map((cell) => {
    const slot = plan.slots.find((each) => sameCell(each, cell))!;
    return keeps(slot) ? { ...cell, role: slot.role } : cell;
  });
  const { instructions } = plan;
  const lineup = { starters, bench: shaped.bench, ...(vacated !== undefined && { vacated }), ...(instructions !== undefined && { instructions }) };
  return { preset, lineup, rolesLost: plan.slots.filter((slot) => !keeps(slot)).length };
}
