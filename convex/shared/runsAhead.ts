import { v, type Infer } from "convex/values";
import { begunBy, deadlinePassedSince, earliestOf, isLocked, latestBegun, latestOf, nextDeadline, type LeagueDeadlines } from "../gameweeks/deadline";
import { turnsInHour } from "../gameweeks/hourAnswers";
import { deadlineMapOf, gameweekDeadline } from "../gameweeks/nextGameweek";
import { WAIVER_ORDERS, waiverRulesShape, type LeagueRules, type WaiverOrderType } from "../rules/leagueRulesShape";
import { HOUR_MS, startOfMinute } from "./time";
import type { HeldWaivers, WaiversView } from "../waivers/waiverOrder";
import type { CardAction, DropGoes, HeldCardAction } from "../waivers/waivers";
import { FIRST_RUN_WITHIN_MS, firstRunFrom, latestRunAt } from "../waivers/waiverTimes";

// The waiver runs still to come, and whether each may fall in a gameweek's lock (#1467, #1488).
// A query taking the minute runs again, uncached, every minute for every open screen (#2008), so
// `clockOf` (waiverClock.ts) sends the times for an hour, and Scouting, Claims and the player card
// judge them at their own minute here (`firstRunsAt`), as Claims' waiver order does (`waiversAt`), asking for the hour as league home does
// (../home/homeAt.ts's `clockHourOf`). Pure, so the screens and the server alike.

/** A waiver run still to come, with the gameweek whose lock it may fall in, and so may be skipped, or null
 *  when it surely won't. */
export const runAhead = v.object({ at: v.number(), skippedIf: v.union(v.number(), v.null()) });
export type RunAhead = Infer<typeof runAhead>;

/** The gameweek whose lock a run at `at` may fall in, seen from `now`, or null when it surely
 *  doesn't (#1488): the latest gameweek begun by `at`, unless that one had begun by `now` and isn't
 *  `underWay` (the gameweek under way now, null outside the lock), as its last match is then over.
 *  When a gameweek's last match ends isn't known ahead, so a later one's run is only "may" (Craig,
 *  11 Nov 2026: "skipped if GW12 is still on"). */
export function mayFallInLock(deadlines: LeagueDeadlines, underWay: number | null, now: number, at: number): number | null {
  const gameweek = latestBegun(deadlines, at);
  if (gameweek === null) return null;
  return isLocked(deadlines.get(gameweek) ?? null, now) && gameweek !== underWay ? null : gameweek;
}

/** The run that can first take a player a run may take from `claimableFrom` on, seen from `now`
 *  (#1467): never one already gone, as a run that passed him by was skipped; null with no runs.
 *  Where it may fall in a gameweek's lock, `skippedIf` names that gameweek: the run that takes him
 *  is then the first after its last match, which isn't known ahead (Craig, 11 Nov 2026: "after
 *  GW12's last match"), and every later run up to the next deadline is "may" too, so the claims
 *  one run will try together share it. */
export function firstRunTaking(runs: LeagueRules["waivers"]["runs"], deadlines: LeagueDeadlines, underWay: number | null, claimableFrom: number, now: number): RunAhead | null {
  const at = firstRunFrom(runs, Math.max(claimableFrom, now));
  return at === null ? null : { at, skippedIf: mayFallInLock(deadlines, underWay, now, at) };
}

/** What `clockOf` sends for any minute of its hour: the league's runs under the rules in force now, its
 *  deadlines (null where none is known), and which of the gameweeks that can be the latest begun in
 *  that hour (`lockCandidates`) have a match not yet over (waiverLock.ts's `inWaiverLock`). */
