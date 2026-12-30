import { useEffect, useState } from "react";
import { SECOND_MS } from "../../convex/shared/time";
import { serverNow } from "../shared/serverClock";
import type { DraftState } from "./seam";
import { timeLeftWords } from "./words";

/** The clock of the pick on the clock, as the draft holds it. */
export type PickClock = Extract<DraftState, { status: "live" }>["clock"];

/** The pick on the clock: its number, its clock and its pick time, in seconds. */
export type OnTheClock = { pick: number; clock: PickClock; pickSeconds: number };

/** How long the pick on the clock has left at `now`: its full time while its clock waits to start,
 *  the 10 seconds after the pick before it, and frozen where the commissioner paused it. */
function leftAt({ startsAt, endsAt, pausedAt }: PickClock, now: number): number {
  return endsAt - Math.max(pausedAt ?? now, startsAt);
}

/** The time the pick on the clock has left, counted down each second, standing still while the
 *  draft is paused. */
export function ClockLeft({ onTheClock: { clock } }: { onTheClock: OnTheClock }) {
  const now = useNowWhile(clock.pausedAt === undefined);
  return <span className="tabular-nums">{timeLeftWords(leftAt(clock, now))}</span>;
}

/** When the commissioner paused the draft, on a pick's clock or after the last pick; undefined
 *  while it runs, or before it starts and once it is over. */
export function pausedAtOf(draft: DraftState): number | undefined {
  if (draft.status === "live") return draft.clock.pausedAt;
  return draft.status === "ending" ? draft.pausedAt : undefined;
}

/** A wait that runs until `until`, frozen at `pausedAt` while the draft is paused: the 10 seconds
 *  the reader has to undo his own pick (#1458), until the next clock's start or the draft's end, or
 *  those same 10 seconds before the next clock starts, when its Draft and Pick for can't be pressed
 *  yet (S04.60). */
export type Countdown = { until: number; pausedAt?: number };

/** How long is left of `countdown`, counted down each second; null with none, or once it is up. */
export function useCountdown(countdown: Countdown | null): number | null {
  const now = useNowWhile(countdown !== null && countdown.pausedAt === undefined);
  const left = countdown === null ? 0 : countdown.until - (countdown.pausedAt ?? now);
  return left > 0 ? left : null;
}

/** The wait until the pick on the clock's clock starts, when it can be made (S04.60). */
export const clockStartOf = ({ startsAt, pausedAt }: PickClock): Countdown => ({ until: startsAt, pausedAt });

/** The time now by the server's clock (S04.24), read again each second while `ticking`, and in the
 *  render it starts, so a clock resumed never draws the time it held from before its pause (#1437). */
function useNowWhile(ticking: boolean): number {
  const [now, setNow] = useState(serverNow);
  const [wasTicking, setWasTicking] = useState(ticking);
  if (ticking !== wasTicking) {
    setWasTicking(ticking);
    if (ticking) setNow(serverNow());
  }
  useEffect(() => {
    if (!ticking) return;
    const timer = setInterval(() => setNow(serverNow()), SECOND_MS);
    return () => clearInterval(timer);
  }, [ticking]);
  return now;
}
