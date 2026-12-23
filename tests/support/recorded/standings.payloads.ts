// The Premier League's own table for this season's results so far (#50), recorded at 00:30 UTC on 26 Oct
// 2026, gameweek 8's matches all played and every club on 8 played, at the same moment as the results
// season.payloads.ts holds.
// - pl-standings.json: the Premier League's `/standings?compSeasons=841&altIds=true&detail=2`, its
//   one table's entries cut to the team's id and name, the position and the overall record.
// - fpl-season-results.json: only its clubs are read now, for the Premier League's team id beside each
//   club's id (`pulse_id`).

import results from "./fpl-season-results.json";
import standings from "./pl-standings.json";

/** A row of the Premier League's own table. */
export type RecordedStanding = (typeof standings.tables)[number]["entries"][number];

/** Each club's id by its Premier League team id. */
export const clubCodeOfPlTeam = new Map(results.bootstrap.teams.map((team) => [team.pulse_id, team.code]));

/** The Premier League's table at the same moment, top first. */
export const recordedStandings: readonly RecordedStanding[] = standings.tables[0].entries;
