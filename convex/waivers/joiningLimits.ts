import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { overMostInSquad } from "../leagues/leagueLimits";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { breaksLimits } from "../squads/limitsCompare";
import { squadCodes } from "../squads/squadPlace";
import { limitsReader, type LimitsBroken } from "../squads/squads";

// Whether a player joining a squad breaks its limits (spec/08, `S08.20`): a claim at the waiver
// run (claimTrial.ts) or a free agent pickup (freeAgents.ts).

/** Whether the player joining the team, `dropCode` going for him if anyone, would break the
 *  squad's limits (`breaksLimits`, ../squads/limitsCompare.ts) or the platform's most in a squad: a claim at the run, or a
 *  free agent pickup (freeAgents.ts). */
export async function joiningBreaksLimits(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  playerCode: number,
  dropCode: number | null,
  squadRules: LeagueRules["squad"] | null,
): Promise<boolean> {
  const squad = await squadCodes(ctx, teamId);
  return joinBreaks(squad, playerCode, dropCode, await limitsReader(ctx, leagueId, squadRules));
}

/** `joiningBreaksLimits` for the squad `squad`, its limits read by `limits`. */
export async function joinBreaks(squad: readonly number[], playerCode: number, dropCode: number | null, limits: LimitsBroken): Promise<boolean> {
  const after = [...squad.filter((code) => code !== dropCode), playerCode];
  if (overMostInSquad(after)) return true;
  const [before, broken] = await Promise.all([limits(squad), limits(after)]);
  return breaksLimits(before, broken);
}
