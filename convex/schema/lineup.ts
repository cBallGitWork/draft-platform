import { defineTable } from "convex/server";
import { v } from "convex/values";
import { instructionPairShape } from "../lineup/instructionsShape";
import { cellShape } from "../lineup/pitchShape";
import { line } from "./positions";

// Each team's lineup (#8, spec/05): one row for each gameweek it was saved from, its first
// lineup's included, which lineup/lineups.ts picks again on each squad change until the manager
// saves; lineup/lineups.ts writes and reads them.

/** A starter and the cell he stands in: lineup.ts's Placement, its cell checked. */
export const placementShape = cellShape.extend({
  playerCode: v.number(),
  /** The role he plays (lineup/roles.ts), absent until given: the slot's first (#10). */
  role: v.optional(v.string()),
  /** In a classic league, his line as the lineup was set, kept while he starts in it
   *  (lineup/standing.ts `withLinesSet`; spec/22 `S22.6`, #4496). Absent from a row before it. */
  line: v.optional(line),
});

/** A slot of a saved plan: its cell and the role it plays. */
export const planSlotShape = cellShape.extend({ role: v.string() });

export const lineupTables = {
  lineups: defineTable({
    leagueId: v.id("leagues"),
    teamId: v.id("teams"),
    fromGameweek: v.number(),
    starters: v.array(placementShape),
    /** Player codes, in the order auto-subs use. */
    bench: v.array(v.number()),
    /** True while it is the team's first lineup, picked from its squad and picked again as the
     *  squad changes (lineups.ts); absent once its manager has saved one. */
    firstLineup: v.optional(v.literal(true)),
    /** The classic formation its manager picked (lineup/classicFormations.ts), its name, until he picks
     *  another formation; its starters and instructions say whether he has changed it since (#991).
     *  Saved data, so its key stays `classic` (#1620). */
    classic: v.optional(v.string()),
    /** The team's attacking and defensive instruction by key (spec/05, Team instructions; #990);
     *  absent until its manager picks: the formation's defaults (lineup/instructions.ts). */
    instructions: v.optional(instructionPairShape),
    /** The starters its manager saved it with out of position, left where they stood after losing
     *  one (lineup/lineup.ts `withUnmovedSetAside`; #1589): a save after this row's gameweek must
     *  move them. Absent when none. */
    keptOutOfPosition: v.optional(v.array(v.number())),
    /** Who started when the manager last set the lineup, held once a signing, a drop, a trade or
     *  the auto team has changed who starts, until he saves again: what Tactics says came in and
     *  dropped out (spec/05 `S05.88`). */
    managersEleven: v.optional(v.array(v.number())),
    /** Starters gone from the squad whom the manager's save kept in the slot each left, as nobody
     *  left could play it (lineup/lineups.ts `save`; spec/05 `S05.49`, #4203): the slot stays in
     *  the shape, and never switches the auto team on while nobody fits it. Absent when none. */
    savedGaps: v.optional(v.array(v.number())),
    /** The last shape no preset has that the row stood in before its manager saved over it, as a
     *  man coming on for one who left can leave it (spec/05 `S05.76`), carried through each save: a
     *  save back to it, as Undo makes, stands (lineup/lineups.ts `save`; #4296). Absent when none. */
    subsShape: v.optional(v.array(cellShape)),
    /** The lineup as the manager left it, held once the auto team has changed it, with each signing,
     *  drop and trade since made to it too: at each deadline the auto team starts from it, so a man
     *  it swapped out goes back in once he is fit (spec/09 `S09.16`). Absent while the row is his. */
    asLeft: v.optional(
      v.object({ starters: v.array(placementShape), bench: v.array(v.number()), classic: v.optional(v.string()), savedGaps: v.optional(v.array(v.number())) }),
    ),
    /** Marks the write that left the row as it is, a new one each write (lineup/lineupRows.ts
     *  `writeRowFor`), with the saving tab's own mark first, so a Tactics tab can tell another
     *  tab's save from its own (spec/05 `S05.55`; #2350). Absent from a row not written since. */
    edit: v.optional(v.string()),
  }).index("by_leagueId_and_teamId_and_fromGameweek", ["leagueId", "teamId", "fromGameweek"]),
  /** Each team's saved plans (spec/05, Saved plans; #992): a formation and every slot's role, by
   *  name, never players. lineup/savedPlans.ts writes and reads them. */
  savedPlans: defineTable({
    leagueId: v.id("leagues"),
    teamId: v.id("teams"),
    name: v.string(),
    /** One per starter's slot, each with the role it plays (lineup/roles.ts). */
    slots: v.array(planSlotShape),
    /** Its attacking and defensive instruction by key (spec/05, Saved plans; #990): absent from a
     *  plan saved before them, which loads as a formation change does (lineup/instructions.ts). */
    instructions: v.optional(instructionPairShape),
  }).index("by_leagueId_and_teamId_and_name", ["leagueId", "teamId", "name"]),
  /** Each gameweek Away mode set a team's lineup, as its deadline passed (lineup/awayGameweeks.ts;
   *  #5057): what the matchup marks, so switching it on or off later never moves a gameweek gone.
   *  One row a league, gameweek and team; none before #5057. */
  awayGameweeks: defineTable({
    leagueId: v.id("leagues"),
    gameweek: v.number(),
    teamId: v.id("teams"),
  }).index("by_leagueId_and_gameweek_and_teamId", ["leagueId", "gameweek", "teamId"]),
};
