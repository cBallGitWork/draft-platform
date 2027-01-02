import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { scoreOf } from "../football/matches/matchScores";
import { begunGameweeks, tableGameweek } from "../gameweekScorer/gameweekScores";
import { leagueReads } from "../gameweekScorer/teamGameweek";
import { seasonRules } from "../rules/rulesHistory";
import { isClassic } from "../rules/gameMode";
import { scoredUnderName } from "../scoring/scoredUnder";
import { leagueVersionByGameweek } from "../scoring/siteVersions";
import { leagueLabel, logFailure } from "../shared/errors";
import { managerOf } from "../shared/leagueAccess";
import { findClubById } from "../football/clubs/players";
import { readOnce } from "../shared/readOnce";
import { matchBreakdown } from "./matchupShape";
import { breakdownOf } from "./slotParts";

// A player's Last GW block on My team (spec/12 `S12.44`): his last gameweek in the manager's own
// lineup, each match as the matchup's breakdown has it, scored by the table's own scorer
// (matchup.ts), so the block, the matchup and the table never disagree.

export const lastGameweek = v.union(
  /** No gameweek has begun yet. */
  v.object({ kind: v.literal("notBegun") }),
  /** The gameweek begun last, with him in none of its lineup: signed since, say. */
  v.object({ kind: v.literal("notInLineup"), gameweek: v.number() }),
  v.object({ kind: v.literal("unscored"), gameweek: v.number(), reason: v.string() }),
  v.object({ kind: v.literal("scored"), gameweek: v.number(), version: v.union(v.string(), v.null()), breakdown: v.array(matchBreakdown) }),
);
export type LastGameweek = Infer<typeof lastGameweek>;

/** The caller's player's last gameweek: the latest begun, as the Squad tab's Last column counts it. */
export const ofPlayer = query({
  args: { leagueId: v.id("leagues"), playerId: v.number() },
  returns: lastGameweek,
  handler: async (ctx, { leagueId, playerId }): Promise<LastGameweek> => {
    const { league, team } = await managerOf(ctx, leagueId);
    const gameweek = (await begunGameweeks(ctx, league)).at(-1);
    if (gameweek === undefined) return { kind: "notBegun" };
    try {
      const versionIn = await leagueVersionByGameweek(ctx, leagueId);
      const season = await seasonRules(ctx, leagueId);
      const inGameweek = await tableGameweek(ctx, await leagueReads(ctx, league, season, (each) => versionIn(each).set), gameweek, [team._id]);
      const scored = await inGameweek.slotsOf(team._id);
      const slot = [...scored.team.starters, ...scored.team.bench].find((each) => each.playerId === playerId);
      if (slot === undefined) return { kind: "notInLineup", gameweek };
      const reads = { club: readOnce((code: number) => findClubById(ctx, code)), score: readOnce((fixtureId: number) => scoreOf(ctx, fixtureId)) };
      const breakdown = await breakdownOf(ctx, leagueId, inGameweek.set, reads, slot, scored.matchesOf.get(playerId) ?? [], scored.instructions);
      return { kind: "scored", gameweek, version: scoredUnderName(isClassic(season.inGameweek(gameweek)), versionIn(gameweek).name), breakdown };
    } catch (error) {
      return { kind: "unscored", gameweek, reason: logFailure(`${leagueLabel(league)} can't score ${team.name}'s player ${playerId} in gameweek ${gameweek}`, error) };
    }
  },
});
