import { deadlinePassedSince, latestBegun, type LeagueDeadlines } from "../gameweeks/deadline";
import { deadlineMapOf } from "../gameweeks/nextGameweek";
import { lockCandidates } from "../waivers/runsAhead";
import type { HeldTrades, TradesView } from "./tradeScreen";

// The Trades screen at its minute (#2008). A query taking the minute runs again, uncached, every
// minute for every open screen, so tradeScreen.ts's `ofMyTeam` takes the hour instead, as Claims'
// waiver order does (../waivers/runsAhead.ts's `waiversAt`). What moves with the clock there, why
// trades are shut and each offer's closing and reviewer, turns only on the latest gameweek begun,
// so it sends them for each one a minute of the hour can see, and the screen picks its minute's
// here. Pure, so the screen and the tests alike.

/** Every latest gameweek begun that some minute of the hour starting at `hour` can see: null while
 *  none has begun at its start, then each begun by its end. */
export function begunInHour(deadlines: LeagueDeadlines, hour: number): (number | null)[] {
  return [...(latestBegun(deadlines, hour) === null ? [null] : []), ...lockCandidates(deadlines, hour)];
}

/** The Trades screen at `now`, from what `ofMyTeam` sent for an hour; undefined when it holds
 *  nothing for the gameweek latest begun at `now`, as an earlier hour's answer, held while `now`'s
 *  loads, does once a deadline falls past its hour's end. */
export function tradesAt({ gameweeks, phases, offers, ...held }: HeldTrades, now: number): TradesView | undefined {
  const deadlines = deadlineMapOf(gameweeks);
  const phase = phases.find((one) => one.begun === latestBegun(deadlines, now));
  return (
    phase && {
      ...held,
      shut: phase.shut,
      offers: offers
        .map((offer, index) => ({ ...offer, ...phase.offers[index] }))
        // One unanswered past a deadline is closed, as the server counts it (tradeClose.ts's
        // `deadlinePassed`), before the timed job clears it (`S08.44`).
        .filter((offer) => offer.reviewEndsAt !== null || !deadlinePassedSince(deadlines, offer.madeAt, now)),
    }
  );
}

/** `tradesAt` for the answer sent for `now`'s own hour, which holds every gameweek a minute of it
 *  can see begun (`begunInHour`), so none missing is a fault, never a wait. */
export function tradesInHourAt(held: HeldTrades, now: number): TradesView {
  const shown = tradesAt(held, now);
  if (shown === undefined) throw new Error(`The Trades read sent holds nothing for gameweek ${latestBegun(deadlineMapOf(held.gameweeks), now)} the latest begun, at ${new Date(now).toISOString()}`);
  return shown;
}