export const heldWaiverClock = v.object({
  runs: waiverRulesShape.fields.runs,
  /** The run times a rule change brings in from a later gameweek's deadline, first first (S03.11, S08.34). */
  laterRuns: v.array(v.object({ since: v.number(), runs: waiverRulesShape.fields.runs })),
  gameweeks: v.array(gameweekDeadline),
  underWay: v.array(v.number()),
  /** When the last of those gameweeks' matches ended, or null where none has or it wasn't kept: a run
   *  whose time fell before it is skipped (`S08.11`). */
  lastEnded: v.union(v.number(), v.null()),
  /** The run time of the league's last run, made or skipped, or null before any: none up to it is
   *  still to come. */
  ranAt: v.union(v.number(), v.null()),
  /** The run times in force before those now, each up to the moment a change ended it, first first:
   *  those ended since `ranAt`, so a run time is only due if it was one when it came. */
  earlierRuns: v.array(v.object({ until: v.number(), runs: waiverRulesShape.fields.runs })),
  /** Whether this site makes its runs itself (../heartbeats/heartbeat.ts's `timedJobsOn`): where it
   *  doesn't, as on development, none is due. */
  timed: v.boolean(),
  /** The league's bid orders by the gameweek last begun, first first (`orderAt`): the one in force
   *  before any, and each one a rule change brings in from a gameweek's deadline (S03.11). */
  orders: v.array(v.object({ since: v.union(v.number(), v.null()), order: v.union(...WAIVER_ORDERS.map((each) => v.literal(each))) })),
});
export type HeldWaiverClock = Infer<typeof heldWaiverClock>;

/** The clock's run times alone: those in force now, those a change brings in later, and the deadlines
 *  that bring them in. */
export type RunTimes = Pick<HeldWaiverClock, "runs" | "laterRuns" | "gameweeks">;
/** The run times with the last run: all the job judges a run to make by. */
export type UnmadeRunTimes = RunTimes & Pick<HeldWaiverClock, "ranAt" | "earlierRuns">;
/** Those with which gameweeks are under way too: all the first run is judged by. */
export type LockedRunTimes = UnmadeRunTimes & Pick<HeldWaiverClock, "underWay" | "lastEnded" | "timed">;

/** The gameweeks that can be the latest begun at some minute of the hour starting at `hour`: the
 *  latest begun at its start, and every one begun after it by the hour's end. */
export function lockCandidates(deadlines: LeagueDeadlines, hour: number): number[] {
  const atStart = latestBegun(deadlines, hour);
  return begunBy(deadlines, hour + HOUR_MS).filter((gameweek) => atStart === null || gameweek >= atStart);
}

/** The run that can first take a player a run may take from `claimableFrom` on. */
export type FirstRunOf = (claimableFrom: number) => RunAhead | null;

/** The gameweek under way at `now`, in the lock, or null outside it, given which gameweeks are
 *  under way: waiverLock.ts's `underWayIn`. Pure. */
export function underWayAt(deadlines: LeagueDeadlines, underWay: readonly number[], now: number): number | null {
  const latest = latestBegun(deadlines, now);
  return latest !== null && underWay.includes(latest) ? latest : null;
}

/** The league's run times stretch by stretch, each in force from `from` up to `until`: those in force
 *  now, then each a rule change brings in from its gameweek's deadline (S03.11, S08.34). One whose
 *  deadline isn't known yet is left out. Pure. */
function runStretches({ runs, laterRuns, gameweeks }: RunTimes) {
  const later = laterRuns.flatMap(({ since, runs: changed }) => {
    const from = earliestOf(gameweeks.flatMap(({ gameweek, deadline }) => (gameweek >= since && deadline !== null ? [deadline] : [])));
    return from === null ? [] : [{ runs: changed, from }];
  });
  return [{ runs, from: -Infinity }, ...later].map((stretch, index) => ({ ...stretch, until: later.at(index)?.from ?? Infinity }));
}

/** The soonest a run can still come, seen from `now`: a screen's minute starts at the very time of a
 *  run made in it, so that run is past once made, and still to come until then. Pure. */
const afterLastRun = ({ ranAt }: Pick<HeldWaiverClock, "ranAt">, now: number) => (ranAt === null ? now : Math.max(now, ranAt + 1));

/** The run times in force at `at`, as rulesHistory.ts's `rulesInForceAt` has them. Pure. */
const runsInForce = (times: UnmadeRunTimes, at: number) =>
  (times.earlierRuns.find(({ until }) => at < until) ?? runStretches(times).findLast(({ from }) => from <= at) ?? times).runs;

