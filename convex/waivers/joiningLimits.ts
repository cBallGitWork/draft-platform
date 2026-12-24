import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { MOST_IN_SQUAD, overMostInSquad } from "../leagues/leagueLimits";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { brokenByJoining, type JoinLimit } from "../squads/limitsCompare";
import { squadCodes } from "../squads/squadPlace";
import { limitsReader, type LimitsBroken } from "../squads/squads";

// Which of a squad's limits a player joining it breaks (spec/08, `S08.20`): a claim at the waiver
// run (claimTrial.ts) or a free agent pickup (freeAgents.ts).

/** The squad's limits the player joining the team, `dropCode` going for him if anyone, would break
 *  (`brokenByJoining`, ../squads/limitsCompare.ts), the platform's most in a squad among them; none
 *  when he can join. For a free agent pickup (freeAgents.ts). */
export async function limitsJoiningBreaks(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  teamId: Id<"teams">,
  playerCode: number,
  dropCode: number | null,
  squadRules: LeagueRules["squad"] | null,
): Promise<JoinLimit[]> {
  const squad = await squadCodes(ctx, teamId);
  return joinBreaks(squad, playerCode, dropCode, await limitsReader(ctx, leagueId, squadRules));
}

/** `limitsJoiningBreaks` for the squad `squad`, its limits read by `limits`. */
export async function joinBreaks(squad: readonly number[], playerCode: number, dropCode: number | null, limits: LimitsBroken): Promise<JoinLimit[]> {
  const after = [...squad.filter((code) => code !== dropCode), playerCode];
  if (overMostInSquad(after)) return [{ kind: "overMaximum", players: after.length, maximum: MOST_IN_SQUAD }];
  const [before, broken] = await Promise.all([limits(squad), limits(after)]);
  return brokenByJoining(before, broken);
}
