import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { keptOrSwitched, type InstructionPair, type Side } from "../../../convex/lineup/instructions";
import { switchedWords } from "../../../convex/lineup/instructionsWords";
import { onClassicFormation } from "./classicFormationLineup";
import { withInstruction, withRole, type EditedLineup, type MoveRules, sameLineup, type PresetShape, type RatingsOf } from "./lineupEdits";
import { reshaped, type RememberedRoles } from "./reshape";
import type { OpenTactics, TacticsSeam } from "./seam";
import type { useLineupEdits } from "./useLineupEdits";
import { useSavedPlans } from "./useSavedPlans";

/** A team left for another formation, with the roles remembered for his men then (`S05.85`). */
type TeamLeft = { lineup: EditedLineup; remembered: RememberedRoles };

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
  putDown(): void;
}) {
  const { draft } = edits;
  /** The team as it stood in each preset left, with the roles remembered then, by name, and the
   *  lineup the last formation or saved plan picked made (spec/05 `S05.90`): going back to a preset
   *  gives its team and those roles back while nothing else has changed since, as that lineup is
   *  still the one on the pitch. */
  const [visited, setVisited] = useState<{ made: EditedLineup; teams: ReadonlyMap<string, TeamLeft> } | null>(null);
  const teamsLeft = visited !== null && sameLineup(visited.made, draft) ? visited.teams : new Map<string, TeamLeft>();
  /** The role last picked for each man while Tactics is open, which a change of formation gives him
   *  back where his slot offers it again (spec/05 `S05.85`), kept with each move so Undo puts it back
   *  as it stood before the move it takes back. A classic formation or a saved plan brings its own
   *  roles, so its lineup's roles replace every one. */
  const { remembered, remember } = edits;
  const rememberRolesOf = (lineup: EditedLineup) =>
    remember(new Map(lineup.starters.flatMap(({ playerCode, role }) => (role === undefined ? [] : [[playerCode, role] as const]))));
  /** The lineup with a role picked on a starter's role card, remembered for him until another
   *  replaces it. */
  const pickRole = (playerCode: number, role: string) => {
    remember(new Map(remembered).set(playerCode, role));
    return withRole(draft, playerCode, role);
  };
  /** The pitch reshaped to a preset, or a plan loaded on its own pair (spec/05; #990): an instruction
   *  the new shape offers stays, one it blocks switches to its default. */
  const reshapeTo = (preset: PresetShape, next: EditedLineup, said: string | null = null) => {
    putDown();
    const { pair, switched } = keptOrSwitched(next.instructions ?? instructions, preset.cells, tactics.presets, tactics.instructions);
    const lineup = { ...next, instructions: pair };
    edits.reshape(preset.name, lineup, switchedWords(switched), said);
    return lineup;
  };
  /** The teams left so far, and the one on the pitch as its preset's when another formation is
   *  picked over it (`S05.90`): a preset, a classic formation or a saved plan. */
  const withTeamLeft = (into: string) => (inUse === null || inUse === into ? teamsLeft : new Map(teamsLeft).set(inUse, { lineup: draft, remembered }));
  /** The lineup a preset picked leaves: the team he had in it (`S05.90`), else the pitch reshaped. */
  const lineupIn = (preset: PresetShape) => teamsLeft.get(preset.name)?.lineup ?? reshaped(draft, preset.cells, rules, ratingsOf, remembered);
  /** A preset picked reshapes the pitch, keeping the players (spec/05; Craig, 26 Oct 2026), or gives
   *  back the team he had in it with the roles remembered then, as Undo does (#4297). The one
   *  already in use changes nothing. */
  const pickPreset = (name: string) => {
    const preset = tactics.presets.find((each) => each.name === name);
    if (preset === undefined) return;
    const left = teamsLeft.get(name);
    if (left !== undefined) remember(left.remembered);
    setVisited({ made: reshapeTo(preset, lineupIn(preset)), teams: withTeamLeft(name) });
  };
  /** A classic formation picked sets its shape, every slot's role and its instructions (spec/05;
   *  #991). */
  const pickClassicFormation = (name: string) => {
    const classicFormation = tactics.classicFormations.find((each) => each.name === name);
    if (classicFormation === undefined) return;
    putDown();
    const lineup = onClassicFormation(draft, classicFormation, rules, ratingsOf);
    rememberRolesOf(lineup);
    edits.reshape(name, lineup, null);
    setVisited({ made: lineup, teams: withTeamLeft(name) });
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
      // The plan's team replaces any remembered for its preset.
      const teams = new Map(withTeamLeft(preset.name));
      teams.delete(preset.name);
      setVisited({ made: reshapeTo(preset, lineup, said), teams });
    },
  });
  return { pickPreset, pickClassicFormation, pickInstruction, pickRole, lineupIn, plans };
}
