import type { MutationCtx } from "../_generated/server";
import { recordedGameweeksOf, recordGameweekFinal, recordGameweekStarts } from "../gameweeks/gameweekStarts";
import { scheduledMatches } from "../gameweeks/leagueDeadlines";

// When each gameweek first went final, which a scoring fix stops reaching it at (siteVersions.ts's
// `versionInGameweek`; spec/14 S14.39, S14.41). The match locks record it (stats/gameweekFinals.ts),
// kept on the gameweek's recorded start (gameweeks/gameweekStarts.ts).

/** Records that `gameweek` went final at `at`, the first time only; returns whether this was it. */
export async function recordFinal(ctx: MutationCtx, gameweek: number, at: number): Promise<boolean> {
  return recordGameweekFinal(ctx, await scheduledMatches(ctx), gameweek, at);
}

/** Each begun gameweek of the season held with no moment it went final, by number, with its first
 *  kickoff: every start passed recorded first. */
export async function gameweeksWithNoFinal(ctx: MutationCtx): Promise<{ gameweek: number; firstKickoff: number }[]> {
  const matches = await scheduledMatches(ctx);
  await recordGameweekStarts(ctx, matches, Date.now());
  return [...(await recordedGameweeksOf(ctx, matches))]
    .filter(([, { finalAt }]) => finalAt === undefined)
    .map(([gameweek, { firstKickoff }]) => ({ gameweek, firstKickoff }));
}
