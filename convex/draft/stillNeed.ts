import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { areaShape, slotPosition } from "../lineup/pitchShape";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { areasShort, minimumAreas } from "../squads/areaMinimums";
import { draftsUnder } from "./draftLegal";
import type { StartedDraft } from "./draftRow";
import { positionsShort } from "./fieldsEleven";

// What a team must still draft: the draft room's board reads it for the caller's own team
// (draftBoard.ts), and the commissioner's panel for the team on the clock (draftCommissioner.ts).

export const teamNeeds = v.object({
  /** While the draft is live, each area the team is still short of its minimum in, back to front,
   *  and by how many (S04.48): under the squad rules the draft started under, each pick at the
   *  positions he had when drafted (S04.27), one who plays two areas in whichever helps. Empty once
   *  every minimum is met and in a league with no minimums. */
  stillNeed: v.array(v.object({ area: areaShape, count: v.number() })),
  /** Each position the team lacks to field eleven, back to front, and how many, in the formation it
   *  is nearest to filling, the league's first on a tie. The title bar names them only once
   *  `stillNeed` is empty (S04.76); an attacking midfielder's panel reads them from the first round
   *  (S04.83). Empty once it can field eleven and in a classic league. */
  stillNeedForEleven: v.array(v.object({ position: slotPosition, count: v.number() })),
});
export type TeamNeeds = Infer<typeof teamNeeds>;

/** A team with nothing to draft: before the start, once it is over, and for no team. */
export const NO_NEEDS: TeamNeeds = { stillNeed: [], stillNeedForEleven: [] };

/** What the team that made `picks` must still draft. It goes by its picks' own saved positions: a
 *  drafted man always has one (S04.34), so today's aren't read, as every pick reruns this. */
export function needsOf(picks: readonly Pick<Doc<"draftPicks">, "positions">[], rules: LeagueRules, started: StartedDraft): TeamNeeds {
  const { squad, formations } = draftsUnder(rules, started);
  const minimums = squad.minimumByArea;
  const short =
    minimums === null
      ? []
      : areasShort(
          picks.map(({ positions }) => minimumAreas(positions, null)),
          minimums,
        );
  return {
    stillNeed: short.map(({ area, players, minimum }) => ({ area, count: minimum - players })),
    stillNeedForEleven: positionsShort(picks, formations),
  };
}
