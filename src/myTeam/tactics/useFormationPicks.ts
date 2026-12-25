import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { keptOrSwitched, type InstructionPair, type Side } from "../../../convex/lineup/instructions";
import { switchedWords } from "../../../convex/lineup/instructionsWords";
import { onClassicFormation } from "./classicFormationLineup";
import { withInstruction, withRole, type EditedLineup, type MoveRules, type PresetShape, type RatingsOf } from "./lineupEdits";
import { changesIn } from "./quickPick";
import { reshaped, type RememberedRoles } from "./reshape";
import type { OpenTactics, TacticsSeam } from "./seam";
import type { useLineupEdits } from "./useLineupEdits";
import { useSavedPlans } from "./useSavedPlans";
import { inOutWords } from "./words";

/** What the Tactics toolbar and the formation window pick (spec/05): a preset, a classic formation, a saved
 *  plan, one side's team instruction or a starter's role, each a move on `edits` that puts down the player in hand
 *  (`putDown`) first. */
export function useFormationPicks({
  leagueId,
  seam,
  tactics,
  edits,
  instructions,
  inUse,
  rules,
  ratingsOf,
  nameOf,
  putDown,
}: {
  leagueId: Id<"leagues">;
  seam: Pick<TacticsSeam, "usePlans" | "usePlanChanges">;
  tactics: OpenTactics;
  edits: ReturnType<typeof useLineupEdits>;
  /** The two instructions in force. */
  instructions: InstructionPair;
  /** The preset the eleven stand in, by name; none while on a classic formation. */
  inUse: string | null;
  rules: MoveRules;
  ratingsOf: RatingsOf;
  nameOf(playerCode: number): string;
  putDown(): void;
}) {
  const { draft } = edits;
  /** The role last picked for each man while Tactics is open, which a change of formation gives him
   *  back where his slot offers it again (spec/05 `S05.85`). A classic formation or a saved plan
   *  brings its own roles, so its lineup's roles replace every one. */
  const [remembered, setRemembered] = useState<RememberedRoles>(new Map());
  const rememberRolesOf = (lineup: EditedLineup) =>
    setRemembered(new Map(lineup.starters.flatMap(({ playerCode, role }) => (role === undefined ? [] : [[playerCode, role] as const]))));
  /** The lineup with a role picked on a starter's role card, remembered for him until another
   *  replaces it. */
  const pickRole = (playerCode: number, role: string) => {
    setRemembered(new Map(remembered).set(playerCode, role));
    return withRole(draft, playerCode, role);
  };
  /** Who a change of formation brought into the eleven and who it dropped, as Best XI says it
   *  (`S05.80`), then the words for any instruction it switched: null for neither. */
  const saidOf = (next: EditedLineup, switched: string | null = null) => {
    const { cameIn, droppedOut } = changesIn(draft, next);
    const lines = [inOutWords({ cameIn: cameIn.map(nameOf), droppedOut: droppedOut.map(nameOf) }), switched].filter((line) => line !== null);
    return lines.length === 0 ? null : lines.join(" ");
  };
  /** The pitch reshaped to a preset, or a plan loaded on its own pair (spec/05; #990): an instruction
   *  the new shape offers stays, one it blocks switches to its default. */
  const reshapeTo = (preset: PresetShape, next: EditedLineup, said: string | null = null) => {
    putDown();
    const { pair, switched } = keptOrSwitched(next.instructions ?? instructions, preset.cells, tactics.presets, tactics.instructions);
    const lineup = { ...next, instructions: pair };
    edits.reshape(preset.name, lineup, saidOf(lineup, switchedWords(switched)), said);
  };
  /** A preset picked reshapes the pitch, keeping the players (spec/05; Craig, 26 Oct 2026). */
  const pickPreset = (name: string) => {
    const preset = tactics.presets.find((each) => each.name === name);
    if (preset !== undefined) reshapeTo(preset, reshaped(draft, preset.cells, rules, ratingsOf, remembered));
  };
  /** A classic formation picked sets its shape, every slot's role and its instructions (spec/05;
   *  #991). */
  const pickClassicFormation = (name: string) => {
    const classicFormation = tactics.classicFormations.find((each) => each.name === name);
    if (classicFormation === undefined) return;
    putDown();
    const lineup = onClassicFormation(draft, classicFormation, rules, ratingsOf);
    rememberRolesOf(lineup);
    edits.reshape(name, lineup, saidOf(lineup));
  };
  /** One side's team instruction picked (spec/05, Team instructions). */
  const pickInstruction = (side: Side, key: string) => {
    putDown();
    edits.edit(withInstruction(draft, instructions, side, key));
  };
  const plans = useSavedPlans({
    leagueId,
    seam,
    draft,
    instructions,
    presets: tactics.presets,
    inUse,
    rules,
    ratingsOf,
    onLoad: (preset, lineup, said) => {
      rememberRolesOf(lineup);
      reshapeTo(preset, lineup, said);
    },
  });
  return { pickPreset, pickClassicFormation, pickInstruction, pickRole, remembered, plans };
}
