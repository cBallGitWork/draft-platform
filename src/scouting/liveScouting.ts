import { useMutation, useQuery } from "convex/react";
import { useCallback, useMemo } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { clockHourOf } from "../../convex/home/homeAt";
import { nextFixturesAt } from "../../convex/scouting/nextFixturesAt";
import { listOf, withFirstRuns } from "../../convex/scouting/playersOrder";
import { per90PanelOf } from "../../convex/scouting/per90Figures";
import { mostFirst } from "../../convex/scouting/raceOrder";
import { useAddShortlist } from "../draft/liveAddShortlist";
import { listChangeFailedWords } from "../draft/words";
import { liveClaims } from "../myTeam/claims/liveClaims";
import { livePlayerCard } from "../playerCard/livePlayerCard";
import { refusalOf } from "../shared/refusal";
import { useFirstRuns } from "../shared/useFirstRuns";
import { useLastLoaded } from "../shared/useLastLoaded";
import { liveScouts } from "./scouts/liveScouts";
import { liveShortlist } from "./shortlist/liveShortlist";
import type { BesideList, ScoutingSeam } from "./seam";

/** Every man out or doubtful, by his code, none while they load: Scouting's list and the draft
 *  room's mark them. */
export function useFlags(leagueId: Id<"leagues">): BesideList["flags"] {
  const flagged = useQuery(api.scouting.besideList.flagged, { leagueId });
  return useMemo(() => new Map((flagged ?? []).map(({ playerCode, ...flag }) => [playerCode, flag])), [flagged]);
}

/** The Scouting seam filled in by Convex. */
export const liveScouting: ScoutingSeam = {
  ...liveShortlist,
  ...liveScouts,
  useCardAction: livePlayerCard.useCardAction,
  useWaiverChanges: livePlayerCard.useWaiverChanges,
  usePendingClaims: liveClaims.usePendingClaims,
  useWaivers: liveClaims.useWaivers,
  useAddToQueue: () => {
    const add = useMutation(api.draft.draftLists.addFromShortlist);
    return useCallback(
      (leagueId, playerCode) => refusalOf(() => add({ leagueId, playerCode }), "Adding a shortlisted player to the draft queue", listChangeFailedWords),
      [add],
    );
  },
  useAddShortlistToQueue: useAddShortlist,
  // The menu's own question (src/routes/root.tsx), asked with the same arguments, so Convex shares
  // its one subscription and Scouting reads nothing more.
  useDraftNotOver: (leagueId) => useQuery(api.draft.draftBoard.inMenu, { leagueId }),
  // Each on waivers with the run that can first take him, worked out here as the list's are.
  useComparison: (leagueId, codes, stat, period) => {
    const compared = useQuery(api.scouting.compare.players, codes === null ? "skip" : { leagueId, codes: [...codes], stat, period });
    const runs = useFirstRuns(leagueId);
    return useMemo(() => compared && withFirstRuns(compared, runs), [compared, runs]);
  },
  // Held across the minute's turn, so Compare doesn't vanish while the next answer loads (#1747).
  useYourPlayer: (leagueId, playerCode, now) =>
    useLastLoaded(useQuery(api.scouting.yourPlayer.at, { leagueId, playerCode, now }), `${leagueId}/${playerCode}`),
  // The players he is ranked among are asked of the server without naming him, and his panel is
  // worked out here. Each player's panel is mounted afresh, which alone would drop them and be sent
  // them again: useKeepPer90, held by the page, is what keeps them from one player to the next. Only
  // the area of one they don't place is asked for by his code, and alongside them while they load,
  // so his panel never waits for one answer to ask for the other.
  usePer90: (leagueId, playerCode, stat, period) => {
    const everyone = useQuery(api.scouting.per90.everyone, { leagueId, stat, period });
    const his = useMemo(() => everyone?.find(({ code }) => code === playerCode), [everyone, playerCode]);
    const placed = his?.area ?? null;
    const asked = useQuery(api.scouting.per90.areaOf, placed !== null ? "skip" : { leagueId, playerCode });
    const area = placed ?? asked;
    return useMemo(
      () => (everyone === undefined || area === undefined ? undefined : per90PanelOf({ area, totals: his?.totals ?? {} }, everyone, stat)),
      [everyone, his, area, stat],
    );
  },
  useKeepPer90: (leagueId, stat, period, open) => {
    useQuery(api.scouting.per90.everyone, open ? { leagueId, stat, period } : "skip");
  },
  // Only the club and the period and stat are asked of the server; who holds him, his position and
  // the order are worked here on the one list loaded, so they never read it again (#1552). The kept
  // player (#1551) is asked of the server only while a club is chosen, since every club's list
  // already holds every current player, so a click with none chosen never reads it again either.
  // The run that can first take each player on waivers moves with the clock, so it is worked out
  // here at the minute from the hour's run times (useFirstRuns.ts, #1467, #2008), and the list is
  // never read again for it.
  usePlayersList: (leagueId, filters, sort, stat, period, keep) => {
    const loaded = useQuery(api.scouting.playersList.list, { leagueId, clubCode: filters.clubCode, stat, period, keep: filters.clubCode === null ? undefined : keep });
    const runs = useFirstRuns(leagueId);
    return useMemo(() => {
      if (loaded === undefined) return undefined;
      const listed = { ...loaded, players: withFirstRuns(listOf(loaded.players, filters, sort), runs), kept: undefined };
      if (keep === undefined) return listed;
      const kept = loaded.kept ?? loaded.players.find(({ code }) => code === keep) ?? null;
      return { ...listed, kept: kept === null ? null : withFirstRuns([kept], runs)[0] };
    }, [loaded, runs, filters, sort, keep]);
  },
  useBesideList: function useBesideList(leagueId, now) {
    // Held across the hour's turn, so the next matches don't blink out (#1777).
    const ahead = useLastLoaded(useQuery(api.scouting.besideList.clubs, { leagueId, hour: clockHourOf(now) }), leagueId);
    const flags = useFlags(leagueId);
    return useMemo(
      () => ({
        nextFixtures: ahead && nextFixturesAt(ahead, now),
        flags,
        season: ahead?.season,
      }),
      [ahead, flags, now],
    );
  },
  useStatRace: (leagueId, stat) => useQuery(api.scouting.statRace.teams, { leagueId, stat, descending: mostFirst(stat) }),
};