/** The run the job still has to make or skip at `now` (waiverRun.ts's `startLeagueDue`), or null: the
 *  latest run time come, if it was one when it came (#1468; S08.34), until a run for it is on record,
 *  however late. A league with none on record can't be told from one that owes none, so its first is
 *  only one come within FIRST_RUN_WITHIN_MS. Pure. */
export function unmadeRunAt(times: UnmadeRunTimes, now: number): number | null {
  const at = latestRunAt(runsInForce(times, now), now);
  if (at === null || latestRunAt(runsInForce(times, at), at) !== at) return null;
  return at > (times.ranAt ?? now - FIRST_RUN_WITHIN_MS) ? at : null;
}

/** The run due at `now`, or null: the job's (`unmadeRunAt`), unless it will only skip it, as
 *  waiverLock.ts's `runInWaiverLock` has it. Pure. */
function dueRunAt(clock: LockedRunTimes, now: number): number | null {
  const at = clock.timed ? unmadeRunAt(clock, now) : null;
  const deadlines = deadlineMapOf(clock.gameweeks);
  if (at === null || underWayAt(deadlines, clock.underWay, now) !== null) return null;
  const begun = latestBegun(deadlines, now);
  const inTheLock = begun !== null && clock.lastEnded !== null && at >= (deadlines.get(begun) ?? Infinity) && at < clock.lastEnded;
  return inTheLock ? null : at;
}

/** `firstRunTaking` at `now`, from `clockOf`'s times or League home's: the run due (`dueRunAt`) for
 *  a player it takes, else the first that comes while its times are in force. */
export function firstRunsAt(clock: LockedRunTimes, now: number): FirstRunOf {
  const deadlines = deadlineMapOf(clock.gameweeks);
  const underWayNow = underWayAt(deadlines, clock.underWay, now);
  const stretches = runStretches(clock);
  const soonest = afterLastRun(clock, now);
  const due = dueRunAt(clock, now);
  return (claimableFrom) => {
    if (due !== null && claimableFrom <= due) return { at: due, skippedIf: null };
    for (const { runs, from, until } of stretches) {
      const run = firstRunTaking(runs, deadlines, underWayNow, Math.max(claimableFrom, from, soonest), now);
      if (run !== null && run.at < until) return run;
    }
    return null;
  };
}

/** Whether bids have closed at `now` on a player `firstRun` can first take: its minute has passed and
 *  it is still to be made (`S08.39`). A bid put in within that minute counts. Pure. */
export const bidsClosedAt = (firstRun: Pick<RunAhead, "at"> | null, now: number): boolean => firstRun !== null && firstRun.at < startOfMinute(now);

/** Each of the league's run times' next run from `now`, soonest first, one kept through a change
 *  once: a changed time's from the deadline that brings it in, and one it ends only before it. */
function nextRunsAt(times: RunTimes, now: number): number[] {
  const next = new Map<string, number>();
  for (const { runs, from, until } of runStretches(times)) {
    for (const run of runs) {
      const time = `${run.day} ${run.hour}:${run.minute}`;
      const at = firstRunFrom([run], Math.max(from, now));
      if (at !== null && at < until && !next.has(time)) next.set(time, at);
    }
  }
  return [...next.values()].sort((one, other) => one - other);
}

/** The league's next waiver run from `now`, the lock aside, or null with no runs: test mode's. */
export const nextRunAt = (times: RunTimes, now: number): number | null => nextRunsAt(times, now).at(0) ?? null;

/** The bid order a run at `at` settles by: the one in force since the latest gameweek begun by then,
 *  so a changed one shows as soon as the run shown falls after the deadline it waits for (S03.11,
 *  S08.32). The player card's; Claims names the order in force, as its list is (waiverOrder.ts). */
export function orderAt({ gameweeks, orders }: HeldWaiverClock, at: number): WaiverOrderType {
  const begun = latestBegun(deadlineMapOf(gameweeks), at);
  const inForce = orders.findLast(({ since }) => since === null || (begun !== null && since <= begun));
  if (inForce === undefined) throw new Error(`The waiver clock sent no bid order for ${new Date(at).toISOString()}`);
  return inForce.order;
}

