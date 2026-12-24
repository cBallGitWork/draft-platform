import type { Id } from "../../../convex/_generated/dataModel";
import { keptOrSwitched, type InstructionPair, type Side } from "../../../convex/lineup/instructions";
import { switchedWords } from "../../../convex/lineup/instructionsWords";
import { onClassicFormation } from "./classicFormationLineup";
import { withInstruction, type EditedLineup, type MoveRules, type PresetShape, type RatingsOf } from "./lineupEdits";
import { changesIn } from "./quickPick";
import { reshaped } from "./reshape";
import type { OpenTactics, TacticsSeam } from "./seam";
import type { useLineupEdits } from "./useLineupEdits";
import { useSavedPlans } from "./useSavedPlans";
import { inOutWords } from "./words";

/** What the Tactics toolbar and the formation window pick (spec/05): a preset, a classic formation, a saved
 *  plan or one side's team instruction, each a move on `edits` that puts down the player in hand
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
    if (preset !== undefined) reshapeTo(preset, reshaped(draft, preset.cells, rules, ratingsOf));
  };
  /** A classic formation picked sets its shape, every slot's role and its instructions (spec/05;
   *  #991). */
  const pickClassicFormation = (name: string) => {
    const classicFormation = tactics.classicFormations.find((each) => each.name === name);
    if (classicFormation === undefined) return;
    putDown();
    const lineup = onClassicFormation(draft, classicFormation, rules, ratingsOf);
    edits.reshape(name, lineup, saidOf(lineup));
  };
  /** One side's team instruction picked (spec/05, Team instructions). */
  const pickInstruction = (side: Side, key: string) => {
    putDown();
    edits.edit(withInstruction(draft, instructions, side, key));
  };
  const plans = useSavedPlans({ leagueId, seam, draft, instructions, presets: tactics.presets, inUse, rules, ratingsOf, onLoad: reshapeTo });
  return { pickPreset, pickClassicFormation, pickInstruction, plans };
}
