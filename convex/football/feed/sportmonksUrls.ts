// The addresses the site reads Sportmonks at, what each read asks for with it, and the name of the
// setting holding the token. What each read sends, and how to add one: docs/sportmonks.md.
// scripts/record-match.mjs loads this under plain node: import only types, or other files by explicit `.ts` path.

import { SPORTMONKS_HOST } from "../../outbound/outsideWorld.ts";

/** The deployment's setting holding Sportmonks' API token. Unset, nothing reads Sportmonks. */
export const SPORTMONKS_TOKEN_ENV = "SPORTMONKS_API_TOKEN";

const SPORTMONKS_API_BASE = `https://${SPORTMONKS_HOST}/v3/football`;

/** The picture Sportmonks sends for a man it has no photo of (seen in its real reads). */
export const SPORTMONKS_NO_PHOTO = "https://cdn.sportmonks.com/images/soccer/placeholder.png";

/** The most rows Sportmonks gives a page. */
const PER_PAGE = 50;
/** The most matches one `fixtures/multi` read asks for. */
export const MULTI_FIXTURES_MAX = 50;
/** What a live read asks for with each match: its score, clock, lineups, each man's stats, the
 *  events timeline, the text commentary the assist rules read (`comments`, #2811, wired in by
 *  #2819) and each side's team stats (`statistics`, #1426), all in one call. */
const LIVE_INCLUDES = "participants;scores;periods;lineups.details;events;comments;statistics";
/** What a season's load asks for with each match, besides: each man in its lineups himself, as today's
 *  squads leave out the men who have gone since (sportmonksPastSeasons.ts). */
const LOAD_INCLUDES = `${LIVE_INCLUDES};lineups.player`;
/** What a squad read asks for: each man himself, the club's men out injured or suspended, each
 *  named by its type (#1420), and the club's ground and coaches for its page's header (#1938). */
export const SQUAD_INCLUDES = "players.player;sidelined.type;venue;coaches.coach";
/** What the positions read asks for with each squad man: himself, with Sportmonks' positions for him. */
export const POSITIONS_SQUAD_INCLUDES = "players.player.position;players.player.detailedPosition";
/** What the positions read asks for with each played match: each side's formation and where each
 *  man lined up in it. */
const LINEUPS_INCLUDES = "formations;lineups.detailedPosition";
/** What the team sheets read asks for with each match about to kick off: its sides, its line-ups, and
 *  the metadata saying whether those are confirmed and each side's formation. */
const TEAM_SHEETS_INCLUDES = "participants;lineups;metadata";
/** Sportmonks' id for the market pricing each side to win, or a draw, at full time. */
const FULL_TIME_RESULT_MARKET = 1;

/** A league, with its current season's id and name. */
export function leagueUrl(leagueId: number): string {
  return `${SPORTMONKS_API_BASE}/leagues/${leagueId}?include=currentSeason`;
}

/** A league, with its current season and every season it has had: the positions read's. */
export function leagueSeasonsUrl(leagueId: number): string {
  return `${leagueUrl(leagueId)};seasons`;
}

/** A season's clubs, each with its squad and each man in it, a page at a time. */
export function seasonTeamsUrl(seasonId: number, page: number, include = SQUAD_INCLUDES): string {
  return `${SPORTMONKS_API_BASE}/teams/seasons/${seasonId}?include=${include}&per_page=${PER_PAGE}&page=${page}`;
}

/** A season's stages, each with its rounds, each round with its matches. */
export function scheduleUrl(seasonId: number): string {
  return `${SPORTMONKS_API_BASE}/schedules/seasons/${seasonId}`;
}

/** A season's table, each club's row with its record (`details`), as the feed works it out (spec/18 `S18.2`). */
export function standingsUrl(seasonId: number): string {
  return `${SPORTMONKS_API_BASE}/standings/seasons/${seasonId}?include=details`;
}

/** A league's table as it stands with its matches being played, each club's row with its record
 *  (spec/18 `S18.4`: "Live during matches"). */
export function liveStandingsUrl(leagueId: number): string {
  return `${SPORTMONKS_API_BASE}/standings/live/leagues/${leagueId}?include=details`;
}

/** Up to `MULTI_FIXTURES_MAX` matches in one read, each with `includes`. */
const fixturesUrl = (fixtureIds: number[], includes: string) => `${SPORTMONKS_API_BASE}/fixtures/multi/${fixtureIds.join(",")}?include=${includes}`;

/** Up to `MULTI_FIXTURES_MAX` matches, read whole for the live tick. */
export function liveFixturesUrl(fixtureIds: number[]): string {
  return fixturesUrl(fixtureIds, LIVE_INCLUDES);
}

/** Up to `MULTI_FIXTURES_MAX` matches of a season being loaded, read whole with the men in them. */
export function loadFixturesUrl(fixtureIds: number[]): string {
  return fixturesUrl(fixtureIds, LOAD_INCLUDES);
}

/** Up to `MULTI_FIXTURES_MAX` played matches, each with its formations and lineups. */
export function lineupsUrl(fixtureIds: number[]): string {
  return fixturesUrl(fixtureIds, LINEUPS_INCLUDES);
}

/** Up to `MULTI_FIXTURES_MAX` matches about to kick off, each with its line-ups. */
export function teamSheetsUrl(fixtureIds: number[]): string {
  return fixturesUrl(fixtureIds, TEAM_SHEETS_INCLUDES);
}

/** Up to `MULTI_FIXTURES_MAX` matches, each with its sides and the bookies' full-time result odds. */
export function fixturesOddsUrl(fixtureIds: number[]): string {
  return `${fixturesUrl(fixtureIds, "participants;odds")}&filters=markets:${FULL_TIME_RESULT_MARKET}`;
}

/** One match's full-time result odds from every bookmaker, read on their own. */
export function matchOddsUrl(fixtureId: number): string {
  return `${SPORTMONKS_API_BASE}/odds/pre-match/fixtures/${fixtureId}/markets/${FULL_TIME_RESULT_MARKET}`;
}
