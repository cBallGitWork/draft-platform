import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { clockHourOf } from "../../convex/home/homeAt";
import { refusalOf } from "../shared/refusal";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useMinute } from "../shared/useMinute";
import { changeFailedWords } from "../shared/words";
import { useLiveAutoTeamChanges } from "../myTeam/liveMyTeam";
import type { SquadsSeam } from "./seam";
import { squadChangeFailedWords } from "./words";

const useSquads: SquadsSeam["useSquads"] = (leagueId) => useQuery(api.squads.squads.squads, { leagueId });

/** Asked for the hour, never the minute, as My team's squad is (#2008), and each player's next match
 *  kept to the screen's minute here. The last is held while the next hour's loads. */
const useTeamPlayers: SquadsSeam["useTeamPlayers"] = (leagueId, teamId) => {
  const minute = useMinute();
  const loaded = useQuery(api.squads.otherSquad.ofTeam, { leagueId, teamId, hour: clockHourOf(minute) });
  const players = useMemo(
    () => loaded?.players.map(({ nextFixtures = [], ...player }) => ({ ...player, next: nextFixtures.find(({ kickoff }) => kickoff > minute) ?? null })),
    [loaded, minute],
  );
  return useLastLoaded(players, teamId);
};

/** Blank text asks the server nothing, and finds no one. */
const useFoundPlayers: SquadsSeam["useFoundPlayers"] = (leagueId, text) => {
  const blank = !text.trim();
  const found = useQuery(api.squads.squads.findPlayers, blank ? "skip" : { leagueId, text });
  return blank ? [] : found;
};

/** The squads seam filled in by Convex. A refusal comes back as the server's own words
 *  (convex/squads/squads.ts); any other failure is logged and said plainly. */
export function useLiveSquads(): SquadsSeam {
  const assign = useMutation(api.squads.squads.assign);
  const move = useMutation(api.squads.squads.move);
  const release = useMutation(api.squads.squads.release);
  const removeManager = useMutation(api.leagues.teamLeaving.removeManager);
  const autoTeams = useLiveAutoTeamChanges();
  return useMemo(
    () => ({
      useSquads,
      useTeamPlayers,
      useFoundPlayers,
      assign: (leagueId, playerCode, teamId) => refusalOf(() => assign({ leagueId, playerCode, teamId }), "Assigning a player", squadChangeFailedWords),
      move: (leagueId, playerCode, teamId) => refusalOf(() => move({ leagueId, playerCode, teamId }), "Moving a player", squadChangeFailedWords),
      release: (leagueId, playerCode) => refusalOf(() => release({ leagueId, playerCode }), "Releasing a player", squadChangeFailedWords),
      switchAutoTeam: (leagueId, teamId, on) => autoTeams.set(leagueId, teamId, on),
      removeManager: (leagueId, teamId, email) => refusalOf(() => removeManager({ leagueId, teamId, email }), "Removing a manager", changeFailedWords),
    }),
    [assign, move, release, removeManager, autoTeams],
  );
}
