// The game log's rows and what each says beside its figures (spec/12, The player card): his
// matches and his club's postponed ones in one list, newest first, each named from his club's side.

import { inTenths } from "../../convex/scoring/values";
import { nextFixtureShort, scoreWords } from "../shared/match/words";
import type { PlayedMatch, PlayerCard } from "./seam";

type Fixture = PlayerCard["postponed"][number];

/** How many of his latest priced matches the card's Last 5 shows. */
const LAST_MATCHES_SHOWN = 5;

/** A row of the game log: a match he was in, one of his club's postponed, or a gameweek his club
 *  had no match in. */
export type LogRow =
  | (Fixture & { kind: "postponed" })
  | (PlayedMatch & { kind: "played"; match: PlayedMatch })
  | { kind: "noMatch"; gameweek: number };

/** His matches, newest first as the server sends them, with each postponed match and each gameweek
 *  his club had no match in put in by its gameweek above the first row from before it; a postponed
 *  one with no gameweek goes last. */
export function logRowsOf(card: Pick<PlayerCard, "matches" | "postponed" | "noMatch">): LogRow[] {
  const rows: LogRow[] = card.matches.map((match) => ({ ...match, kind: "played", match }));
  const gaps: LogRow[] = [...card.postponed.map((fixture) => ({ ...fixture, kind: "postponed" as const })), ...card.noMatch.map((gameweek) => ({ kind: "noMatch" as const, gameweek }))];
  for (const gap of gaps.toSorted((one, other) => (other.gameweek ?? -Infinity) - (one.gameweek ?? -Infinity))) {
    const before = gap.gameweek === null ? -1 : rows.findIndex((row) => row.gameweek !== null && row.gameweek < gap.gameweek!);
    rows.splice(before === -1 ? rows.length : before, 0, gap);
  }
  return rows;
}

/** The row's key in the game log: its match's code, apart for a postponed one, as a match moved to
 *  a later gameweek has a row there too once he plays it; its gameweek for one with no match. */
export function logRowKey(row: LogRow) {
  if (row.kind === "noMatch") return `gw${row.gameweek}`;
  return row.kind === "postponed" ? `postponed${row.fixtureCode}` : String(row.fixtureCode);
}

/** The match from his club's side: "LIV (A)"; null when neither side is his club now, as for a
 *  match from before he moved, which then names both. */
export function opponentWords(match: Pick<Fixture, "home" | "away">, clubCode: number): string | null {
  const opponent = opponentOf(match, clubCode);
  return opponent === null ? null : nextFixtureShort(opponent.shortName, opponent === match.away);
}

/** The side his club meets in the match, or null when neither side is his club now. */
export function opponentOf(match: Pick<Fixture, "home" | "away">, clubCode: number): Fixture["home"] | null {
  if (match.home.code === clubCode) return match.away;
  if (match.away.code === clubCode) return match.home;
  return null;
}

/** The match's score, home side first, or null before a feed has read one. */
export const scoreOf = (match: Pick<PlayedMatch, "score">) => (match.score === null ? null : scoreWords(match.score.home, match.score.away));

/** His points in the match at the `shown`th position: the league's override, else his base points;
 *  null while his record hasn't arrived. */
export const pointsOf = (match: PlayedMatch, shown: number) => match.override?.points ?? match.points[shown].total;

/** His matches a season total counts: not one before full time, which waits for it (#4463). */
const countedIn = (matches: readonly PlayedMatch[]) => matches.filter((match) => !match.live);

/** One stat added up over the matches his season points count, as `countOf` reads it in each (null
 *  where his record there hasn't arrived); null while none has. For counts only, never a rate. */
export function seasonCount(matches: readonly PlayedMatch[], countOf: (match: PlayedMatch) => number | null): number | null {
  const known = countedIn(matches).map(countOf).filter((count) => count !== null);
  return known.length === 0 ? null : known.reduce((sum, count) => sum + count, 0);
}

/** His figures beside his name (spec/12 S12.1; #1027), at the `shown`th position: his base points
 *  this season, overrides in, as Scouting totals them, so a match before full time waits for it
 *  (#4463); his points a match and his minutes over those matches; his last five matches' points,
 *  a live one in, oldest first (S12.62). */
export function seasonFigures(matches: readonly PlayedMatch[], shown: number) {
  const priced = matches.map((match) => ({ match, points: pointsOf(match, shown) })).filter((each): each is { match: PlayedMatch; points: number } => each.points !== null);
  const counted = priced.filter(({ match }) => !match.live);
  const total = inTenths(counted.reduce((sum, { points }) => sum + points, 0));
  return {
    seasonPoints: counted.length === 0 ? null : total,
    aMatch: counted.length === 0 ? null : inTenths(total / counted.length),
    minutes: seasonCount(matches, (match) => match.minutes),
    lastFive: priced.slice(0, LAST_MATCHES_SHOWN).map(({ match, points }) => ({ fixtureCode: match.fixtureCode, points })).toReversed(),
  };
}
