// The seam for My team's Tactics tab (#14): what it reads and asks. My team's seam holds it
// (../seam.ts). Convex fills it in live (liveTactics.ts); the preview and the tests hand the screen
// their own.

import type { Id } from "../../../convex/_generated/dataModel";
import type { HeldDescription } from "../../../convex/guide/formationEntries";
import type { InstructionPair } from "../../../convex/lineup/instructions";
import type { BasedOn } from "../../../convex/lineup/lineupRows";
import type { Area, Cell } from "../../../convex/lineup/pitch";
import type { RoleCard } from "../../../convex/lineup/roleCardShape";
import type { RoleSeason } from "../../../convex/lineup/roleSeasonFigures";
import type { Formation } from "../../../convex/lineup/roles";
import type { OpenTactics, Tactics } from "../../../convex/lineup/tactics";
import type { Change } from "../../shared/refusal";
import type { EditedLineup } from "./lineupEdits";
import type { Plan } from "./savedPlans";

export type { OpenTactics, Plan, Tactics };

export type LineupChanges = {
  /** Saves the manager's own team's lineup, from the next gameweek not begun as the server judges
   *  it, made from the lineup `basedOn` says the tab loaded (spec/05 `S05.55`): resolves with that
   *  gameweek, or with the words saying why not. It never rejects. */
  save(leagueId: Id<"leagues">, lineup: EditedLineup, basedOn: BasedOn): Promise<number | string>;
};

export type PlanChanges = {
  /** Saves the slots and the two instructions as the manager's plan `name`, replacing the one he
   *  has by that name: resolves with null once saved, or with the words saying why not. It never
   *  rejects. */
  save(leagueId: Id<"leagues">, name: string, slots: Plan["slots"], instructions: InstructionPair): Change;
  /** Deletes his plan `name`, as `save` answers. */
  remove(leagueId: Id<"leagues">, name: string): Change;
};

export type TacticsSeam = {
  /** The manager's own saved plans, oldest first, live (a hook): undefined while they load. */
  usePlans(leagueId: Id<"leagues">): readonly Plan[] | undefined;
  /** The changes to them (a hook). */
  usePlanChanges(): PlanChanges;
  /** The lineup to set and all it is set from, at `now` (the start of the minute), live (a hook):
   *  undefined while it loads. */
  useTactics(leagueId: Id<"leagues">, now: number): Tactics | undefined;
  /** The changes to it (a hook). */
  useLineupChanges(): LineupChanges;
  /** A starter's role card for his slot `cell` in `formation` (the eleven's cells), at `now`, live
   *  (a hook; #848): undefined while it loads. */
  useRoleCard(leagueId: Id<"leagues">, playerCode: number, cell: Cell, formation: Formation, now: number): RoleCard | undefined;
  /** His season per 90 for the stats his roles in `area` score, ranked, live (a hook; S05.87):
   *  undefined while it loads. */
  useRoleSeason(leagueId: Id<"leagues">, playerCode: number, area: Area): RoleSeason | undefined;
  /** The admin's edits to the formation descriptions, live (a hook; spec/23 S23.7, spec/05 S05.61):
   *  undefined while they load, when the window shows Claude's. */
  useFormationDescriptions(): readonly HeldDescription[] | undefined;
  /** Tells the server the manager opened the tab, once a visit, when it first shows a `gameweek`
   *  (null until then), so Continue stops leading him here for it (spec/12; a hook). A gameweek
   *  that changes while the tab stays open tells nothing. */
  useTacticsOpened(leagueId: Id<"leagues">, gameweek: number | null): void;
};
