import { londonOffset } from "./moments";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "./time";

// The UK's days, whatever the clocks: a day is held as its midnight read as UTC. Pure: no I/O.

/** The moment it is `hour`:`minute` in the UK on the UK day whose midnight, read as UTC, is `day`. */
export function ukMoment(day: number, hour: number, minute: number): number {
  const wall = day + hour * HOUR_MS + minute * MINUTE_MS;
  const first = wall - londonOffset(wall);
  return wall - londonOffset(first);
}

/** The UK day `at` falls in, as that day's midnight read as UTC: the `day` ukMoment takes. */
export const ukDayOf = (at: number) => Math.floor((at + londonOffset(at)) / DAY_MS) * DAY_MS;