/** The latest gameweek the league has seen end by `now`, given which gameweeks are under way: the
 *  latest begun once its last match is over, and the one begun before it while it is under way;
 *  null before any has (waiverLock.ts's `latestEnded`). Pure. */
export function endedAt(deadlines: LeagueDeadlines, underWay: readonly number[], now: number): number | null {
  const begun = begunBy(deadlines, now);
  const latest = latestOf(begun);
  if (latest === null || !underWay.includes(latest)) return latest;
  return latestOf(begun.filter((gameweek) => gameweek < latest));
}

/** Every latest gameweek ended (`endedAt`) that some minute of the hour starting at `hour` can
 *  see, with `underWay` as `clockOf` sends it: the one at the hour's start, and the one from each
 *  deadline passed in the hour. Pure. */
export function endedInHour(deadlines: LeagueDeadlines, underWay: readonly number[], hour: number): (number | null)[] {
  return [...new Set(turnsInHour(deadlines.values(), hour).map((now) => endedAt(deadlines, underWay, now)))];
}

/** Whether the free agent window is open at `now`, the lock aside: no gameweek begun yet, or it
 *  opened (at `openedAt`, waiverOrder.ts's `windowOpenedAt`) since the latest begun one's deadline
 *  (#1199, S04.52). Made runs never fall in the lock, so one after the deadline came after the
 *  gameweek's last match; a draft that ends in it opens the window once the lock is over. Pure. */
export function windowOpenAt(deadlines: LeagueDeadlines, openedAt: number | null, now: number): boolean {
  const gameweek = latestBegun(deadlines, now);
  if (gameweek === null) return true;
  const deadline = deadlines.get(gameweek) ?? null;
  return deadline !== null && openedAt !== null && openedAt > deadline;
}

/** The league's waivers as Claims shows them at `now` (#2008), from what waiverOrder.ts's
 *  `ofLeague` sent for `now`'s hour, which holds every order a minute of it can see
 *  (`endedInHour`), so none missing is a fault, never a wait. */
export function waiversAt(held: HeldWaivers, now: number): WaiversView {
  const shown = heldWaiversAt(held, now);
  if (shown === undefined) throw new Error(`The waiver order sent holds none with gameweek ${endedAt(deadlineMapOf(held.clock.gameweeks), held.clock.underWay, now)} the latest ended, at ${new Date(now).toISOString()}`);
  return shown;
}

/** `waiversAt` from an answer sent for an earlier hour, held while `now`'s loads (#4731): the order
 *  as the latest gameweek ended at `now` left it, the next runs and the free agent window, or
 *  undefined once a deadline past that hour ends a gameweek it sent no order for. */
export function heldWaiversAt({ orders, windowOpenedAt, clock, ...held }: HeldWaivers, now: number): WaiversView | undefined {
  const deadlines = deadlineMapOf(clock.gameweeks);
  const ended = endedAt(deadlines, clock.underWay, now);
  const order = orders.find((each) => each.ended === ended);
  if (order === undefined) return undefined;
  const underWay = underWayAt(deadlines, clock.underWay, now);
  const locked = underWay !== null;
  // The run due stays the next until it is made, as `firstRunsAt` tells the bids in it.
  const runs = nextRunsAt(clock, dueRunAt(clock, now) ?? afterLastRun(clock, now)).map((at) => ({ at, skippedIf: mayFallInLock(deadlines, underWay, now, at) }));
  const open = windowOpenAt(deadlines, windowOpenedAt, now);
  const next = nextDeadline(deadlines, now);
  // Shut, with its first run after the next deadline: the window opens after that gameweek's last
  // match, and lasts to the deadline after it.
  const waitsOn = open || locked || runs.length === 0 ? null : runs[0].skippedIf;
  const waitedDeadline = waitsOn === null ? null : (deadlines.get(waitsOn) ?? null);
  return {
    ...held,
    teams: order.teams,
    runs,
    locked,
    windowOpen: open,
    windowShuts: waitedDeadline === null ? next : nextDeadline(deadlines, waitedDeadline),
    resetsAfter: underWay ?? next?.gameweek ?? null,
    tableAfter: order.tableAfter,
  };
}

