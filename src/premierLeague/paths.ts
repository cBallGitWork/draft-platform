import { PREMIER_LEAGUE_PATH } from "../frame/menu";
import type { Id } from "../../convex/_generated/dataModel";
import { idOf, wholeNumber } from "../shared/search";

// Where a real match's page is (#45; spec/10, The match page), and a real club's (#1936; spec/18,
// Club pages): under the Football section, whose tab stays lit there, the same for every league,
// read in the one the app is in, or for a club's, the one its address names.

/** Football's address's search: the gameweek its fixtures open on, as the match page's Back names it. */
export type FootballSearch = { gameweek?: number };

/** A link's `to` and `search` for Football's fixtures in the gameweek; its opening one for none. */
export const footballLink = (gameweek: number | null) => ({ to: PREMIER_LEAGUE_PATH, search: (gameweek === null ? {} : { gameweek }) satisfies FootballSearch });

/** The search as the address holds it: a gameweek must be a whole number, else it is dropped. */
export function footballSearchOf({ gameweek }: Record<string, unknown>): FootballSearch {
  return { gameweek: wholeNumber(gameweek) };
}

/** The match page's route, as the router matches it. */
export const MATCH_ROUTE = `${PREMIER_LEAGUE_PATH}/match/$fixtureCode`;

/** One match's page, by FPL's season-stable fixture code. */
export const matchPath = (fixtureCode: number) => MATCH_ROUTE.replace("$fixtureCode", String(fixtureCode));

/** The match page's search: the man whose panel is open (S10.9), so Back and a reload keep him. */
export type MatchSearch = { player?: number };

/** The search as the address holds it: a player must be a whole number, else it is dropped. */
export function matchSearchOf({ player }: Record<string, unknown>): MatchSearch {
  return { player: wholeNumber(player) };
}

/** A club's page's route, as the router matches it. */
export const CLUB_ROUTE = `${PREMIER_LEAGUE_PATH}/club/$clubCode`;

/** One club's page, by its code. */
export const clubPath = (clubCode: number) => CLUB_ROUTE.replace("$clubCode", String(clubCode));

/** The club page's search: the league whose numbers it reads, as a page under a league's own
 *  address (a player's card) names it, so someone in no league, the admin, reaches it too (S18.6);
 *  the league the app is in when it names none. */
export type ClubSearch = { league?: Id<"leagues"> };

/** The search as the address holds it: a league must be an id, else it is dropped. */
export function clubSearchOf({ league }: Record<string, unknown>): ClubSearch {
  return { league: idOf<"leagues">(league) };
}
