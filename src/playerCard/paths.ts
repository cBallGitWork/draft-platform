import { wholeNumber } from "../shared/search";

/** Where a player's card opens (#381), as the router matches it: in a league, as it names who owns
 *  him there. A plain string, not `${LEAGUES_PATH}/…` as const, so .claude/hooks/screen_routes.py
 *  can read it and find the files rendering the card's approved picture. */
export const PLAYER_CARD_ROUTE = "/leagues/$leagueId/players/$playerId";

/** One player's card in one league. */
export const playerCardPath = (leagueId: string, playerId: number) =>
  PLAYER_CARD_ROUTE.replace("$leagueId", leagueId).replace("$playerId", String(playerId));

/** The card's search: the match whose breakdown it opens on, as a name on league home names it
 *  (`S12.37`); his newest when absent. */
export type PlayerCardSearch = { match?: number };

/** A link's `to` and `search` for his card opened on the match `fixtureId`. */
export const playerCardOnMatch = (leagueId: string, playerId: number, fixtureId: number) => ({
  to: playerCardPath(leagueId, playerId),
  search: { match: fixtureId } satisfies PlayerCardSearch,
});

/** The search as the address holds it: a match must be a whole number, else it is dropped. */
export function playerCardSearchOf({ match }: Record<string, unknown>): PlayerCardSearch {
  return { match: wholeNumber(match) };
}
