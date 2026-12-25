/** Where another team's squad opens, read-only (#1027), as the router matches it: in a league, from
 *  its name as a player's owner. A plain string, as the player card's route is (playerCard/paths.ts). */
export const OTHER_TEAM_ROUTE = "/leagues/$leagueId/teams/$teamId";

/** Its name and colours, for the admin (spec/15, The admin). */
export const OTHER_TEAM_SETTINGS_ROUTE = `${OTHER_TEAM_ROUTE}/settings` as const;

/** One team's squad, read-only, in one league. */
export const otherTeamPath = (leagueId: string, teamId: string) => pathOf(OTHER_TEAM_ROUTE, leagueId, teamId);
export const otherTeamSettingsPath = (leagueId: string, teamId: string) => pathOf(OTHER_TEAM_SETTINGS_ROUTE, leagueId, teamId);

const pathOf = (route: string, leagueId: string, teamId: string) => route.replace("$leagueId", leagueId).replace("$teamId", teamId);
