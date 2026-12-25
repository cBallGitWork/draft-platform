// The match page's backend tests' league (#45, #771; spec/10, The match page): Hull v Everton, Ann
// owning Hull's men and Bob Everton's, each with a saved lineup, and how the tests read the page.

import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { writeChunks } from "../../../convex/football/matches/commentaryChunks";
import { STREAM_BEHIND } from "../../../convex/football/matches/matchCommentary";
import type { MatchMan } from "../../../convex/match/matchPage";
import { matchPageAt } from "../../../convex/matchup/commentaryAt";
import { holdHullAndEverton, HULL_SCORER, LEAGUE_KICKOFF, scoresLeague, type ScoresLeague } from "./gameweekScores.harness";
import { fullTimeRecords } from "./gameweekScoresMatch.harness";
import { actingAs, ANN } from "./leagues.harness";
import { HULL_EVERTON } from "./matchStats.harness";

/** The scores league, with both clubs held, as the football sync holds them. */
export async function matchLeague(classic = false): Promise<ScoresLeague> {
  const league = await scoresLeague({ classic });
  await holdHullAndEverton(league);
  return league;
}

/** The match page as `email` sees it now, its commentary judged at the clock as the screen does. */
export async function matchAs(league: ScoresLeague, email: string, fixtureCode: number = HULL_EVERTON) {
  const held = await (await actingAs(league.t, email)).query(api.match.matchPage.ofMatch, { leagueId: league.leagueId, fixtureCode });
  return held === null ? null : matchPageAt(held, Date.now());
}

/** The points the player card opens on for `playerCode` in this match, as Ann opens it: the
 *  league's override where it holds one, else his base points at the switch's first position. */
export async function pointsOnCard(league: ScoresLeague, playerCode: number) {
  const card = (await (await actingAs(league.t, ANN)).query(api.playerCard.playerCard.card, { leagueId: league.leagueId, playerCode, now: Date.now() }))!;
  const match = card.matches.find((each) => each.fixtureCode === HULL_EVERTON)!;
  return { opening: card.pricedAt[0] ?? null, position: match.points[0].position, total: match.override?.points ?? match.points[0].total };
}

/** One commentary line naming `playerCodes`, as the live tick stores it. */
export const storedLine = (sourceId: number, text: string, minute: number | null, type: string, playerCodes: number[] = []) => ({ sourceId, text, minute, addedMinute: 0, type, playerCodes });

/** The stream behind since kick-off: a delay the commentary tests hold. */
export const STREAM_BEHIND_SINCE_KICKOFF = { reason: STREAM_BEHIND, since: LEAGUE_KICKOFF } as const;

/** Hull v Everton's commentary as just these `lines`, newest first, not delayed unless `delayed`. */
export const holdLines = ({ t }: ScoresLeague, lines: ReturnType<typeof storedLine>[], delayed: Doc<"matchCommentary">["delayed"] = null) =>
  t.run(async (ctx) => {
    await ctx.db.insert("matchCommentary", { fixtureCode: HULL_EVERTON, delayed });
    await writeChunks(ctx, HULL_EVERTON, [], lines);
  });

export const manOf = (men: readonly MatchMan[], playerCode: number) => men.find((man) => man.playerCode === playerCode)!;

/** The league as before its gameweek's deadline: no gameweek recorded as begun. */
export const notYetBegun = ({ t }: ScoresLeague) =>
  t.run(async (ctx) => {
    for (const row of await ctx.db.query("passedDeadlines").collect()) await ctx.db.delete("passedDeadlines", row._id);
  });

/** The match at full time, Hull's scorer taken out of every squad, so no lineup holds him at the
 *  deadline: a free agent. */
export async function scorerFreeLeague(classic = false): Promise<ScoresLeague> {
  const league = await matchLeague(classic);
  await fullTimeRecords(league);
  await league.t.run(async (ctx) => {
    const owned = (await ctx.db.query("squadPlayers").collect()).find((row) => row.playerCode === HULL_SCORER)!;
    await ctx.db.delete("squadPlayers", owned._id);
  });
  return league;
}
