// The seam for a league's gameweeks (#74): what the commissioner's screen asks of them. Convex
// fills it in live (liveGameweeks.ts); the preview and the tests hand the screen their own.

import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueGameweek } from "../../convex/gameweeks/leagueGameweeks";
import type { Change } from "../shared/refusal";

export type LeagueGameweeksView = {
  /** The league's gameweeks, 1 to however many its season has (#1618), or undefined while they load. */
  gameweeks: readonly LeagueGameweek[] | undefined;
  /** The gameweek the league's scoring starts in, null with none set, or undefined while it loads. */
  scoringStart: number | null | undefined;
  /** Ticks (`used`) or unticks a gameweek. */
  setUsed(gameweek: number, used: boolean): Change;
};

export type GameweeksSeam = { useLeagueGameweeks(leagueId: Id<"leagues">): LeagueGameweeksView };
