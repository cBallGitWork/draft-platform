// The seam for a league's table and fixtures (#33): what the screen reads. Convex fills it in live
// (liveTable.ts); the preview and the tests hand the screen their own.

import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { DraftSeam } from "../draft/seam";
import type { LeagueTable } from "../../convex/table/leagueTable";
import type { LEAGUE_AVERAGE } from "../../convex/table/roundRobin";
import type { Change } from "../shared/refusal";
import type { TeamOverrideSeam } from "../ui/TeamOverride";

export type { LeagueTable };

export type TableSeam = {
  /** The league's fixtures and table, live (a hook): undefined while they load. */
  useLeagueTable(leagueId: Id<"leagues">): LeagueTable | undefined;
};

/** A side of a game: a team, or the league's average. */
export type Side = Id<"teams"> | typeof LEAGUE_AVERAGE;
/** A side picked to move out of its game, and the side it plays there. */
export type PickedSide = { moves: Side; against: Side };

/** A commissioner's fixture swap (spec/09, Fixture edits; convex/table/fixtureEdits.ts). */
export type FixtureSwap = {
  /** Swaps `one`'s and `other`'s moving sides between their two games in `gameweek`. */
  swap(leagueId: Id<"leagues">, gameweek: number, one: PickedSide, other: PickedSide): Change;
};

/** The finished draft's report (draft/draftReport:report). */
export type DraftReport = NonNullable<FunctionReturnType<typeof api.draft.draftReport.report>>;
/** Which season's points the Draft tab shows (S04.71). */
export type ReportSeason = DraftReport["season"];

/** The Draft tab's (S04.55): the report for `season`, or the one it opens on, live (a hook):
 *  undefined while it loads, null while the tab isn't shown; and the draft room's own board. */
export type DraftTabSeam = Pick<DraftSeam, "useDraft" | "useBoard"> & {
  useDraftReport(leagueId: Id<"leagues">, season: ReportSeason | undefined): DraftReport | null | undefined;
};

/** The table and fixtures screen's: the table, the commissioner's fixture swap (a hook), in a
 *  total points league the matchup's team override (S14.46), and the Draft tab's reads. */
export type TableScreenSeam = TableSeam & TeamOverrideSeam & DraftTabSeam & { useFixtureSwap(): FixtureSwap };
