import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { scoreOf } from "../football/matchScores";
import { gameweekFixtures, isPostponedFixture } from "../shared/fixtures";
import { abandonedOf } from "../stats/matchRecordReads";
import { latestBegun, latestOf, type LeagueDeadlines } from "./deadline";
import { seasonGameweekCount } from "./seasonGameweeks";
import { isGameweekUsed, type WithUnusedGameweeks } from "./usedGameweeks";

// When a gameweek is over: once begun it is under way until every match the feed still sends in it
// is at full time. A match postponed with no new date (spec/05 S05.4), or marked abandoned (S05.6),
// counts as never played, so neither holds it open; an abandoned match's replay does (S05.7).
// Waivers (../waivers/waiverLock.ts), trades (../trades/tradeShut.ts) and lineup saves
// (../lineup/lineups.ts) all read it.

/** Whether a gameweek has a match not yet over, or with no score read yet: it is under way once
 *  begun, until its last match is over. */
export async function gameweekUnderWay(ctx: QueryCtx, gameweek: number): Promise<boolean> {
  return (await gameweekEnd(ctx, gameweek)).underWay;
}

/** Whether the gameweek is under way, and once it isn't, when its last match was first read at
 *  full time, or marked abandoned: null when one was at full time before that moment was kept
 *  (../football/matchScores.ts). */
export async function gameweekEnd(ctx: QueryCtx, gameweek: number): Promise<{ underWay: true } | { underWay: false; endedAt: number | null }> {
  const matches = (await gameweekFixtures(ctx, gameweek, "whether its last match is over can't be told")).filter((match) => !isPostponedFixture(match));
  const over = (await Promise.all(matches.map((match) => matchOver(ctx, match)))).filter((end) => end !== null);
  if (over.length < matches.length) return { underWay: true };
  const kept = over.flatMap(({ at }) => (at === null ? [] : [at]));
  return { underWay: false, endedAt: kept.length < over.length ? null : latestOf(kept) };
}

/** When the match was over, at full time or as it was marked abandoned, or null while it isn't.
 *  An abandoned match never reaches full time: the feeds read it as not started. Its replay keeps
 *  its code, and a match is only marked once kicked off, so a kickoff after the mark is the
 *  replay's: that has to be played, whether or not the mark has been taken back (S05.7). */
export async function matchOver(ctx: QueryCtx, { code, kickoff }: Doc<"fixtures">): Promise<{ at: number | null } | null> {
  const score = await scoreOf(ctx, code);
  if (score?.state === "fullTime") return { at: score.fullTimeAt ?? null };
  const abandoned = await abandonedOf(ctx, code);
  if (abandoned === null || (kickoff !== null && kickoff > abandoned.at)) return null;
  return { at: abandoned.at };
}

/** Whether the league is at `now` in a gameweek it doesn't play, from that gameweek's deadline
 *  until its last match is over: spec/13, "Lineups, waivers, free agency and trades are locked
 *  through it". The waiver lock already covers that span for waivers and free agency; trades
 *  (../trades/tradeShut.ts) and lineup saves (../lineup/lineups.ts) read this. */
export async function inUnplayedGameweek(ctx: QueryCtx, league: WithUnusedGameweeks, deadlines: LeagueDeadlines, now: number): Promise<boolean> {
  return unplayedUnderWay(ctx, league, latestBegun(deadlines, now));
}

/** `inUnplayedGameweek` with `begun` the latest gameweek begun, or null before any has. */
export async function unplayedUnderWay(ctx: QueryCtx, league: WithUnusedGameweeks, begun: number | null): Promise<boolean> {
  return begun !== null && !isGameweekUsed(league, begun, await seasonGameweekCount(ctx)) && (await gameweekUnderWay(ctx, begun));
}
