import { internal } from "../../_generated/api";
import type { ActionCtx } from "../../_generated/server";
import type { SideMatchOutcome } from "../../admin/sideRuns";
import { logFailure } from "../../shared/errors";
import type { SideTeamStats } from "../matchTeamStats";
import { sides } from "./sportmonks";
import { SENT_OFF_TYPES } from "./sportmonksPlayerStats";
import { SPORTMONKS, type RawFixture } from "./sportmonksRaw";

// Each side's five team stats (#1426; spec/10 S10.6), from the read of a match its points come from:
// the live tick's, and late stats' after full time. All but the reds are Sportmonks' own running
// totals. It sent no red-card total in the match its kinds were listed for (22 Dec 2026), so those are
// counted from the events of the same read, as the commentary's lines are. A figure it doesn't send is
// null, never a nought: whether it leaves noughts out isn't known.

/** Sportmonks' v3 type for each stat it totals for a side; seen in real reads on 22 Dec 2026. */
export const SM_TEAM_STAT = { shots: 42, shotsOnTarget: 86, possession: 45, corners: 34, yellowCards: 84 } as const satisfies Partial<Record<keyof SideTeamStats, number>>;

/** Both sides' five as a read gives them; null for one sent with no team stats, as before kickoff. */
export function sportmonksTeamStats(match: RawFixture): { home: SideTeamStats; away: SideTeamStats } | null {
  const sent = match.statistics ?? [];
  if (sent.length === 0) return null;
  const { home, away } = sides(match);
  const stranger = sent.find(({ participant_id }) => participant_id !== home && participant_id !== away);
  if (stranger !== undefined) throw new Error(`${SPORTMONKS} sent match ${match.id}'s team stats for team ${stranger.participant_id}, neither side`);
  const sideOf = (teamId: number): SideTeamStats => {
    const figure = (typeId: number): number | null => {
      const stat = sent.find(({ participant_id, type_id }) => participant_id === teamId && type_id === typeId);
      if (stat === undefined) return null;
      const value = stat.data?.value;
      if (typeof value !== "number") throw new Error(`${SPORTMONKS} sent team stat ${typeId} for team ${teamId} in match ${match.id} as ${JSON.stringify(value)}`);
      return value;
    };
    return {
      shots: figure(SM_TEAM_STAT.shots),
      shotsOnTarget: figure(SM_TEAM_STAT.shotsOnTarget),
      possession: figure(SM_TEAM_STAT.possession),
      corners: figure(SM_TEAM_STAT.corners),
      yellowCards: figure(SM_TEAM_STAT.yellowCards),
      redCards: redsOf(match, teamId),
    };
  };
  return { home: sideOf(home), away: sideOf(away) };
}

/** A side's sendings-off, a second yellow's among them, an event sent twice counted once; null where
 *  the read has no events, or one with no side named, which could be either's. */
function redsOf({ events }: RawFixture, teamId: number): number | null {
  const reds = events?.filter(({ type_id }) => SENT_OFF_TYPES.has(type_id));
  if (reds === undefined || reds.some(({ participant_id }) => participant_id === null)) return null;
  return new Set(reds.filter(({ participant_id }) => participant_id === teamId).map(({ id }) => id)).size;
}

/** One match's team stats stored from a read of it, and how it went, for the team stats feed's row
 *  (#522). Never throws, so it never stops the match's points. */
export async function syncTeamStats(ctx: ActionCtx, match: RawFixture): Promise<SideMatchOutcome> {
  const fixtureCode = match.id;
  try {
    const stats = sportmonksTeamStats(match);
    if (stats !== null) await ctx.runMutation(internal.football.matchTeamStats.store, { fixtureCode, ...stats });
    return { fixtureCode, ok: true };
  } catch (error: unknown) {
    return { fixtureCode, ok: false, error: logFailure(`match ${fixtureCode}'s team stats failed`, error) };
  }
}
