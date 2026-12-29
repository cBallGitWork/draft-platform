// Waivers and free agency, written from the spec alone (spec/08, spec/03 and what they point to).
// Times are milliseconds since 1970 (UTC) unless a comment says otherwise.
// A case the spec doesn't settle throws "silent: ...".
//
// Not here because the spec has none: bids of money and budgets ("bid" is only the screen's word for a
// claim; "no money changes hands", SPEC.md glossary), claim limits per season, week or team, a can't-drop
// list (spec/08), and a maximum per area in a squad (spec/03, SPEC.md Out of scope).

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MINUTE = 60_000;

export const WAIVER_HOURS = 24; // spec/08: "at least 24 hours before a run can take him"
export const SQUAD_CEILING = 25; // S15.9, spec/03: never above 25, whatever the league's limits
export const MAX_PENDING_CLAIMS = 300; // S08.16

export function silent(what: string): never {
  throw new Error("silent: " + what);
}

// ---------------------------------------------------------------------------------------------
// The league's rules, and when a change counts
// ---------------------------------------------------------------------------------------------

export type OrderType = "reverseTable" | "rotating";
/** day: 0 Sunday to 6 Saturday, UK time. */
export type RunTime = { day: number; hour: number; minute: number };

export const DEFAULT_ORDER_TYPE: OrderType = "reverseTable"; // S03.5
export const DEFAULT_RUNS: RunTime[] = [
  { day: 3, hour: 18, minute: 0 }, // S08.22, S03.5: Wednesday and Thursday, 18:00 UK
  { day: 4, hour: 18, minute: 0 },
];
export const DEFAULT_UNDRAFTED: "waivers" | "freeAgents" = "waivers"; // spec/04, The picks (2 Nov 2026)

export type Area =
  | "goalkeeper"
  | "defence"
  | "defensiveMidfield"
  | "midfield"
  | "attackingMidfield"
  | "attack";

export type SquadRules = {
  maxSquad: number | null;
  minSquad: number;
  minPerArea: Partial<Record<Area, number>>;
  maxPerClub: number | null; // spec/03: off (null) by default
  classic: boolean;
};

export const DEFAULT_MIN_PER_AREA: Partial<Record<Area, number>> = {
  goalkeeper: 2, // S03.13
  defence: 4,
  midfield: 3,
  attack: 2,
};

/** spec/03: a default by the league's size, which Craig keeps and edits; S13.15: 8 teams have 16. */
export function defaultMaxSquad(teams: number): number {
  if (teams === 8) return 16;
  return silent("the default maximum squad for a league of any size but 8 teams");
}

/** spec/03: a maximum above 25 is refused when saved. */
export function maxSquadCanBeSaved(max: number): boolean {
  return max <= SQUAD_CEILING;
}

/**
 * S03.11, S08.34: every rule change (run times, waiver order, squad limits) counts from the next
 * deadline after it was saved. `changes[0]` is what the league began with.
 */
export function ruleInForce<T>(
  changes: { savedAt: number; value: T }[],
  deadlines: number[],
  at: number,
): T {
  let value = changes[0].value;
  const later = changes.slice(1).sort((a, b) => a.savedAt - b.savedAt);
  for (const c of later) {
    if (deadlines.some((d) => d > c.savedAt && d <= at)) value = c.value;
  }
  return value;
}

// ---------------------------------------------------------------------------------------------
// When the runs fall (UK time)
// ---------------------------------------------------------------------------------------------

/** 01:00 UTC on the last Sunday of a month (0-based): when UK clocks change in March and October. */
function clockChange(year: number, month: number): number {
  const last = new Date(Date.UTC(year, month + 1, 0));
  return Date.UTC(year, month, last.getUTCDate() - last.getUTCDay(), 1);
}

/** A UK wall-clock time as an instant (S08.22: the runs are UK times). month is 1 to 12. */
export function ukTime(y: number, month: number, d: number, h: number, min: number): number {
  const asGmt = Date.UTC(y, month - 1, d, h, min);
  const start = clockChange(y, 2);
  const end = clockChange(y, 9);
  const inSummer = (t: number) => t >= start && t < end;
  const gmtOk = !inSummer(asGmt);
  const bstOk = inSummer(asGmt - HOUR);
  if (gmtOk && bstOk) return silent("a run time in the hour that happens twice when the clocks go back");
  if (!gmtOk && !bstOk) return silent("a run time in the hour that is skipped when the clocks go forward");
  return bstOk ? asGmt - HOUR : asGmt;
}

