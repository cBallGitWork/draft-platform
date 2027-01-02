import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { cardLinesIn } from "../positions/playerLines";
import { playerPositionsNow } from "../positions/playerPositions";
import { leagueGameweeksPointsIn } from "../scouting/period";
import { memberOf, teamIn } from "../shared/leagueAccess";
import { FORM_GAMEWEEKS } from "../squads/squadLimits";
import { squadIds } from "../squads/squadPlace";
import { squadSeasonPointsIn } from "../stats/squadSeasonPoints";

// What a squad's men have scored, for Trades' New offer tab (spec/08 `S08.41`) and the offer opened
// on Offers (`S08.53`): each one's season points and his points in the last finished gameweeks,
// whoever held him then. Read a squad at a time, the two on screen, so the Trades screen's own read
// never prices the whole league.

const playerFigures = v.object({
  playerId: v.number(),
  /** His season points in the league, as his card adds them up; null ("—") while none is priced. */
  seasonPoints: v.union(v.number(), v.null()),
  /** His points in each of the last FORM_GAMEWEEKS finished gameweeks, oldest first, fewer while
   *  fewer have finished; null ("—") for one he didn't play. */
  form: v.array(v.union(v.number(), v.null())),
});
export type PlayerFigures = Infer<typeof playerFigures>;

/** The team's squad's points and form. Refused to anyone outside the league, or for a team not in it. */
export const ofTeam = query({
  args: { leagueId: v.id("leagues"), teamId: v.id("teams") },
  returns: v.array(playerFigures),
  handler: async (ctx, { leagueId, teamId }): Promise<PlayerFigures[]> => {
    await memberOf(ctx, leagueId);
    await teamIn(ctx, leagueId, teamId);
    const codes = await squadIds(ctx, teamId);
    const { positionsOf } = await playerPositionsNow(ctx, leagueId);
    const lineOf = await cardLinesIn(ctx, leagueId);
    const seasonPointsOf = await squadSeasonPointsIn(ctx, leagueId, codes);
    const { pointsIn } = await leagueGameweeksPointsIn(ctx, leagueId, FORM_GAMEWEEKS, codes);
    return Promise.all(
      codes.map(async (code) => {
        const [positions, line] = await Promise.all([positionsOf(code), lineOf(code)]);
        return { playerId: code, seasonPoints: seasonPointsOf(code, positions, line), form: pointsIn.map((of) => of(code, positions, line)) };
      }),
    );
  },
});