/** A pending claim as waiverClaims.ts holds it (`HeldPendingClaim`): from when a run may take its
 *  player, or null once he is no longer on waivers. */
type HeldClaimable = { claimableFrom: number | null };

/** The pending claims as the screens show them (waiverClaims.ts's `PendingClaim`), each with the run that settles it: the first that can
 *  take its player, or once he is no longer on waivers the next, which fails it. */
export function pendingClaimsAt<Claim extends HeldClaimable>(held: readonly Claim[], firstRunOf: FirstRunOf): (Omit<Claim, "claimableFrom"> & { run: RunAhead | null })[] {
  return held.map(({ claimableFrom, ...claim }) => ({ ...claim, run: firstRunOf(claimableFrom ?? -Infinity) }));
}

/** How many pending claims a run at `now` would decide (`S08.31`): every claim but those for a
 *  player whose 24 hours aren't up, as waiverRun.ts tries them. One for a player no longer on
 *  waivers (`claimableFrom` null) is decided too: it fails. Pure. */
export function claimsDueAt(held: readonly HeldClaimable[], now: number): number {
  return held.filter(({ claimableFrom }) => claimableFrom === null || claimableFrom <= now).length;
}

/** Whether a drop at `now` sends him straight back to the free agents, never onto waivers: the churn
 *  rule, a free agent picked up at `pickedUpAt` with no deadline passed since (spec/08). Only his
 *  pickup sets `pickedUpAt`, so a man who came by trade or a commissioner's move goes on waivers
 *  (S08.6). Pure, so the drop and the card's line before it judge alike (#4516). */
export function churnedAt(deadlines: LeagueDeadlines, pickedUpAt: number | null | undefined, now: number): boolean {
  return pickedUpAt !== null && pickedUpAt !== undefined && !deadlinePassedSince(deadlines, pickedUpAt, now);
}

/** Where a drop at `now` sends him (#4516): onto waivers, back to the free agents (`churnedAt`) or,
 *  once he has left the Premier League, to nobody. Pure. */
function dropGoesAt({ pickedUpAt, gone }: Extract<HeldCardAction, { kind: "drop" }>, deadlines: LeagueDeadlines, now: number): DropGoes {
  if (gone) return "gone";
  return churnedAt(deadlines, pickedUpAt, now) ? "freeAgent" : "waivers";
}

/** The player card's action as the screens show it: a drop, claim or pickup shut while a gameweek
 *  is under way at `now`, the waiver lock (#4511), a drop with where it sends him (`dropGoesAt`); a claim with the run that can first take him,
 *  and whether a bid the caller's team won still holds it at the back at `now`, judged from
 *  `clockOf`'s times: under rotating for good, under reverse table order until a gameweek ends, as
 *  waiverOrder.ts's `winnersNow` counts winners (#2648). The bid order is that run's (`orderAt`). */
export function cardActionAt(held: HeldCardAction, clock: HeldWaiverClock, now: number): CardAction {
  if (held.kind === "none" || held.kind === "held" || held.kind === "notDrafted") return held;
  const deadlines = deadlineMapOf(clock.gameweeks);
  const shut = underWayAt(deadlines, clock.underWay, now) !== null;
  if (held.kind === "drop") return { kind: "drop", shut, goes: dropGoesAt(held, deadlines, now) };
  if (held.kind === "pickUp") return { ...held, shut };
  const { claimableFrom, won, ...claim } = held;
  const firstRun = firstRunsAt(clock, now)(claimableFrom);
  const order = orderAt(clock, firstRun?.at ?? now);
  const wonBid = won !== null && (order === "rotating" || won.gameweek === endedAt(deadlines, clock.underWay, now));
  return { ...claim, shut, firstRun, closed: bidsClosedAt(firstRun, now), order, wonBid };
}
