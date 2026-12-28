// scripts/promote.mjs loads this under plain node: import only types, or other files by explicit `.ts` path.
import type { FilterBuilder, GenericTableInfo } from "convex/server";

/** Sportmonks' id for the Premier League: the competition every football row and league is for
 *  now (spec/20 S20.39). Which competitions Sportmonks is read for is data (`sportmonksCompetitions`). */
export const PREMIER_LEAGUE = 8;
/** Sportmonks' id for the Scottish Premiership, the beta's second competition (SPEC, *What it is*). */
export const SCOTTISH_PREMIERSHIP = 501;

/** Whether a club, player or match is the Premier League's, the one competition every league plays
 *  for now (S20.39): a row held from before rows carried one is too (schema/footballData.ts). */
export const inPremierLeague = ({ competition }: { competition?: number }) => competition === undefined || competition === PREMIER_LEAGUE;

/** `inPremierLeague` as a query's filter, before its cap counts: every shared read of clubs, players
 *  and fixtures passes through it, as those tables can hold other competitions' rows. A filter, not
 *  an index on the competition, while rows held from before it carry none (#3463). */
export const premierLeagueOnly = (q: FilterBuilder<GenericTableInfo>) =>
  q.or(q.eq(q.field("competition"), PREMIER_LEAGUE), q.eq(q.field("competition"), undefined));

/** `competition`'s rows as a query's filter, before its cap counts, as `premierLeagueOnly` is the
 *  Premier League's. */
export const competitionOnly = (competition: number) => (q: FilterBuilder<GenericTableInfo>) =>
  competition === PREMIER_LEAGUE ? premierLeagueOnly(q) : q.eq(q.field("competition"), competition);
