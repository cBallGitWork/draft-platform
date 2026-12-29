// The seam for the matchup (#34): what the screen reads, and the team override it makes. Convex
// fills it in live (liveMatchup.ts); the preview and the tests hand the screen their own.

import type { Id } from "../../convex/_generated/dataModel";
import type { Matchup } from "../../convex/matchup/matchupShape";
import type { TeamOverrideSeam } from "../ui/TeamOverride";

export type { Matchup };

/** Which matchup: a team's (the manager's own when none) in a gameweek (the latest begun when none),
 *  its game numbered from 1 (the first drawn when none, #521). */
export type MatchupAsked = { teamId?: Id<"teams">; gameweek?: number; game?: number };

/** The matchup, and the team override it makes (spec/14 S14.6; src/ui/TeamOverride.tsx). */
export type MatchupSeam = TeamOverrideSeam & {
  /** The matchup at the minute `now`, live (a hook): undefined while it loads. */
  useMatchup(leagueId: Id<"leagues">, now: number, asked: MatchupAsked): Matchup | undefined;
};
