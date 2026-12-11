// The gameweeks screen's tests' fake seam (shell.harness.tsx hands it to the app): a season whose
// first BEGUN gameweeks have begun when a test opens the app, all played.

import { vi } from "vitest";
import type { LeagueGameweek } from "../../../convex/gameweeks/leagueGameweeks";
import { HOUR_MS, WEEK_MS } from "../../../convex/shared/time";
import type { GameweeksSeam, LeagueGameweeksView, WaiversNow } from "../../../src/gameweeks/seam";
import { weeklySeason } from "../../../src/gameweeks/weeklySeason";

/** Gameweeks 1 to BEGUN have begun when a test opens the app; BEGUN + 1's deadline is an hour on. */
export const BEGUN = 10;
/** The league's scoring start: the first gameweek not begun. */
export const SCORING_START = BEGUN + 1;

/** The season as the server sends it, `unused` unticked. */
export function season(unused: number[] = []): LeagueGameweek[] {
  const nextDeadline = Date.now() + HOUR_MS;
  return weeklySeason(nextDeadline - BEGUN * WEEK_MS, unused);
}

/** The claims a run now would decide, as the Waivers panel is first given them. */
export const CLAIMS_DUE = 4;
/** The Waivers panel's facts as it is first given them: out of the lock, free agency closed, the
 *  next run Wednesday 18 November 2026 at 18:00 UTC. */
export const WAIVERS_NOW: WaiversNow = { underWay: null, claimsDue: CLAIMS_DUE, freeAgency: "closed", nextRun: Date.UTC(2026, 10, 18, 18, 0) };

/** Ticking and running waivers succeed, unless a test says otherwise; the season is all played and
 *  waivers out of the lock, unless a test changes what `useLeagueGameweeks` returns, from `view`.
 *  `gameweeks` is the season the screen was given, so a test checks its deadlines rather than a
 *  second season built a moment later. */
export function fakeGameweeks() {
  const setUsed = vi.fn<LeagueGameweeksView["setUsed"]>(async () => null);
  const runWaiversNow = vi.fn<LeagueGameweeksView["runWaiversNow"]>(async () => null);
  const gameweeks = season();
  const view: LeagueGameweeksView = { gameweeks, scoringStart: SCORING_START, setUsed, waivers: { ...WAIVERS_NOW }, runWaiversNow };
  const useLeagueGameweeks = vi.fn<GameweeksSeam["useLeagueGameweeks"]>(() => view);
  return { useLeagueGameweeks, setUsed, runWaiversNow, gameweeks, view };
}
