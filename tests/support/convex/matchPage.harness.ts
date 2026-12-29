// The match page's backend tests' league (#45, #771; spec/10, The match page): Hull v Everton, Ann
// owning Hull's men and Bob Everton's, each with a saved lineup, and how the tests read the page.

import { api, internal } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { writeChunks } from "../../../convex/football/matches/commentaryChunks";
import { STREAM_BEHIND } from "../../../convex/football/matches/matchCommentary";
import type { MatchMan } from "../../../convex/match/matchPage";
import { matchPageAt } from "../../../convex/matchup/commentaryAt";
import { findRow } from "../../../convex/positions/playerPositions";
import type { Start } from "../../../convex/positions/positions";
import type { DoubleGameweekRule } from "../../../convex/scoring/values";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { HOUR_MS } from "../../../convex/shared/time";
import type { Stats } from "../../../convex/stats/statTotals";
import { GAMEWEEK, holdHullAndEverton, HULL_SCORER, LEAGUE_FULL_TIME_READ, LEAGUE_KICKOFF, scoresLeague, type ScoresLeague } from "./gameweekScores.harness";
import { fullTimeRecords } from "./gameweekScoresMatch.harness";
import { rulesRevision } from "./leagueRules.harness";
import { actingAs, ANN } from "./leagues.harness";
import { HULL, HULL_EVERTON, mergedHullEverton, SECOND_MATCH } from "./matchStats.harness";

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

/** Takes Hull's scorer's positions away and gives him `starts`, too few anywhere to give one
 *  (#4306): a man whose label is missing, or whose label position the admin took away. */
export const scorerWithNoPosition = ({ t }: ScoresLeague, starts: Start[]) =>
  t.run(async (ctx) => {
    const row = (await findRow(ctx, HULL_SCORER))!;
    await ctx.db.patch("playerPositions", row._id, { set: [], approved: [], starts });
  });

/** The club Hull's second match is against, which neither team fields. */
const SECOND_OPPONENT = 3;

/** The match league in a double gameweek under `rule`: both of Hull's matches at full time, Ann's
 *  scorer playing the second, filed after Hull v Everton, on the stats `second`. */
export async function doubleGameweekLeague(rule: DoubleGameweekRule, second: Stats): Promise<ScoresLeague> {
  const league = await matchLeague();
  const rulesId = (await rulesRevision(league.t, league.leagueId))!;
  await league.t.run(async (ctx) => {
    const held = (await ctx.db.get("leagueRules", rulesId))!;
    await ctx.db.patch("leagueRules", rulesId, { rules: { ...held.rules!, doubleGameweek: rule } });
    await ctx.db.insert("clubs", { code: SECOND_OPPONENT, name: "Arsenal", shortName: "ARS" });
    await ctx.db.insert("fixtures", { code: SECOND_MATCH, gameweek: GAMEWEEK, homeClubCode: HULL, awayClubCode: SECOND_OPPONENT, kickoff: LEAGUE_KICKOFF + HOUR_MS });
  });
  await fullTimeRecords(league);
  const hisFirst = mergedHullEverton().find((record) => record.playerCode === HULL_SCORER)!;
  await league.t.mutation(internal.stats.matchStats.upsertMatch, {
    fixtureCode: SECOND_MATCH,
    competition: PREMIER_LEAGUE,
    readAt: LEAGUE_FULL_TIME_READ,
    records: [{ ...hisFirst, fixtureCode: SECOND_MATCH, stats: second }],
  });
  return league;
}