/** S08.22, S08.34: every scheduled run from `from` up to and including `to`, on the times then in force. */
export function scheduledRuns(
  changes: { savedAt: number; value: RunTime[] }[],
  deadlines: number[],
  from: number,
  to: number,
): number[] {
  const out = new Set<number>();
  const sets = changes.map((c) => c.value);
  for (let day = from - 2 * DAY; day <= to + 2 * DAY; day += DAY) {
    const u = new Date(day);
    for (const set of sets) {
      for (const r of set) {
        if (r.day !== u.getUTCDay()) continue;
        const at = ukTime(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate(), r.hour, r.minute);
        if (at < from || at > to) continue;
        const inForce = ruleInForce(changes, deadlines, at);
        if (inForce.some((x) => x.day === r.day && x.hour === r.hour && x.minute === r.minute)) out.add(at);
      }
    }
  }
  return [...out].sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------------------------
// The week: locked, claims only, or the window
// ---------------------------------------------------------------------------------------------

export type Gameweek = {
  deadline: number;
  /** When its last match was over; null while it isn't. Unticked gameweeks count too (S13.16). */
  lastMatchOver: number | null;
};

export type MatchState =
  | { state: "over"; at: number }
  | { state: "toCome" } // not kicked off, or being played
  | { state: "abandoned"; at: number } // counts as never played (spec/05)
  | { state: "postponed" }; // no new date in this gameweek (S05.4, S05.54)

/** spec/08 "until the gameweek's last match is over"; a postponed match holds nothing open (S05.54). */
export function lastMatchOver(matches: MatchState[]): number | null {
  if (matches.some((m) => m.state === "toCome")) return null;
  const ends = matches.flatMap((m) => (m.state === "over" || m.state === "abandoned" ? [m.at] : []));
  if (ends.length === 0) return silent("when the lock ends in a gameweek whose every match is postponed");
  return Math.max(...ends);
}

export type League = {
  /** When the draft ended; "running" while it is to come or live; "none" if filled without a draft. */
  draft: number | "running" | "none";
  /** Every gameweek of the season, in order. */
  gameweeks: Gameweek[];
  /** The runs made so far, scheduled or pressed (S08.31). A skipped run is not one of them. */
  runsMade: { scheduled: number; madeAt: number }[];
  frozenForDeletion?: boolean;
};

export type Phase =
  | "beforeDraft" // nothing at all (S08.1)
  | "preSeason" // the draft is over, no gameweek has begun and no run has been made
  | "locked" // deadline to last match over: no claims, drops or pickups
  | "claims" // last match over to the first run: claims and drops, no free agents
  | "window"; // first run to the next deadline: claims, drops and free agents

export function phaseAt(league: League, t: number): Phase {
  if (league.frozenForDeletion) return silent("waivers and free agency in a league frozen for deletion");
  if (league.draft === "none") {
    return silent("when waivers and free agency open in a league filled without a draft (S08.1)");
  }
  if (league.draft === "running" || t < league.draft) return "beforeDraft"; // S08.1
  const draftOver = league.draft;
  const begun = league.gameweeks.filter((g) => g.deadline <= t); // the deadline itself is locked
  const made = (since: number) =>
    league.runsMade.some((r) => r.scheduled >= since && r.madeAt <= t);
  if (begun.length === 0) return made(draftOver) ? "window" : "preSeason";
  const gw = begun[begun.length - 1];
  if (gw.lastMatchOver === null || t < gw.lastMatchOver) return "locked";
  if (begun.length === league.gameweeks.length) {
    return silent("claims, drops and free agents once the season's last gameweek is over");
  }
  return made(gw.lastMatchOver) ? "window" : "claims";
}

/** May a new claim be put in? spec/08 (the window, the lock), S08.1. */
export function newClaimsOpen(phase: Phase): boolean {
  return phase === "claims" || phase === "window" || phase === "preSeason";
}

/** May a manager drop a player by hand? Same times as claims. */
export function dropsOpen(phase: Phase): boolean {
  return newClaimsOpen(phase);
}

/** May a free agent be picked up? Only in the window. */
export function pickupsOpen(phase: Phase): boolean {
  if (phase === "preSeason") {
    return silent("free agent pickups after the draft but before any run, with no gameweek begun yet");
  }
  return phase === "window";
}

/**
 * Is this run skipped? S08.1: before the draft is over. spec/08: in the lock. S08.11: a late run looks
 * at now as well as at its own time. For Run waivers now (S08.31) both times are when it is pressed.
 */
export function runIsSkipped(league: League, scheduled: number, now: number): boolean {
  return [scheduled, now].some((t) => {
    const p = phaseAt(league, t);
    return p === "locked" || p === "beforeDraft";
  });
}

/** S08.23: a second run for the same time does nothing. */
export function runAlreadyMade(league: League, scheduled: number): boolean {
  return league.runsMade.some((r) => r.scheduled === scheduled);
}

/** S08.23: a run that fails leaves every claim undone; out of retries, managers see it is late. */
export function afterFailedRun(retriesLeft: number) {
  return retriesLeft > 0
    ? { claimsDone: 0, next: "tryAgainAtOnce" as const }
    : { claimsDone: 0, next: "emailAdmin" as const, managersSee: "Waivers delayed" };
}

// ---------------------------------------------------------------------------------------------
// How a player gets onto waivers, and off them
// ---------------------------------------------------------------------------------------------

export type Availability =
  | { where: "waivers"; clearsAt: number } // the first run at or after clearsAt can take him
  | { where: "freeAgent" };

/** How he came to the team he is leaving. */
export type Arrival = "freeAgent" | "claim" | "draft" | "trade" | "commissioner";

/** Where a player goes when a team lets him go, by hand, by a winning claim or by a pickup. */
export function afterDrop(p: {
  droppedBy: "manager" | "commissioner";
  arrival: Arrival;
  arrivedAt: number;
  droppedAt: number;
  deadlines: number[];
  /** The team signed him as a free agent this window, traded him away and got him back. */
  backByTrade?: boolean;
  hasLeft?: boolean;
}): Availability {
  if (p.hasLeft) return silent("where a player who has left the competition goes when he is dropped");
  const waivers: Availability = { where: "waivers", clearsAt: p.droppedAt + WAIVER_HOURS * HOUR };
  // S15.21: a commissioner's release is always 24 hours on waivers, never straight to free agency.
  if (p.droppedBy === "commissioner") return waivers;
  if (p.backByTrade) {
    return silent("the churn rule for a man traded away and back to the team that signed him, before the deadline");
  }
  // Churn: a free agent picked up and dropped before the next deadline is a free agent again at once.
  // S08.6: only for the manager who picked him up; one who came by trade or commissioner goes on waivers.
  const deadlinePassed = p.deadlines.some((d) => d > p.arrivedAt && d <= p.droppedAt);
  if (p.arrival === "freeAgent" && !deadlinePassed) return { where: "freeAgent" };
  return waivers;
}

/** S08.13: a free agent nobody picks up goes back on waivers at the deadline, for the next run. */
export function freeAgentAtDeadline(deadline: number): Availability {
  return { where: "waivers", clearsAt: deadline };
}

/** S08.8: new to the Premier League mid-season, or back in it, he goes on waivers for the next run. */
export function newToTheLeague(arrivedAt: number): Availability {
  return { where: "waivers", clearsAt: arrivedAt };
}

/** spec/04 (undrafted players), S08.8 ("for the next run, as players nobody drafts do"), S08.38. */
export function undrafted(
  setting: "waivers" | "freeAgents",
  putOnWaiversAt: number | null,
): Availability | { where: "held"; shownAs: "released" } {
  if (setting === "freeAgents") return { where: "freeAgent" };
  if (putOnWaiversAt === null) return { where: "held", shownAs: "released" }; // S08.38: no bids, no signings
  return { where: "waivers", clearsAt: putOnWaiversAt };
}

/** S08.36 hides a man with no position; it doesn't say what he is once he gets one. */
export function firstPositionArrives(ranWhileHidden: boolean): "stillOnWaivers" {
  if (ranWhileHidden) {
    return silent("whether a man hidden for having no position, whose run has gone by, is a free agent or on waivers once he gets one");
  }
  return "stillOnWaivers";
}

/** spec/08: can this run take him? "A drop on Tuesday at 10:00 makes Wednesday's run." */
export function runCanTake(clearsAt: number, scheduled: number): boolean {
  return clearsAt <= scheduled;
}

/** S08.32: when bids on him settle: the first run that can take him and isn't in the lock. `runs`: those not yet made. */
export function settlesAt(clearsAt: number, runs: number[], isLocked: (t: number) => boolean): number | null {
  const next = [...runs].sort((a, b) => a - b).find((r) => runCanTake(clearsAt, r) && !isLocked(r));
  return next ?? null;
}

/**
 * The run that can take a man let go by a winning claim. His 24 hours start at a run, so when the next
 * run is exactly a day later (Wednesday to Thursday, the default) it turns on which moment counts.
 */
export function canTakeManLetGoByClaim(run: { scheduled: number; madeAt: number }, nextRun: number): boolean {
  const byRunTime = runCanTake(run.scheduled + DAY, nextRun);
  const byMadeAt = runCanTake(run.madeAt + DAY, nextRun);
  if (byRunTime !== byMadeAt) {
    return silent("whether a man let go by a winning claim is dropped at the run's time or when it was made, a day before the next run");
  }
  return byRunTime;
}

/** spec/08, S08.39: due at a run and claimed by nobody, he is a free agent straight after it. */
export function afterRunUnclaimed(clearsAt: number, scheduled: number): Availability {
  return runCanTake(clearsAt, scheduled) ? { where: "freeAgent" } : { where: "waivers", clearsAt };
}

// ---------------------------------------------------------------------------------------------
// The waiver order
// ---------------------------------------------------------------------------------------------

export type TableRow = {
  teamId: string;
  /** Points, then the league's own tie-breaks in its order, each turned so that higher is better (S03.8). */
  keys: number[];
  /** 1 picked first in the draft's first round. */
  draftPlace: number;
};

/** S08.18: reverse draft order: who picked last in the draft is first. Rotating's starting order. */
export function reverseDraftOrder(rows: { teamId: string; draftPlace: number }[]): string[] {
  return [...rows].sort((a, b) => b.draftPlace - a.draftPlace).map((r) => r.teamId);
}

/** spec/08, S08.18: the bottom of the table first; level after the tie-breaks, reverse draft order. */
export function reverseTableOrder(rows: TableRow[]): string[] {
  return [...rows]
    .sort((a, b) => {
      for (let i = 0; i < Math.max(a.keys.length, b.keys.length); i++) {
        const d = (a.keys[i] ?? 0) - (b.keys[i] ?? 0);
        if (d !== 0) return d;
      }
      return b.draftPlace - a.draftPlace;
    })
    .map((r) => r.teamId);
}

/** A team that wins a claim goes to the bottom, in either order. */
export function toTheBottom(order: string[], teamId: string): string[] {
  if (!order.includes(teamId)) return silent("where a team not yet in the waiver order goes in it");
  return [...order.filter((t) => t !== teamId), teamId];
}

/**
 * Reverse table order at a moment: worked out from the table as the last gameweek ended, then each team
 * that has won a claim since goes to the bottom, in the order they won.
 */
export function reverseTableOrderAt(p: {
  tableAtLastGameweekEnd: TableRow[]; // everyone on 0 before the first (S08.18)
  lastEnd: number | null;
  wins: { teamId: string; at: number }[]; // claims won; signing a free agent isn't one
  at: number;
}): string[] {
  let order = reverseTableOrder(p.tableAtLastGameweekEnd);
  const since = p.wins
    .filter((w) => w.at <= p.at && (p.lastEnd === null || w.at >= p.lastEnd))
    .sort((a, b) => a.at - b.at);
  for (const w of since) order = toTheBottom(order, w.teamId);
  return order;
}

/** Has the gameweek ended for the order? Its last match can be over before its points are final. */
export function gameweekHasEndedForOrder(p: { lastMatchOver: number; pointsFinal: number | null; at: number; unticked?: boolean }): boolean {
  if (p.at < p.lastMatchOver) return false;
  if (p.unticked) return true; // S13.16: it scores nothing, so there is nothing to wait for; waivers run as normal
  if (p.pointsFinal !== null && p.at >= p.pointsFinal) return true;
  return silent("the waiver order for a run after the last match is over but before the gameweek's points are final");
}

/** Rotating: from reverse draft order, whoever last won a claim is at the bottom, and it never resets. */
export function rotatingOrderAt(p: {
  teams: { teamId: string; draftPlace: number }[];
  wins: { teamId: string; at: number }[]; // every claim won this season
  at: number;
  /** When the league changed to rotating, if it didn't start on it. */
  changedToRotatingAt?: number;
}): string[] {
  const wins = p.wins.filter((w) => w.at <= p.at).sort((a, b) => a.at - b.at);
  const changed = p.changedToRotatingAt;
  if (changed !== undefined && wins.some((w) => w.at < changed)) {
    return silent("the order a league starts from when it changes to rotating after claims have been won");
  }
  let order = reverseDraftOrder(p.teams);
  for (const w of wins) order = toTheBottom(order, w.teamId);
  return order;
}

// ---------------------------------------------------------------------------------------------
// The squad's limits
// ---------------------------------------------------------------------------------------------

export type Position = "GK" | "CB" | "FB" | "WB" | "DM" | "CM" | "WM" | "AM" | "W" | "SS" | "ST";

/** S06.6: the areas each position can play. */
export const AREAS: Record<Position, Area[]> = {
  GK: ["goalkeeper"],
  CB: ["defence"],
  FB: ["defence"],
  WB: ["defence", "defensiveMidfield", "midfield"],
  DM: ["defensiveMidfield", "midfield"],
  CM: ["midfield"],
  WM: ["midfield", "attackingMidfield"],
  AM: ["attackingMidfield", "attack"], // in attack as false 9 only, which any AM may be
  W: ["attackingMidfield", "midfield"],
  SS: ["attackingMidfield", "attack"],
  ST: ["attack"],
};

export type Player = {
  id: string;
  clubId: string | null;
  /** Those in force in this league, SS included where he has it (S06.9). */
  positions: Position[];
  /** Classic: his line, or null (S22.23). */
  line?: string | null;
  /** S06.1: set by the admin for a player no feed has placed. */
  adminArea?: Area;
  /** He has left the league's competition and is still on the team (S04.6). */
  left?: boolean;
};

/** S08.36, S22.23: the admin's area isn't a position; in a classic league his line is. */
export function hasPosition(p: Player, classic: boolean): boolean {
  return classic ? p.line != null : p.positions.length > 0;
}

/** The areas he can count towards a minimum (S06.6, S06.1). */
export function areasOf(p: Player): Area[] {
  if (p.positions.length === 0) return p.adminArea ? [p.adminArea] : [];
  return [...new Set(p.positions.flatMap((x) => AREAS[x]))];
}

/** spec/03: how many places the area minimums are short, each player filling one, whichever helps most. */
export function areaShortfall(squad: Player[], min: Partial<Record<Area, number>>): number {
  const places: Area[] = [];
  for (const [area, n] of Object.entries(min)) for (let i = 0; i < (n ?? 0); i++) places.push(area as Area);
  const areas = squad.map(areasOf);
  const heldBy: number[] = squad.map(() => -1); // the place each player fills
  const place = (slot: number, seen: Set<number>): boolean => {
    for (let i = 0; i < squad.length; i++) {
      if (seen.has(i) || !areas[i].includes(places[slot])) continue;
      seen.add(i);
      if (heldBy[i] === -1 || place(heldBy[i], seen)) {
        heldBy[i] = slot;
        return true;
      }
    }
    return false;
  };
  let filled = 0;
  for (let s = 0; s < places.length; s++) if (place(s, new Set())) filled++;
  return places.length - filled;
}

/**
 * Whether the squad after a change can fill every area at least as well as the squad before it did, for some
 * best way of filling the squad before (spec/03: each player fills one minimum, "whichever helps the squad").
 * False when the change breaks a minimum that was met: a keeper gone for a striker the squad also lacked.
 */
export function noAreaWorse(before: Player[], after: Player[], min: Partial<Record<Area, number>>): boolean {
  const areas = (Object.entries(min) as [Area, number][]).filter(([, n]) => n > 0);
  const total = areas.reduce((sum, [, n]) => sum + n, 0);
  const best = total - areaShortfall(before, min);
  const tryFill = (index: number, filled: Partial<Record<Area, number>>, sum: number): boolean => {
    if (sum > best) return false;
    if (index === areas.length) return sum === best && areaShortfall(before, filled) === 0 && areaShortfall(after, filled) === 0;
    const [area, most] = areas[index];
    for (let n = most; n >= 0; n--) if (tryFill(index + 1, { ...filled, [area]: n }, sum + n)) return true;
    return false;
  };
  return tryFill(0, {}, 0);
}

export type Limit = "ceiling" | "squadSize" | "minSquad" | "club" | "area";

/** Which limits a change of squad breaks (S08.20, S15.9), and which the spec leaves open. */
export function limitsBroken(
  before: Player[],
  after: Player[],
  rules: SquadRules,
): { broken: Limit[]; unsettled: string[] } {
  const broken: Limit[] = [];
  const unsettled: string[] = [];
  const judge = (limit: Limit, was: number, is: number) => {
    if (is === 0) return;
    if (is > was) broken.push(limit);
    else unsettled.push("a claim by a squad already outside its " + limit + " limit that leaves it outside but no worse");
  };
  if (after.length > SQUAD_CEILING) broken.push("ceiling"); // S15.9: no 26th
  const over = (n: number, max: number | null) => (max === null ? 0 : Math.max(0, n - max));
  judge("squadSize", over(before.length, rules.maxSquad), over(after.length, rules.maxSquad));
  judge("minSquad", Math.max(0, rules.minSquad - before.length), Math.max(0, rules.minSquad - after.length));
  const count = (s: Player[], club: string) => s.filter((p) => p.clubId === club).length;
  for (const club of new Set(after.flatMap((p) => (p.clubId === null ? [] : [p.clubId])))) {
    judge("club", over(count(before, club), rules.maxPerClub), over(count(after, club), rules.maxPerClub));
  }
  if (!rules.classic) {
    // S22.10: a classic league's squad has no limits by line.
    const b = areaShortfall(before, rules.minPerArea);
    const a = areaShortfall(after, rules.minPerArea);
    const stayed = (s: Player[]) => s.filter((p) => !p.left);
    const b2 = areaShortfall(stayed(before), rules.minPerArea);
    const a2 = areaShortfall(stayed(after), rules.minPerArea);
    const verdict = (was: number, is: number) => (is === 0 ? "ok" : is > was ? "broken" : "open");
    if (verdict(b, a) !== verdict(b2, a2)) {
      unsettled.push("whether a player who has left the competition still counts towards an area's minimum");
    } else if (b > 0 && a > 0 && a <= b && !noAreaWorse(before, after, rules.minPerArea)) broken.push("area");
    else judge("area", b, a);
  }
  return { broken: [...new Set(broken)], unsettled };
}

// ---------------------------------------------------------------------------------------------
// Putting a claim in
// ---------------------------------------------------------------------------------------------

export type Claim = { id: string; playerId: string; dropId: string | null };

export type ClaimRefusal =
  | "draftNotOver" // S08.1
  | "locked" // spec/08, S08.14
  | "notOnWaivers" // owned, or a free agent: sign him instead
  | "held" // S08.38
  | "noPosition" // S08.36
  | "runAboutToSettle" // S08.39
  | "nameWhoGoes" // S08.19
  | "withdrawOneFirst"; // S08.16

/**
 * Every reason a new claim is refused; an empty list means it goes in. The same man may be named to go
 * in several claims: the later ones fail at the run (spec/08, "his drop was already gone").
 */
export function newClaimRefusals(p: {
  phase: Phase;
  now: number;
  player: { where: "waivers"; clearsAt: number } | { where: "freeAgent" | "owned" | "held" };
  playerHasPosition: boolean;
  /** Scheduled runs whose time has come but which aren't made yet, leaving out any to be skipped. */
  runsDueNotMade: number[];
  pendingClaims: number;
  squadSize: number;
  maxSquad: number | null;
  dropId: string | null;
}): ClaimRefusal[] {
  const out: ClaimRefusal[] = [];
  if (p.phase === "beforeDraft") out.push("draftNotOver");
  if (p.phase === "locked") out.push("locked");
  const player = p.player;
  if (player.where === "held") out.push("held");
  else if (player.where !== "waivers") out.push("notOnWaivers");
  else if (p.runsDueNotMade.some((r) => runCanTake(player.clearsAt, r) && p.now >= bidsClose(r))) {
    out.push("runAboutToSettle");
  }
  if (!p.playerHasPosition) out.push("noPosition");
  const max = Math.min(p.maxSquad ?? SQUAD_CEILING, SQUAD_CEILING);
  if (p.dropId === null && p.squadSize >= max) out.push("nameWhoGoes");
  if (p.pendingClaims >= MAX_PENDING_CLAIMS) out.push("withdrawOneFirst");
  return out;
}

/** S08.39: bids on a run's players close once its minute has passed: an 18:00 run's at 18:01:00. */
export function bidsClose(scheduled: number): number {
  return (Math.floor(scheduled / MINUTE) + 1) * MINUTE;
}

/** S08.14, S08.39: a claim already in can be withdrawn or re-ranked, even in the lock, until the run. */
export function claimCanBe(change: "withdrawn" | "reRanked" | "givenAnotherDrop", phase: Phase, runMade: boolean): boolean {
  if (runMade) return false;
  if (change === "givenAnotherDrop" && phase === "locked") {
    return silent("changing who a claim drops between the deadline and the last match's end");
  }
  return true;
}

/** spec/08: a manager sees only his own pending claims; the commissioner sees everyone's. */
export function seesPendingClaim(viewer: { teamId: string | null; runsLeague: boolean }, claimTeamId: string): boolean {
  // Whoever runs the league: the commissioner, the co-commissioner (spec/15) or the admin.
  return viewer.runsLeague || viewer.teamId === claimTeamId;
}

/** S08.24, S13.3: claims withdrawn without a run. */
export function claimsWithdrawn(
  why: { playerLeft: string } | { managerGone: string },
  claims: Record<string, Claim[]>,
): { left: Record<string, Claim[]>; letters: { teamId: string; claimId: string }[] } {
  const left: Record<string, Claim[]> = {};
  const letters: { teamId: string; claimId: string }[] = [];
  for (const [teamId, list] of Object.entries(claims)) {
    if ("managerGone" in why) {
      left[teamId] = why.managerGone === teamId ? [] : [...list];
      continue;
    }
    left[teamId] = list.filter((c) => c.playerId !== why.playerLeft);
    for (const c of list) if (c.playerId === why.playerLeft) letters.push({ teamId, claimId: c.id }); // to its manager
  }
  return { left, letters };
}

// ---------------------------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------------------------

export type FailReason =
  | "anotherTeamAhead"
  | "dropGone"
  | "squadLimits"
  | "noPosition" // S08.36
  | "ownedElsewhere" // the commissioner gave him to another team before the run
  | "dropHeldInTrade" // S08.29
  | "backOnWaivers"; // let go by an earlier claim in this run: on waivers for 24 hours from it

export type Outcome =
  | { teamId: string; claim: Claim; result: "won" }
  | { teamId: string; claim: Claim; result: "failed"; reasons: FailReason[]; limits: Limit[] }
  | { teamId: string; claim: Claim; result: "quiet" }; // S08.5: gone, with no letter

export type RunInput = {
  /** The run's own time, or the moment Run waivers now was pressed (S08.31). */
  scheduled: number;
  order: string[];
  /** Each team's claims, his first choice first. */
  claims: Record<string, Claim[]>;
  squads: Record<string, string[]>;
  players: Record<string, Player>;
  /** When each man on waivers clears; a man not in it isn't on waivers. */
  clearsAt: Record<string, number>;
  /** Men in an accepted trade still under review (S08.29). */
  heldInTrade: string[];
  /** The limits in force at the run (S03.11). */
  rules: SquadRules;
  /** The spec is silent on a claim by a squad already outside a limit that leaves it no worse: "allowed"
   *  lets it through, so the rest of the run can still be compared. */
  alreadyOutside?: "allowed";
};

export type RunResult = {
  outcomes: Outcome[]; // in the order they were settled
  waiting: { teamId: string; claim: Claim }[]; // men whose 24 hours aren't up: left in for their own run
  squads: Record<string, string[]>;
  order: string[];
  dropped: { teamId: string; playerId: string }[]; // each then goes where afterDrop says
  freeAgents: string[]; // due and unclaimed (S08.39); one with no position stays hidden (S08.36)
};

/**
 * One run. The first team in the order with a claim left has his claims tried in his own rank: if his
 * first fails, his next is tried. A win sends the team to the bottom at once, and the run goes on from
 * the top of the new order until no claim is left; there is no limit on how many a team wins.
 */
export function runWaivers(input: RunInput): RunResult {
  let order = [...input.order];
  const squads: Record<string, string[]> = {};
  for (const [t, s] of Object.entries(input.squads)) squads[t] = [...s];
  const ownerOf = (id: string) => Object.keys(squads).find((t) => squads[t].includes(id));
  const outcomes: Outcome[] = [];
  const waiting: RunResult["waiting"] = [];
  const dropped: RunResult["dropped"] = [];
  const wonThisRun = new Set<string>();
  const letGoThisRun = new Set<string>();
  const left: Record<string, Claim[]> = {};

  for (const [teamId, list] of Object.entries(input.claims)) {
    if (list.length > 0 && !order.includes(teamId)) silent("where a team not yet in the waiver order goes in it");
    left[teamId] = [];
    for (const claim of list) {
      const clears = input.clearsAt[claim.playerId];
      if (ownerOf(claim.playerId) === undefined) {
        if (clears === undefined) silent("a claim still in for a man who is already a free agent");
        if (!runCanTake(clears, input.scheduled)) {
          waiting.push({ teamId, claim });
          continue;
        }
      }
      left[teamId].push(claim);
    }
  }

  const settle = (teamId: string, claim: Claim): Outcome => {
    const squad = squads[teamId];
    const player = input.players[claim.playerId];
    if (squad.includes(claim.playerId)) return { teamId, claim, result: "quiet" }; // S08.5
    const reasons: FailReason[] = [];
    if (player.left) silent("a claim still in for a man who has left (S08.24 withdraws it as he goes)");
    if (ownerOf(claim.playerId) !== undefined) {
      reasons.push(wonThisRun.has(claim.playerId) ? "anotherTeamAhead" : "ownedElsewhere");
    }
    // A man let go by a claim that won earlier in the run has his own 24 hours to do first.
    if (ownerOf(claim.playerId) === undefined && letGoThisRun.has(claim.playerId)) reasons.push("backOnWaivers");
    if (!hasPosition(player, input.rules.classic)) reasons.push("noPosition"); // S08.36
    let limits: Limit[] = [];
    if (claim.dropId !== null && !squad.includes(claim.dropId)) reasons.push("dropGone");
    else if (claim.dropId !== null && input.heldInTrade.includes(claim.dropId)) reasons.push("dropHeldInTrade");
    else {
      const before = squad.map((id) => input.players[id]);
      const after = [...before.filter((p) => p.id !== claim.dropId), player];
      const check = limitsBroken(before, after, input.rules); // S08.20
      limits = check.broken;
      if (limits.length > 0) reasons.push("squadLimits");
      else if (reasons.length === 0 && check.unsettled.length > 0 && input.alreadyOutside !== "allowed") silent(check.unsettled[0]);
    }
    if (reasons.length > 0) return { teamId, claim, result: "failed", reasons, limits };
    // S08.19: the man named goes only now that the claim has succeeded.
    squads[teamId] = [...squad.filter((id) => id !== claim.dropId), claim.playerId];
    if (claim.dropId !== null) dropped.push({ teamId, playerId: claim.dropId });
    if (claim.dropId !== null) letGoThisRun.add(claim.dropId);
    wonThisRun.add(claim.playerId);
    return { teamId, claim, result: "won" };
  };

  for (;;) {
    const teamId = order.find((t) => (left[t] ?? []).length > 0);
    if (teamId === undefined) break;
    const outcome = settle(teamId, left[teamId].shift() as Claim);
    outcomes.push(outcome);
    if (outcome.result === "won") order = toTheBottom(order, teamId);
    // After a failed claim the team is still the first with a claim left, so his next is tried.
  }

  const freeAgents = Object.keys(input.clearsAt).filter(
    (id) => runCanTake(input.clearsAt[id], input.scheduled) && ownerOf(id) === undefined && !letGoThisRun.has(id),
  );
  return { outcomes, waiting, squads, order, dropped, freeAgents };
}

// ---------------------------------------------------------------------------------------------
// Who hears what
// ---------------------------------------------------------------------------------------------

export type LetterReason = "another team was ahead" | "his drop was already gone" | "the squad's limits" | "X has no position yet";

/** spec/08, S08.36: what a failed claim's letter says. */
export function letterReason(reasons: FailReason[]): LetterReason {
  if (reasons.length !== 1) return silent("which reason a failed claim's letter gives when more than one applies");
  switch (reasons[0]) {
    case "anotherTeamAhead":
      return "another team was ahead";
    case "dropGone":
      return "his drop was already gone";
    case "squadLimits":
      return "the squad's limits";
    case "noPosition":
      return "X has no position yet";
    case "ownedElsewhere":
      return silent("the reason given when the commissioner had already put the man on another team");
    case "backOnWaivers":
      return silent("the reason given when the man was let go by an earlier claim in the same run");
    case "dropHeldInTrade":
      return silent("the reason given when the man to drop is held in a trade under review");
  }
}

/** spec/08, S16.5, S08.5: a win is told to the whole league, a failure to its manager, a quiet one to nobody. */
export function letterGoesTo(o: Outcome): "league" | "itsManager" | "nobody" {
  return o.result === "won" ? "league" : o.result === "failed" ? "itsManager" : "nobody";
}

/** S08.40, S16.17: Run waivers now with no claims in sends the league one letter. */
export function runNowLetterToLeague(claimsSettled: number, claimsWaiting: number): boolean {
  if (claimsSettled > 0) return false;
  if (claimsWaiting > 0) {
    return silent("Run waivers now when the only claims in are for men whose 24 hours aren't up");
  }
  return true;
}

/** S11.1: one email a run to each manager who had a bid in it, unless he has switched it off (S25.4). */
export function resultsEmails(outcomes: Outcome[], switchedOff: string[]) {
  const out: { teamId: string; won: string[]; lost: string[] }[] = [];
  for (const teamId of new Set(outcomes.map((o) => o.teamId))) {
    if (switchedOff.includes(teamId)) continue;
    const mine = outcomes.filter((o) => o.teamId === teamId);
    const won = mine.filter((o) => o.result === "won").map((o) => o.claim.playerId);
    const lost = mine.filter((o) => o.result === "failed").map((o) => o.claim.playerId);
    if (won.length + lost.length === 0) {
      silent("the results email for a manager whose only bids in the run went quietly (S08.5)");
    }
    out.push({ teamId, won, lost });
  }
  return out;
}

/** S08.32: the line beside the player card's bid. `when` is the settling time as shown, "Wed 6pm". */
export function bidLine(when: string, type: OrderType, wonThisGameweek: boolean): string {
  if (type === "rotating") {
    return `Bids settle ${when}. Bid order rotates: the last team to win a bid goes to the back.`;
  }
  const line = `Bids settle ${when}. Bottom of the table bids first.`;
  return wonThisGameweek
    ? line + " A team that wins a bid goes to the back until the gameweek ends."
    : line;
}

/** S08.32: once his bid is in. */
export function bidInLine(when: string): string {
  return `Bid in. You'll hear after ${when}, in Mail.`;
}

/** S08.35: Scouting's line with Show: Released. */
export function releasedLine(type: OrderType): string {
  return (
    "The Status column shows when bids on a released player settle. " +
    (type === "rotating" ? "Last winner goes to the back." : "Bottom of the table bids first.")
  );
}

// ---------------------------------------------------------------------------------------------
// Free agents and drops by hand
// ---------------------------------------------------------------------------------------------

export type PickupRefusal =
  | "notOpen"
  | "notAFreeAgent"
  | "noPosition"
  | "nameWhoGoes"
  | "dropNotYours"
  | "dropHeldInTrade"
  | "ceiling";

/** spec/08: first come, first served in the window; with a full squad, who goes is named and both happen at once. */
export function pickupRefusals(p: {
  phase: Phase;
  player: Player;
  isFreeAgent: boolean; // not owned, on waivers or held (S08.38)
  squad: Player[];
  dropId: string | null;
  heldInTrade: string[];
  rules: SquadRules;
}): PickupRefusal[] {
  const out: PickupRefusal[] = [];
  if (!pickupsOpen(p.phase)) out.push("notOpen");
  if (!p.isFreeAgent) out.push("notAFreeAgent");
  if (!hasPosition(p.player, p.rules.classic)) out.push("noPosition"); // S08.36
  if (p.dropId !== null && !p.squad.some((x) => x.id === p.dropId)) out.push("dropNotYours");
  if (p.dropId !== null && p.heldInTrade.includes(p.dropId)) out.push("dropHeldInTrade"); // S08.29
  const after = [...p.squad.filter((x) => x.id !== p.dropId), p.player];
  const check = limitsBroken(p.squad, after, p.rules);
  if (check.broken.includes("ceiling")) out.push("ceiling"); // S15.9
  if (check.broken.includes("squadSize")) out.push("nameWhoGoes");
  if (out.length === 0) {
    if (check.broken.length > 0) {
      silent("a free agent pickup that breaks the maximum per club, or an area's or the squad's minimum");
    }
    if (check.unsettled.length > 0) silent(check.unsettled[0].replace("a claim", "a free agent pickup"));
  }
  return out;
}

export type DropRefusal = "draftNotOver" | "locked" | "heldInTrade";

/** spec/08: a drop by hand. No can't-drop list, and no lock on a man just picked up. */
export function dropRefusals(p: {
  phase: Phase;
  playerId: string;
  squad: Player[];
  heldInTrade: string[];
  rules: SquadRules;
}): DropRefusal[] {
  const out: DropRefusal[] = [];
  if (p.phase === "beforeDraft") out.push("draftNotOver"); // S08.1
  if (p.phase === "locked") out.push("locked");
  if (p.heldInTrade.includes(p.playerId)) out.push("heldInTrade"); // S08.29
  if (out.length === 0) {
    const after = p.squad.filter((x) => x.id !== p.playerId);
    const { broken } = limitsBroken(p.squad, after, p.rules);
    // S08.29: "Dropping is never restricted" is said of the churn rule only, so it doesn't answer this.
    if (broken.length > 0) silent("a drop by hand that takes the squad below its minimum size or an area's minimum");
  }
  return out;
}
