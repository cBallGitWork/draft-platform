import { v, type Infer } from "convex/values";
import { isLocked } from "../gameweeks/deadline";
import { gameweekDeadline, nextByDeadlines, thisGameweekAt } from "../gameweeks/nextGameweek";
import { commentaryAt } from "../matchup/commentaryAt";
import type { HeldHomeCommentary } from "../matchup/matchupShape";
import { LIVE_WINDOW_MS } from "../football/feed/dueMatches";
import { groupedBy } from "../shared/groupedBy";
import { DAY_MS, HOUR_MS } from "../shared/time";
import type { HeldLeagueHome, LeagueHome } from "./leagueHome";
import { londonDay } from "../shared/moments";
import { matchdayAt } from "./matchday";
import { draftReportAt } from "./draftReportLine";
import type { FlaggedStarter, HeldYourGameweek, YourGameweek } from "./yourGameweek";

// League home as the screen shows it at its minute (#1550). A query taking the minute runs again,
// uncached, every minute for every open screen, so league home is read in three, none taking it
// (#2005): `clockOf` (homeClock.ts) sends the times, which `clockAt` judges at the minute to say
// which gameweek this is and which matchday is open; `ofLeague` reads the rest for that gameweek,
// its recap with the moment it leaves; and `matchdayOf` the open matchday's Vidiprinter, its delay a
// moment. Pure, so the screen and the tests put them together alike.

/** What `clockOf` sends: the league's head-to-head gameweeks, or in total points those it scores,
 *  with their deadlines (null where none is known), in order; the matchday margins
 *  (platformSettings.ts); and the matches kicking off near its hour, with when a read first found
 *  each at full time (null before). */
export const heldClock = v.object({
  gameweeks: v.array(gameweekDeadline),
  margins: v.object({ beforeMs: v.number(), afterMs: v.number() }),
  matches: v.array(v.object({ gameweek: v.number(), fixtureCode: v.number(), kickoff: v.number(), fullTimeAt: v.union(v.number(), v.null()) })),
});
export type HeldClock = Infer<typeof heldClock>;

/** League home's clock at a minute. */
export type HomeClock = {
  /** This gameweek (nextGameweek.ts's `thisGameweekOf`) among the league's head-to-heads, or in
   *  total points among the gameweeks it scores; null with none, as with fewer than two teams. */
  gameweek: number | null;
  /** The next gameweek still to lock among the same, whose lineup Needs you and Continue read the
   *  flagged starters of: past its deadline a lineup waits on no one (S16.7, S16.8). Null once all
   *  have locked (#4347). */
  lineupGameweek: number | null;
  /** The matchday open, by its gameweek and its matches' codes, smallest first; null while the
   *  home is quiet. */
  matchday: { gameweek: number; fixtureCodes: number[] } | null;
};

/** How long before a minute, besides `afterMs`, a match kicking off may still hold its matchday
 *  open: the day before its latest final whistle (matchday.ts). A window joined across more days
 *  than that would leave its first day's lines out, while staying open. */
export const NEAR_BEFORE_MS = DAY_MS + LIVE_WINDOW_MS;

/** How far past a minute the UK day it is in may run: a clocks-back day is 25 hours. `clockOf` sends
 *  the matches this far past its `beforeMs`, so a late kickoff is there to hold its day open from
 *  the early one (#4436). */
export const SAME_DAY_AFTER_MS = DAY_MS + HOUR_MS;

/** The hour `clockOf` is asked for at `now`: the start of the hour it is in. */
export const clockHourOf = (now: number): number => now - (now % HOUR_MS);

/** League home's clock at `now`, from `clockOf`'s times. */
export function clockAt({ gameweeks, margins, matches }: HeldClock, now: number): HomeClock {
  return {
    gameweek: thisGameweekAt(gameweeks, now),
    lineupGameweek: nextByDeadlines(gameweeks, ({ deadline }) => deadline, now)?.gameweek ?? null,
    matchday: matchdayOpen(matches, margins, now),
  };
}

/** The matchday open at `now`, or null while none is. Judged on the matches kicking off near `now`,
 *  and every other on a UK day one of them is on, not this gameweek's: a gameweek's first matchday
 *  opens hours before its first kickoff, while its deadline, and so the head-to-heads shown, may
 *  still be to come; and a day is one window however far apart its matches (#387, #4436). */
