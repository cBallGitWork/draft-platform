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
  /** The Waivers panel's facts at the screen's minute, or undefined while they load. */
  waivers: WaiversNow | undefined;
  /** Runs the league's waivers now (`S08.31`). */
  runWaiversNow(): Change;
};

export type WaiversNow = {
  /** The gameweek under way, in the lock, when waivers can't run; null outside it. */
  underWay: number | null;
  /** How many pending claims a run now would decide (runsAhead.ts's `claimsDueAt`), the panel's
   *  Claims due and its confirm's count. */
  claimsDue: number;
  /** Free agency now: open from the first run after a gameweek to the next deadline, locked from
   *  the deadline to the gameweek's last match, closed between and before the draft is over. */
  freeAgency: "closed" | "open" | "locked";
  /** The league's next run, or null with none ahead. */
  nextRun: number | null;
};

export type GameweeksSeam = { useLeagueGameweeks(leagueId: Id<"leagues">): LeagueGameweeksView };
