// The seam for a league's squads (#31): what the screen reads and asks of them. Convex fills it in
// live (liveSquads.ts); the preview and the tests hand the screen their own.

import type { Id } from "../../convex/_generated/dataModel";
import type { OtherSquad } from "../../convex/squads/otherSquad";
import type { FoundPlayer, SquadWithWarnings } from "../../convex/squads/squads";
import type { Change } from "../shared/refusal";

export type { FoundPlayer, SquadWithWarnings };

type HeldPlayer = OtherSquad["players"][number];
/** A player of the team picked: `next`, his club's next match, or null with none to come. */
export type TeamPlayer = Omit<HeldPlayer, "nextFixtures"> & { next: Pick<NonNullable<HeldPlayer["nextFixtures"]>[number], "opponent" | "home"> | null };

export type SquadsSeam = {
  /** Each team's squad and its warnings, live (a hook): undefined while they load. */
  useSquads(leagueId: Id<"leagues">): readonly SquadWithWarnings[] | undefined;
  /** The players of one team, live (a hook), back to front: undefined while they load. */
  useTeamPlayers(leagueId: Id<"leagues">, teamId: Id<"teams">): readonly TeamPlayer[] | undefined;
  /** The players whose name matches `text`, live (a hook): undefined while they load, and none
   *  for blank text. */
  useFoundPlayers(leagueId: Id<"leagues">, text: string): readonly FoundPlayer[] | undefined;
  assign(leagueId: Id<"leagues">, playerCode: number, teamId: Id<"teams">): Change;
  move(leagueId: Id<"leagues">, playerCode: number, teamId: Id<"teams">): Change;
  release(leagueId: Id<"leagues">, playerCode: number): Change;
  /** Switches a team's auto team on or off (spec/09): the commissioner names no gameweek it ends after. */
  switchAutoTeam(leagueId: Id<"leagues">, teamId: Id<"teams">, on: boolean): Change;
  /** Removes the manager of a team in the league (spec/13, Leaving), `email`, whom the person was
   *  asked about: refused if the team has another by then. The team stays, vacated. */
  removeManager(leagueId: Id<"leagues">, teamId: Id<"teams">, email: string): Change;
};