function matchdayOpen(matches: HeldClock["matches"], margins: HeldClock["margins"], now: number): HomeClock["matchday"] {
  const isNear = ({ kickoff }: { kickoff: number }) => kickoff > now - NEAR_BEFORE_MS - margins.afterMs && kickoff <= now + margins.beforeMs;
  const nearDays = new Set(matches.filter(isNear).map(({ kickoff }) => londonDay(kickoff)));
  const near = matches.filter(({ kickoff }) => nearDays.has(londonDay(kickoff)));
  const byGameweek = groupedBy(near, ({ gameweek }) => gameweek);
  for (const [gameweek, fixtures] of [...byGameweek].toSorted(([one], [other]) => one - other)) {
    const open = matchdayAt(fixtures, margins, now);
    if (open !== null) return { gameweek, fixtureCodes: open.fixtureCodes.toSorted((one, other) => one - other) };
  }
  return null;
}

/** The open matchday's Vidiprinter as `matchdayOf` sends it; null while none is open. */
export type HeldMatchday = { gameweek: number; commentary: HeldHomeCommentary } | null;

/** League home at `now`, from `ofLeague`'s read and the open matchday's, its lineup's flagged
 *  starters those not yet kicked off (`flaggedStartersAt`). */
export function leagueHomeAt(held: HeldLeagueHome, matchday: HeldMatchday, now: number): LeagueHome {
  const { recap, yours, nextDeadlines, draftReport, ...home } = held;
  return {
    ...home,
    draftReport: draftReportAt(draftReport, now),
    nextDeadline: nextDeadlineAt(nextDeadlines, home.stage, now),
    yours: yours === null ? null : yoursAt(yours, held.deadline, now),
    matchday: matchday === null ? null : { gameweek: matchday.gameweek, commentary: commentaryAt(matchday.commentary, now) },
    recap: recap === null ? null : recapAt(recap, now),
  };
}

/** The strip's next deadline at `now`, from `ofLeague`'s: one before the gameweek shown still to come,
 *  as before the league's first has begun (#4504); else the first after it still to come, ticked or
 *  not (S12.22, S13.16, #4427), or the next played once all have passed. */
function nextDeadlineAt(deadlines: HeldLeagueHome["nextDeadlines"], stage: HeldLeagueHome["stage"], now: number): LeagueHome["nextDeadline"] {
  const shown = stage.kind === "season" ? stage.gameweek : null;
  const isEarlier = ({ gameweek }: { gameweek: number }) => shown !== null && gameweek < shown;
  const later = deadlines.filter((each) => !isEarlier(each));
  return (
    deadlines.find((each) => isEarlier(each) && each.deadline !== null && !isLocked(each.deadline, now)) ??
    nextByDeadlines(later, ({ deadline }) => deadline, now) ??
    later.at(-1) ??
    null
  );
}

/** His panels at `now`, the strip's Your lineup this gameweek's (S12.16) until its `deadline` has
 *  passed and none of its starters is left to kick off, then the next gameweek's, whose deadline the
 *  first box counts down to (S12.22, #4347). */
function yoursAt({ nextLineup, ...yours }: HeldYourGameweek, deadline: number | null, now: number): YourGameweek {
  const { lineup } = yours;
  const played = lineup !== null && isLocked(deadline, now) && (lineup.lastKickoff === null || lineup.lastKickoff <= now);
  const shown = played && nextLineup !== null ? nextLineup : lineup;
  return { ...yours, lineup: shown === null ? null : { ...shown, flagged: flaggedStartersAt(shown.flagged, now) } };
}

/** The flagged starters still in doubt at `now`: those whose club has yet to kick off this gameweek,
 *  or has no match dated in it (Craig, 17 Nov 2026, on #2466). The preview judges its own alike.
 *  `S12.16` */
export const flaggedStartersAt = (flagged: readonly FlaggedStarter[], now: number): FlaggedStarter[] =>
  flagged.filter(({ kickoff }) => kickoff === null || kickoff > now);

/** The recap at `now`: gone once the moment it leaves has come. */
function recapAt({ until, ...recap }: NonNullable<HeldLeagueHome["recap"]>, now: number): LeagueHome["recap"] {
  return until !== null && now >= until ? null : recap;
}
