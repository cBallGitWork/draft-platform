import { useMutation, useQuery } from "convex/react";
import { useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { refusalOf } from "../shared/refusal";
import { liveDraft } from "../draft/liveDraft";
import { liveMatchup } from "../matchup/liveMatchup";
import type { FixtureSwap, TableScreenSeam } from "./seam";
import { swapFailedWords } from "./words";

/** The table seam filled in by Convex. */
export const liveTable: TableScreenSeam = {
  useLeagueTable: (leagueId) => useQuery(api.table.leagueTable.ofLeague, { leagueId }),
  useDraftReport: (leagueId, season) => useQuery(api.draft.draftReport.report, { leagueId, ...(season && { season }) }),
  useDraft: liveDraft.useDraft,
  useBoard: liveDraft.useBoard,
  useOverrideTeam: liveMatchup.useOverrideTeam,
  useRemoveTeamOverride: liveMatchup.useRemoveTeamOverride,
  useFixtureSwap: function useFixtureSwap() {
    const swap = useMutation(api.table.fixtureEdits.swap);
    return useMemo<FixtureSwap>(
      () => ({ swap: (leagueId, gameweek, one, other) => refusalOf(() => swap({ leagueId, gameweek, one, other }), "Swapping fixtures", swapFailedWords) }),
      [swap],
    );
  },
};
