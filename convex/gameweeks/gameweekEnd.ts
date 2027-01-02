import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { scoreOf } from "../football/matches/matchScores";
import { isPostponedFixture } from "../football/matches/fixtures";
import { leagueFixtures, type LeagueFixtures } from "../gameweekScorer/heldMatches";
import { abandonedOf } from "../stats/matchRecordReads";
import { latestOf } from "./deadline";

// When a gameweek is over: once begun it is under way until every match of the league's own season
// in it is at full time: those the feed still sends, or once the season is over its own, never a
// later season's of the same number (`LeagueFixtures`, #4826). A match postponed with no new date
// (spec/05 S05.4), or marked abandoned (S05.6), counts as never played, so neither holds it open;
// an abandoned match's replay does (S05.7).
// Waivers (../waivers/waiverLock.ts) and trades (../trades/tradeShut.ts) read it, the same whether
// the league plays the gameweek or skips it (S13.16).

/** Whether the league's gameweek has a match not yet over, or with no score read yet: it is under
 *  way once begun, until its last match is over. */
export async function gameweekUnderWay(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number): Promise<boolean> {
  return (await gameweekEnd(ctx, await endFixtures(ctx, leagueId), gameweek)).underWay;
}

/** The league's matches as `gameweekEnd` reads them: a finished season's read once for them all. */
export const endFixtures = (ctx: QueryCtx, leagueId: Id<"leagues">) => leagueFixtures(ctx, leagueId, "whether its last match is over can't be told");

/** Whether the gameweek is under way, and once it isn't, when its last match was first read at
 *  full time, or marked abandoned: null when one was at full time before that moment was kept
 *  (../football/matches/matchScores.ts). */
export async function gameweekEnd(ctx: QueryCtx, fixtures: LeagueFixtures, gameweek: number): Promise<{ underWay: true } | { underWay: false; endedAt: number | null }> {
  const matches = (await fixtures(gameweek)).filter((match) => !isPostponedFixture(match));
  const over = (await Promise.all(matches.map((match) => matchOver(ctx, match)))).filter((end) => end !== null);
  if (over.length < matches.length) return { underWay: true };
  const kept = over.flatMap(({ at }) => (at === null ? [] : [at]));
  return { underWay: false, endedAt: kept.length < over.length ? null : latestOf(kept) };
}

/** When the match was over, at full time or as it was marked abandoned, or null while it isn't.
 *  An abandoned match never reaches full time: the feeds read it as not started. Its replay keeps
 *  its id, and a match is only marked once kicked off, so a kickoff after the mark is the
 *  replay's: that has to be played, whether or not the mark has been taken back (S05.7). */
export async function matchOver(ctx: QueryCtx, { fixtureId, kickoff }: Doc<"fixtures">): Promise<{ at: number | null } | null> {
  const score = await scoreOf(ctx, fixtureId);
  if (score?.state === "fullTime") return { at: score.fullTimeAt ?? null };
  const abandoned = await abandonedOf(ctx, fixtureId);
  if (abandoned === null || (kickoff !== null && kickoff > abandoned.at)) return null;
  return { at: abandoned.at };
}
