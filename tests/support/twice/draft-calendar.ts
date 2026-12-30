// Deadlines and gameweeks, written from the spec alone (SPEC.md, spec/03, 04, 05, 07, 08, 09, 10,
// 12, 13, 14, 16, 18, 20, 24). The project's code and tests were not read.
// Every time is a real instant in epoch milliseconds. "London" is UK wall-clock time.
// A case the spec doesn't settle throws "silent: ...".

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export const DEFAULT_DEADLINE_MINUTES = 15; // S03.3, S05.20
export const CORRECTION_WINDOW = 1 * HOUR; // S07.2, an admin setting
export const DUBIOUS_LOCK = 3 * HOUR; // S24.22, S15.13, an admin setting
export const WAIVER_WAIT = 24 * HOUR; // spec/08, Waivers: "at least 24 hours before a run can take him"
export const TRADE_REVIEW = 24 * HOUR; // spec/08, Trades: Review
export const PATCH_NOTICE = 7 * DAY; // spec/14, Changes and corrections
export const LETTER_LEAD = 24 * HOUR; // S16.14

function silent(what: string): never {
  throw new Error("silent: " + what);
}

// ---------------------------------------------------------------------------------------------
// London clock. Clocks go forward at 01:00 UTC on the last Sunday of March and back at 01:00 UTC
// on the last Sunday of October (UK law, needed by S03.7, S05.72, S08.22, S09.10).

export const SUN = 0, MON = 1, TUE = 2, WED = 3, THU = 4, FRI = 5, SAT = 6;

function lastSundayAt1Utc(year: number, month: number): number {
  const lastDay = new Date(Date.UTC(year, month + 1, 0, 1));
  return lastDay.getTime() - lastDay.getUTCDay() * DAY;
}

export function londonOffset(at: number): number {
  const year = new Date(at).getUTCFullYear();
  const summer = at >= lastSundayAt1Utc(year, 2) && at < lastSundayAt1Utc(year, 9);
  return summer ? HOUR : 0;
}

export type LondonParts = {
  year: number; month: number; day: number; weekday: number; hour: number; minute: number;
};

// month is 1 to 12, weekday 0 (Sunday) to 6 (Saturday)
export function londonParts(at: number): LondonParts {
  const d = new Date(at + londonOffset(at));
  return {
    year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
    weekday: d.getUTCDay(), hour: d.getUTCHours(), minute: d.getUTCMinutes(),
  };
}

// The instant of a London wall-clock time. day may run past the month's ends.
export function londonInstant(year: number, month: number, day: number, hour = 0, minute = 0): number {
  const wall = Date.UTC(year, month - 1, day, hour, minute);
  const asWinter = londonOffset(wall) === 0;
  const asSummer = londonOffset(wall - HOUR) === HOUR;
  if (asWinter && asSummer) silent("a UK time that happens twice on the night the clocks go back");
  if (!asWinter && !asSummer) silent("a UK time that doesn't exist on the night the clocks go forward");
  return asSummer ? wall - HOUR : wall;
}

export function londonDayStart(at: number, daysOn = 0): number {
  const p = londonParts(at);
  return londonInstant(p.year, p.month, p.day + daysOn);
}

export function sameLondonDay(a: number, b: number): boolean {
  return londonDayStart(a) === londonDayStart(b);
}

// ---------------------------------------------------------------------------------------------
// Whose rounds make the calendar

export type Competition = "Premier League" | "Scottish Premiership";

// S05.22, S07.9 and the glossary: gameweek N is Sportmonks' round N. Each competition has rounds of
// its own; the spec never says whose number the gameweeks of a league with Scottish football.
export function calendarCompetition(leaguePlays: Competition[]): Competition {
  if (leaguePlays.length === 1 && leaguePlays[0] === "Premier League") return "Premier League";
  return silent("whose rounds number the gameweeks in a league that plays the Scottish Premiership");
}

// ---------------------------------------------------------------------------------------------
// A gameweek's window

export type Round = {
  n: number;
  firstScheduled: number[]; // the round's kickoffs as FIRST scheduled, never as moved since (S07.9)
};

export type Window = { n: number; start: number };

// S05.72, S07.15: a weekend gameweek starts on its Friday, a midweek one on its Tuesday, London time,
// even when its first match is later. S05.73: Monday goes back to the Friday, Thursday to the Tuesday;
// where that reaches into the gameweek before, it starts at its own first match.
export function windowStart(round: Round, previous: Round | null): number {
  if (round.firstScheduled.length === 0) silent("the window of a round first sent with no kickoff times");
  const first = Math.min(...round.firstScheduled);
  const weekday = londonParts(first).weekday;
  const daysBack = { [FRI]: 0, [SAT]: 1, [SUN]: 2, [MON]: 3, [TUE]: 0, [WED]: 1, [THU]: 2 }[weekday] as number;
  const start = londonDayStart(first, -daysBack);

  if (!previous || previous.firstScheduled.length === 0) return start;
  const previousLast = Math.max(...previous.firstScheduled);
  if (previousLast < start) return start;
  if (previousLast >= first) silent("a round first scheduled to start before the round before it has finished");
  if (weekday === MON || weekday === THU) return first;
  return silent("a round starting on a day other than Monday or Thursday whose Friday or Tuesday reaches into the round before");
}

export function windows(rounds: Round[]): Window[] {
  const inOrder = [...rounds].sort((a, b) => a.n - b.n);
  return inOrder.map((r, i) => ({ n: r.n, start: windowStart(r, i === 0 ? null : inOrder[i - 1]) }));
}

// Glossary, gameweek: from its Friday or Tuesday to the start of the next gameweek's. The last one has
// no next, so it has no end.
export function windowHolding(at: number, all: Window[]): number {
  let held: number | null = null;
  for (const w of [...all].sort((a, b) => a.n - b.n)) if (w.start <= at) held = w.n;
  if (held === null) return silent("a time or a match before the first gameweek's window opens");
  return held;
}

// ---------------------------------------------------------------------------------------------
// Which gameweek a match counts in

export type MatchStatus = "scheduled" | "live" | "finished" | "postponed" | "abandoned" | "awarded";

export type Match = {
  status: MatchStatus; // a postponed match given a new date is "scheduled" again, at that date
  kickoff: number | null;
  fullTime?: number | null;
  adminGameweek?: number | null; // S07.9: the admin can move a match; null once cleared
  lastRecordAt?: number | null; // when the last player who played had Sportmonks' figures, null if not yet
  dubiousGoal?: boolean; // S24.12, a match with at least one goal on the panel
  dubiousSettledAt?: number | null; // when the admin settled the last of them
};

// S05.6, S05.7, S05.70, S05.4: abandoned, awarded, and postponed with no date all count as never played.
export function countsAsNeverPlayed(m: Match): boolean {
  if (m.status === "abandoned" || m.status === "awarded" || m.status === "postponed") return true;
  return m.kickoff === null;
}

// S07.9, S05.22: the gameweek it kicks off in, whatever round Sportmonks has it in, unless the admin
// moved it. S05.72: Saturday to Friday stays, Saturday to Thursday goes to the gameweek before.
// null: it counts in no gameweek.
export function gameweekOfMatch(m: Match, all: Window[]): number | null {
  const moved = m.adminGameweek ?? null;
  if (countsAsNeverPlayed(m)) {
    if (moved !== null && (m.status === "postponed" || m.status === "scheduled"))
      silent("a match with no date that the admin has moved to a gameweek");
    return null;
  }
  if (moved !== null) return moved;
  return windowHolding(m.kickoff as number, all);
}

// S07.9: a rearranged match makes a double (2) or a blank (0) week. Pass one club's matches.
export function clubMatchesInGameweek(clubMatches: Match[], n: number, all: Window[]): number {
  return clubMatches.filter((m) => gameweekOfMatch(m, all) === n).length;
}

// ---------------------------------------------------------------------------------------------
// The deadline

// The gameweek's first kickoff, among the matches that count in it (S05.72: "the deadline moves
// earlier with it"; S14.26 says the same of a match brought forward).
export function firstKickoff(n: number, matches: Match[], all: Window[]): number | null {
  const inIt = matches.filter((m) => gameweekOfMatch(m, all) === n);
  if (inIt.length === 0) return null;
  const first = inIt.reduce((a, b) => ((b.kickoff as number) < (a.kickoff as number) ? b : a));
  const at = first.kickoff as number;
  if ((first.adminGameweek ?? null) !== null && windowHolding(at, all) !== n)
    silent("the deadline of a gameweek whose earliest match is one the admin moved in from outside its dates");
  return at;
}

// S03.3, S05.20, S03.7: a number of real minutes before the first kickoff, clock change or not.
// S05.25: once passed, it stays where it fell. S05.21: a gameweek the feed stops sending keeps its last.
// null: no kickoff time is known yet (S12.38 shows a dash).
export function leagueDeadline(a: {
  now: number;
  firstKickoff: number | null;
  minutesBefore?: number;
  lastDeadline: number | null; // the deadline as it stood before this read
  feedStillSendsIt: boolean;
}): number | null {
  if (a.lastDeadline !== null && a.now >= a.lastDeadline) return a.lastDeadline;
  if (!a.feedStillSendsIt) return a.lastDeadline;
  if (a.firstKickoff === null) {
    if (a.lastDeadline === null) return null;
    return silent("a gameweek whose every match loses its date before its deadline");
  }
  return a.firstKickoff - (a.minutesBefore ?? DEFAULT_DEADLINE_MINUTES) * MINUTE;
}

// S05.25, glossary "deadline" and "under way": one moment locks every lineup; from it the gameweek has
// begun (spec/13, Gameweeks: a gameweek begins at the league's own deadline).
export function hasBegun(now: number, deadline: number | null): boolean {
  return deadline !== null && now >= deadline;
}

// spec/10, The matchup: a rival's lineup is hidden before the deadline and shows at it. The
// commissioner and the admin see only what managers see.
export function rivalLineupShows(now: number, deadline: number | null): boolean {
  return hasBegun(now, deadline);
}

export type Gameweek = { n: number; deadline: number | null };

function byNumber<T extends { n: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => a.n - b.n);
}

// The gameweek whose deadline comes next, null when every one has passed. Unticked gameweeks are
// included: line-ups, waivers and trades run on their normal schedule through them (S13.16).
export function nextToLock(now: number, gameweeks: Gameweek[]): Gameweek | null {
  // One with no date behind a gameweek already begun never locks, so it isn't next (S12.38 names only
  // the gameweek after the one whose deadline has passed).
  const inOrder = byNumber(gameweeks);
  const lastBegun = Math.max(-Infinity, ...inOrder.filter((g) => hasBegun(now, g.deadline)).map((g) => g.n));
  const left = inOrder.filter((g) => g.n > lastBegun);
  if (left.length === 0) return null;
  if (left[0].deadline === null && left.some((g) => g.deadline !== null))
    silent("which gameweek is next when one with no date sits before one that has a deadline");
  return left[0];
}

// S03.11, S08.34, S03.9, spec/06 (positions): a change counts from the first deadline after it is
// saved; the gameweek under way finishes on the rules it began with.
export type Change<T> = { savedAt: number; value: T };

export function ruleInForce<T>(at: number, start: T, changes: Change<T>[], deadlines: number[]): T {
  let value = start;
  for (const c of [...changes].sort((x, y) => x.savedAt - y.savedAt)) {
    const from = deadlines.filter((d) => d > c.savedAt).sort((x, y) => x - y)[0];
    if (from !== undefined && from <= at) value = c.value;
  }
  return value;
}

// S03.11 on the deadline rule itself: the new gap is the next gameweek's rule, so it sets that
// gameweek's deadline, as long as neither the old nor the new time has gone when it is saved.
export function deadlineAfterGapChange(a: {
  savedAt: number; firstKickoff: number; oldMinutes: number; newMinutes: number;
}): number {
  const oldAt = a.firstKickoff - a.oldMinutes * MINUTE;
  const newAt = a.firstKickoff - a.newMinutes * MINUTE;
  if (a.savedAt >= oldAt) return oldAt; // under way: it keeps the rules it began with
  if (a.savedAt >= newAt) silent("a longer deadline gap saved when the next deadline would already have gone under it");
  return newAt;
}

// ---------------------------------------------------------------------------------------------
// The site's one deadline, for scoring versions

// S14.18: the default 15 minutes, whatever a league sets.
// S14.14, S14.26: it follows the first kickoff, later or earlier. null: the rules in force carry on.
export function patchStart(first: number | null): number | null {
  return first === null ? null : first - DEFAULT_DEADLINE_MINUTES * MINUTE;
}

// spec/14: a patch takes effect from a deadline at least 7 days after it is announced.
export function patchMayStartAt(announcedAt: number, start: number): boolean {
  return start - announcedAt >= PATCH_NOTICE;
}

// S14.39, S14.41: a fix re-scores a gameweek under way, never a final one, nor one that was final and
// reopened before the fix was made.
export function fixReaches(state: GameweekState, hasEverBeenFinal: boolean): boolean {
  return state !== "final" && !hasEverBeenFinal;
}

// ---------------------------------------------------------------------------------------------
// When a match's points lock, and when a gameweek is final

// S07.2 and its table, S07.16, S24.22. null: it hasn't finished.
export function matchLocksAt(m: Match, correction = CORRECTION_WINDOW, dubiousLock = DUBIOUS_LOCK): number | null {
  const fullTime = m.fullTime ?? null;
  if (fullTime === null) return null;
  const record = m.lastRecordAt ?? null;
  const inTime = record !== null && record <= fullTime + correction;

  // S07.2: an hour after full time, or an hour after the last record when it comes later than that.
  // S07.16: a man still missing is worked out, and the match locks 3 hours after full time.
  let byRecords: number;
  if (inTime) byRecords = fullTime + correction;
  else if (record !== null && record < fullTime + dubiousLock) byRecords = record + correction;
  else byRecords = fullTime + dubiousLock;
  if (!m.dubiousGoal) return byRecords;

  // S24.22: when the admin settles the last dubious goal, or 3 hours after full time, whichever first.
  const settled = m.dubiousSettledAt ?? null;
  const byDubious = settled === null ? fullTime + dubiousLock : Math.min(settled, fullTime + dubiousLock);
  if (byDubious < fullTime + correction)
    silent("a match whose last dubious goal is settled before the one-hour window is up");
  if (!inTime && byRecords !== byDubious)
    silent("a match with both a dubious goal and a man's figures arriving late or never, when the two locks differ");
  return byDubious;
}

export type GameweekState = "not begun" | "under way" | "final";

// "Under way" is past the deadline (glossary); "final" once every match that counts in it has locked.
// S05.54: a postponed match with no date doesn't hold it, and one rearranged into it reopens it, which
// follows from passing in the matches that count in it now. Pass only those (gameweekOfMatch).
// With every match called off after the deadline nothing holds it open (S05.54; SPEC.md row 9, #3570).
export function gameweekState(a: {
  now: number; deadline: number | null; matchesInIt: Match[]; correction?: number; dubiousLock?: number;
}): GameweekState {
  if (!hasBegun(a.now, a.deadline)) return "not begun";
  const open = a.matchesInIt.filter((m) => !countsAsNeverPlayed(m)).some((m) => {
    const locks = matchLocksAt(m, a.correction, a.dubiousLock);
    return locks === null || locks > a.now;
  });
  return open ? "under way" : "final";
}

// When the gameweek went, or will go, final on the locks known now. null: a match is still to finish.
export function gameweekFinalAt(matchesInIt: Match[], correction?: number, dubiousLock?: number): number | null {
  const played = matchesInIt.filter((m) => !countsAsNeverPlayed(m));
  if (played.length === 0) return silent("the moment a gameweek with every match called off becomes final");
  let last = -Infinity;
  for (const m of played) {
    const locks = matchLocksAt(m, correction, dubiousLock);
    if (locks === null) return null;
    last = Math.max(last, locks);
  }
  return last;
}

// S10.10, S10.25, glossary "not final": the tag stays until the gameweek's points are final, then none.
export function showsNotFinal(state: GameweekState): boolean {
  return state === "under way";
}

// S20.20: a match is on from its kickoff to its full time.
export function matchIsOn(now: number, m: Match): boolean {
  if (countsAsNeverPlayed(m) || now < (m.kickoff as number)) return false;
  return (m.fullTime ?? null) === null || now < (m.fullTime as number);
}

// S18.4: while a gameweek is live, each club shows how many places it has moved since it began.
export function footballTableShowsMoves(state: GameweekState, aMatchIsOn: boolean): boolean {
  if (state !== "under way") return false;
  if (aMatchIsOn) return true;
  return silent("whether a gameweek under way with no match on counts as live, for the places a club has moved");
}

// spec/08: "until the gameweek's last match is over". null: one is still to finish.
// Called-off matches are left out, so a last match postponed ends the lock at the one before it.
export function lastMatchOverAt(matchesInIt: Match[]): number | null {
  const played = matchesInIt.filter((m) => !countsAsNeverPlayed(m));
  if (played.length === 0) return silent("when the market reopens after a gameweek with every match called off");
  if (played.some((m) => (m.fullTime ?? null) === null)) return null;
  return Math.max(...played.map((m) => m.fullTime as number));
}

// spec/08: the reverse table order is worked out again "when a gameweek ends".
export function reverseOrderResets(lastMatchOver: number | null, now: number, state: GameweekState): boolean {
  if (state === "final") return true;
  if (lastMatchOver === null || now < lastMatchOver) return false;
  return silent("whether a gameweek has ended, for the waiver order, between its last full time and its points going final");
}

// ---------------------------------------------------------------------------------------------
// Ticks, fixture edits and the scoring start

// spec/13: only a gameweek that hasn't begun can be ticked or unticked. S13.12: never untick the last
// one still to come.
export function mayChangeTick(a: {
  now: number; gameweek: Gameweek; ticked: Gameweek[]; to: "ticked" | "unticked";
}): boolean {
  if (hasBegun(a.now, a.gameweek.deadline)) return false;
  if (a.to === "ticked") return true;
  return a.ticked.some((g) => g.n !== a.gameweek.n && !hasBegun(a.now, g.deadline));
}

// S09.1, spec/13: head-to-heads are edited only until the deadline.
export function mayEditFixtures(now: number, deadline: number | null): boolean {
  return !hasBegun(now, deadline);
}

// spec/13: a league made mid-season has no head-to-heads in gameweeks begun before it existed, nor in
// unticked ones (S13.16), nor before its scoring start (S04.12).
export function hasHeadToHeads(a: {
  n: number; deadline: number | null; ticked: boolean; leagueMadeAt: number; scoringStart: number | null;
}): boolean {
  if (!a.ticked || hasBegun(a.leagueMadeAt, a.deadline)) return false;
  return a.scoringStart === null || a.n >= a.scoringStart;
}

// spec/04, After the draft, and S04.12: the start defaults to the next gameweek after the draft ends,
// ticked ones only. A draft still running at the set start's deadline moves it the same way.
export function scoringStart(a: { setTo: number | null; draftEndedAt: number; ticked: Gameweek[] }): number {
  const left = byNumber(a.ticked).filter((g) => !hasBegun(a.draftEndedAt, g.deadline));
  if (left.length === 0) return silent("the scoring start when the draft ends after the last ticked deadline");
  // An unticked start moves to the next ticked one.
  const wanted = left.find((g) => a.setTo === null || g.n >= a.setTo);
  if (!wanted) return silent("the scoring start when the set one is unticked and no later gameweek is ticked");
  return wanted.n;
}

// S04.12: any time until the current start's deadline, to any ticked gameweek not begun; never by a
// league with no start set that has already scored a gameweek.
export function maySetScoringStart(a: {
  now: number; current: Gameweek | null; to: Gameweek; toIsTicked: boolean; hasScoredAGameweek: boolean;
}): boolean {
  if (a.current === null ? a.hasScoredAGameweek : hasBegun(a.now, a.current.deadline)) return false;
  return a.toIsTicked && !hasBegun(a.now, a.to.deadline);
}

// S03.1: the format locks once the league's first gameweek, its first scored one, has begun.
export function formatIsLocked(now: number, firstScoredDeadline: number | null): boolean {
  return hasBegun(now, firstScoredDeadline);
}

// S09.15 and spec/09: at each deadline the auto team sets a lineup while it is on; named to end after a
// gameweek, it does so for that one and none later. With the draft still running it sets none, and the
// switch still ends.
export function autoTeamSetsLineup(a: {
  n: number; switchedOn: boolean; endsAfter: number | null; draftRunningAtDeadline: boolean;
}): boolean {
  if (!a.switchedOn || a.draftRunningAtDeadline) return false;
  return a.endsAfter === null || a.n <= a.endsAfter;
}

// ---------------------------------------------------------------------------------------------
// Waiver runs

export type RunTime = { weekday: number; hour: number; minute: number }; // London time

export const DEFAULT_RUNS: RunTime[] = [ // S08.22, S03.5
  { weekday: WED, hour: 18, minute: 0 },
  { weekday: THU, hour: 18, minute: 0 },
];

// The run times on the London calendar from `from` (included) for `days` days. 18:00 stays 18:00 UK
// across a clock change (S08.22).
export function scheduledRuns(runs: RunTime[], from: number, days = 28): number[] {
  const p = londonParts(from);
  const out: number[] = [];
  for (let i = 0; i <= days; i++) {
    const weekday = (p.weekday + i) % 7;
    for (const r of runs) {
      if (r.weekday !== weekday) continue;
      const at = londonInstant(p.year, p.month, p.day + i, r.hour, r.minute);
      if (at >= from) out.push(at);
    }
  }
  return out.sort((a, b) => a - b);
}

export type Lock = {
  n: number;
  deadline: number;
  lastMatchOver: number | null; // null while a match is still to finish
  reopenedAt?: number | null; // when a rearranged match reopened it (S05.54)
};

// spec/08: from the deadline until the gameweek's last match is over.
export function lockHolding(at: number, locks: Lock[]): Lock | null {
  return locks.find((l) => at >= l.deadline && (l.lastMatchOver === null || at < l.lastMatchOver)) ?? null;
}

function refuseUnsettledLock(l: Lock, scoringStartsAt: number | null): void {
  if ((l.reopenedAt ?? null) !== null)
    silent("whether the market shuts again when a gameweek reopens for a rearranged match");
  if (scoringStartsAt !== null && l.n < scoringStartsAt)
    silent("whether the market shuts during the matches of a gameweek before the league's scoring start");
}

// spec/08, S08.11, S08.1: a run is skipped if its time fell in the lock, or if it is in the lock now
// that it is being made, or if the draft isn't over.
export function runIsSkipped(a: {
  scheduledFor: number; madeAt: number; locks: Lock[]; draftOverAt: number | null; scoringStart?: number | null;
}): boolean {
  if (a.draftOverAt === null || a.scheduledFor < a.draftOverAt) return true;
  const hit = lockHolding(a.scheduledFor, a.locks) ?? lockHolding(a.madeAt, a.locks);
  if (!hit) return false;
  refuseUnsettledLock(hit, a.scoringStart ?? null);
  return true;
}

// S08.31: Run waivers now runs the claims at once; its button has a locked state (SPEC.md row 8), as a
// run in the lock is skipped and nothing opens before the draft is over (S08.1).
export function mayRunWaiversNow(now: number, locks: Lock[], draftOverAt: number | null, start: number | null = null): boolean {
  return !runIsSkipped({ scheduledFor: now, madeAt: now, locks, draftOverAt, scoringStart: start });
}

// How a player came to be on waivers: dropped or released (24 hours: spec/08, S15.21), put back at a
// deadline as an unsigned free agent (S08.13), new to the Premier League (S08.8), or undrafted (spec/04).
export type WaiverOrigin = "dropped" | "put back at the deadline" | "new" | "undrafted";

// spec/08: at least 24 hours before a run can take him. Tuesday 10:00 makes Wednesday's 18:00 run, and
// after 18:00 on Tuesday makes Thursday's. The other three go "on waivers for the next run".
export function runCanTakeHim(origin: WaiverOrigin, onWaiversFrom: number, runAt: number): boolean {
  if (runAt < onWaiversFrom) return false;
  if (runAt - onWaiversFrom >= WAIVER_WAIT) return true;
  if (origin === "dropped") return false;
  return silent("whether a player who wasn't dropped, but went on waivers less than 24 hours before the next run, is in it");
}

// S08.32, S12.10: when bids on him settle: the first run that isn't skipped and can take him. `locks`
// carries a lastMatchOver, expected if need be, for any gameweek the search reaches; `deadlines` and
// `changes` hold the run times back to the next deadline (S08.34).
export function bidsSettleAt(a: {
  now: number; origin: WaiverOrigin; onWaiversFrom: number;
  runs: RunTime[]; changes?: Change<RunTime[]>[]; deadlines?: number[];
  locks: Lock[]; draftOverAt: number | null; scoringStart?: number | null;
}): number | null {
  const every = [a.runs, ...(a.changes ?? []).map((c) => c.value)];
  const times = [...new Set(every.flatMap((r) => scheduledRuns(r, Math.max(a.now, a.onWaiversFrom))))].sort((x, y) => x - y);
  for (const at of times) {
    const inForce = ruleInForce(at, a.runs, a.changes ?? [], a.deadlines ?? []);
    if (!scheduledRuns(inForce, at, 0).includes(at)) continue;
    if (runIsSkipped({ scheduledFor: at, madeAt: at, locks: a.locks, draftOverAt: a.draftOverAt, scoringStart: a.scoringStart })) continue;
    if (runCanTakeHim(a.origin, a.onWaiversFrom, at)) return at;
  }
  return null;
}

// S08.39: new bids on a run's players close once its minute has passed, until the run is made. A bid
// already in can still be changed or withdrawn, and a man not in that run still takes bids.
export function bidIsOpen(a: { at: number; runAt: number; runMade: boolean; runTakesHim: boolean; bid: "new" | "already in" }): boolean {
  if (a.bid === "already in" || !a.runTakesHim || a.runMade) return true;
  const minuteOver = Math.floor(a.runAt / MINUTE) * MINUTE + MINUTE;
  return a.at < minuteOver;
}

// ---------------------------------------------------------------------------------------------
// The market between gameweeks

export type MarketPhase =
  | "shut until the draft is over"
  | "locked" // deadline to the last full time: no claims, drops or pickups
  | "claims only" // last full time to the first run: claims and drops, no free agents
  | "the window"; // first run to the next deadline: free agents too

// spec/08, The window, S08.1, S08.40 (Run waivers now opens it early), S08.23 (a run not made yet
// hasn't opened it), S13.16 (an unticked gameweek is on the normal schedule: pass its lock too).
export function marketPhase(a: {
  now: number; draftOverAt: number | null; undraftedGoTo: "waivers" | "free agents";
  locks: Lock[]; runsMadeAt: number[]; scoringStart?: number | null;
}): MarketPhase {
  if (a.draftOverAt === null || a.now < a.draftOverAt) return "shut until the draft is over";
  const held = lockHolding(a.now, a.locks);
  if (held) {
    refuseUnsettledLock(held, a.scoringStart ?? null);
    return "locked";
  }
  const ended = a.locks.filter((l) => l.lastMatchOver !== null && l.lastMatchOver <= a.now).map((l) => l.lastMatchOver as number);
  const lastOver = ended.length ? Math.max(...ended) : -Infinity;
  const since = Math.max(lastOver, a.draftOverAt);
  if (a.runsMadeAt.some((r) => r >= since && r <= a.now)) return "the window";
  // Straight out of the draft, before any gameweek has come between: spec/04, a league setting.
  if (a.draftOverAt >= lastOver && a.undraftedGoTo === "free agents") return "the window";
  return "claims only";
}

export type MarketAction = "new claim" | "withdraw or re-rank a claim" | "drop" | "sign a free agent";

// spec/08; S08.14: only new claims are shut in the lock. (Withdrawing before a draft is over can't come
// up: there are no claims, S08.1.)
export function marketAllows(phase: MarketPhase, action: MarketAction): boolean {
  if (phase === "shut until the draft is over") return false;
  if (phase === "locked") return action === "withdraw or re-rank a claim";
  if (phase === "claims only") return action !== "sign a free agent";
  return true;
}

// spec/08 (churning) and S08.6: picked up as a free agent and dropped by the same manager before the
// next deadline, he is a free agent again at once. Anyone else goes on waivers.
export function afterADrop(a: {
  droppedAt: number;
  signedAsFreeAgentAt: number | null; // by the team dropping him; null if he came any other way
  deadlines: number[];
}): "free agent" | "waivers" {
  if (a.signedAsFreeAgentAt === null) return "waivers";
  const signed = a.signedAsFreeAgentAt;
  return a.deadlines.some((d) => d > signed && d <= a.droppedAt) ? "waivers" : "free agent";
}

// spec/08, S08.39, S08.13: unclaimed at a run he was in, he is a free agent straight after it, until the
// next deadline puts him back on waivers.
export function unclaimedPlayerIs(now: number, runHeWasIn: number, deadlines: number[]): "released" | "free agent" {
  if (now < runHeWasIn) return "released";
  return deadlines.some((d) => d > runHeWasIn && d <= now) ? "released" : "free agent";
}

// ---------------------------------------------------------------------------------------------
// Trades

export type TradeStop = { n: number; deadline: number | null; lastMatchOver: number | null }; // the trade deadline's gameweek

// spec/08: off by default; no trades after the gameweek the commissioner picks, which is once its last
// match is over (S08.9).
export function tradesHaveStopped(now: number, stop: TradeStop | null): boolean {
  return stop !== null && stop.lastMatchOver !== null && now >= stop.lastMatchOver;
}

// S08.7: no offer with a player in it until the draft is over; picks only, before it starts.
export function mayOffer(a: {
  now: number; holds: "players" | "picks"; draftStartedAt: number | null; draftOverAt: number | null; stop: TradeStop | null;
}): boolean {
  if (a.holds === "picks") return a.draftStartedAt === null || a.now < a.draftStartedAt;
  return a.draftOverAt !== null && a.now >= a.draftOverAt && !tradesHaveStopped(a.now, a.stop);
}

export type OfferCloses =
  | { at: number }
  | { afterLastMatchOf: number } // S08.9: "After GW20's last match", said in words as it isn't known
  | { atDeadlineOf: number }; // the next gameweek has no kickoff time yet

// spec/08: an offer nobody answers closes at the next deadline. S08.9: one made during the trade
// deadline's gameweek closes when that gameweek's last match is over.
export function offerCloses(madeAt: number, gameweeks: Gameweek[], stop: TradeStop | null): OfferCloses {
  if (tradesHaveStopped(madeAt, stop)) throw new Error("no offer can be made: trades have stopped");
  if (stop && hasBegun(madeAt, stop.deadline))
    return stop.lastMatchOver === null ? { afterLastMatchOf: stop.n } : { at: stop.lastMatchOver };
  const next = nextToLock(madeAt, gameweeks);
  if (next === null) return silent("when an offer closes if it is made after the season's last deadline with no trade deadline set");
  return next.deadline === null ? { atDeadlineOf: next.n } : { at: next.deadline };
}

// S08.44: an offer whose closing time has passed isn't open, whether or not the timed job has run.
export function offerIsOpen(now: number, closes: OfferCloses): boolean {
  return !("at" in closes) || now < closes.at;
}

// spec/08: 24 hours to block it. S08.27: the clock stops while the league is frozen for deletion.
// null: frozen now, so its end isn't known.
export function reviewEndsAt(acceptedAt: number, frozen: { from: number; to: number | null }[]): number | null {
  let left = TRADE_REVIEW;
  let at = acceptedAt;
  for (const f of [...frozen].sort((x, y) => x.from - y.from)) {
    if (f.to !== null && f.to <= at) continue;
    const running = Math.max(0, f.from - at);
    if (running >= left) break;
    left -= running;
    if (f.to === null) return null;
    at = f.to;
  }
  return at + left;
}

export function tradeGoesThroughAt(a: {
  acceptedAt: number; review: "none" | "commissioner veto" | "league vote"; votersAble: number;
  frozen?: { from: number; to: number | null }[]; stop: TradeStop | null;
}): number | null {
  // S08.15: a league vote nobody else can vote in goes through at once, as does no review at all.
  if (a.review === "none" || (a.review === "league vote" && a.votersAble === 0)) return a.acceptedAt;
  const ends = reviewEndsAt(a.acceptedAt, a.frozen ?? []);
  if (ends !== null && tradesHaveStopped(ends, a.stop))
    silent("a trade accepted in time whose 24-hour review ends after the trade deadline");
  return ends;
}

// ---------------------------------------------------------------------------------------------
// Which gameweek a page means

export type DraftState =
  | { is: "to come"; startsAt: number | null }
  | { is: "live" }
  | { is: "over" }
  | { is: "no draft row"; teamsHoldPlayers: boolean };

export type FirstBox =
  | { says: "draft"; at: number | null }
  | { says: "locks"; n: number; at: number | null; left: number | null }
  | { says: "season over" };

// S12.22, S12.38, S12.39, S12.43: the deadline strip's first box; My team's header counts down to the
// same deadline. `now` is the server's (S05.50).
export function firstBox(a: {
  now: number; draft: DraftState; gameweeks: Gameweek[]; seasonIsFinal: boolean; scoringStart?: number | null;
}): FirstBox {
  if (a.draft.is === "to come") return { says: "draft", at: a.draft.startsAt };
  if (a.draft.is === "no draft row" && !a.draft.teamsHoldPlayers) return { says: "draft", at: null };
  if (a.draft.is === "live") return silent("what the strip's first box says while the draft is running");
  const next = nextToLock(a.now, a.gameweeks);
  if (next === null) {
    if (a.seasonIsFinal) return { says: "season over" };
    return silent("what the strip's first box says between the season's last deadline and its last points going final");
  }
  if ((a.scoringStart ?? null) !== null && next.n < (a.scoringStart as number))
    silent("whether the strip counts down to a deadline before the league's scoring start");
  return { says: "locks", n: next.n, at: next.deadline, left: next.deadline === null ? null : next.deadline - a.now };
}

// S05.25, spec/05 (a lineup rolls over): after a deadline a change can only be to the next line-up.
export function lineupBeingEdited(now: number, gameweeks: Gameweek[]): number | null {
  return nextToLock(now, gameweeks)?.n ?? null;
}

// S12.51: Home's News lists a move under the gameweek whose deadline comes next.
export function newsGameweek(movedAt: number, gameweeks: Gameweek[]): number {
  const next = nextToLock(movedAt, gameweeks);
  if (next === null) return silent("the gameweek Home's News puts a move under after the season's last deadline");
  return next.n;
}

// spec/18: Football opens on the current gameweek, the one whose dates now falls in. The spec dates a
// gameweek both from its Friday or Tuesday (S07.15, glossary) and from its deadline (S07.9, S05.22).
export function footballOpensOn(now: number, all: Window[], gameweeks: Gameweek[]): number {
  const byDates = windowHolding(now, all);
  const begun = byNumber(gameweeks).filter((g) => hasBegun(now, g.deadline));
  if (begun.length === 0) return silent("the current gameweek before the season's first deadline");
  const byDeadline = begun[begun.length - 1].n;
  if (byDates !== byDeadline)
    silent("the current gameweek between a gameweek's Friday or Tuesday and its deadline");
  return byDates;
}

// spec/12: Home's glance (this gameweek's head-to-heads) and its Premier League panel (S12.12, S12.23,
// S12.50, "the strip's gameweek"). While one is under way it is that one, as its scores are live there.
export function homeGameweek(now: number, gameweeks: (Gameweek & { state: GameweekState })[]): number {
  const all = byNumber(gameweeks);
  const underWay = all.filter((g) => g.state === "under way");
  if (underWay.length > 1) return silent("which gameweek Home shows when two are under way at once");
  if (underWay.length === 1) return underWay[0].n;
  if (all.every((g) => g.state === "not begun")) {
    const next = nextToLock(now, all);
    if (next) return next.n;
  }
  return silent("which gameweek Home shows from one going final until the next deadline, or once the season is over");
}

// Pages that show one gameweek, whose opening one the spec leaves out: spec/10's matchup has arrows but
// no starting gameweek, spec/12's Table fixtures the same, and "his last gameweek" (S12.34, S12.44)
// doesn't say whether that is the one under way or the last finished.
export function pageOpensOn(page: "matchup" | "table's fixtures" | "a player's last gameweek"): never {
  return silent("which gameweek is meant by " + page);
}

// S08.41 (last five), S12.48 (last six), S18.8 (last five): finished gameweeks, newest last.
export function lastFinished(gameweeks: { n: number; state: GameweekState; allMatchesOver: boolean }[], count: number): number[] {
  if (gameweeks.some((g) => g.state === "under way" && g.allMatchesOver))
    silent("whether a gameweek whose matches are all over but not yet final counts as finished");
  return byNumber(gameweeks).filter((g) => g.state === "final").map((g) => g.n).slice(-count);
}

// S05.83, S05.82: no minutes in his club's last three finished gameweeks. One the club didn't play in
// doesn't count, and nobody is tagged before the club has played three.
export function noMinutesInThree(finished: { n: number; clubPlayed: boolean; minutes: number }[]): boolean {
  const played = byNumber(finished).filter((g) => g.clubPlayed).slice(-3);
  return played.length === 3 && played.every((g) => g.minutes === 0);
}

// S12.34: his club's next match not yet kicked off, so a match leaves it at its kickoff.
export function nextFixture(now: number, clubMatches: Match[]): Match | null {
  const toCome = clubMatches.filter((m) => !countsAsNeverPlayed(m) && (m.kickoff as number) > now);
  toCome.sort((a, b) => (a.kickoff as number) - (b.kickoff as number));
  return toCome[0] ?? null;
}

// S12.16: Your lineup drops a flagged starter from his match's kickoff; one with no dated match stays.
export function flaggedStarterStillNamed(now: number, hisKickoffsThisGameweek: number[]): boolean {
  const gone = hisKickoffsThisGameweek.filter((k) => now >= k).length;
  if (gone === 0) return true;
  if (gone < hisKickoffsThisGameweek.length)
    silent("a flagged starter between the kickoffs of his two matches in a double gameweek");
  return false;
}

// spec/12, matchday mode: 3 hours before a matchday's first kickoff to 2 hours after its last whistle.
export function matchdayMode(now: number, matchday: Match[], hoursBefore = 3, hoursAfter = 2): boolean {
  const played = matchday.filter((m) => !countsAsNeverPlayed(m));
  if (played.length === 0) return false;
  if (now < Math.min(...played.map((m) => m.kickoff as number)) - hoursBefore * HOUR) return false;
  if (played.some((m) => (m.fullTime ?? null) === null)) return true;
  return now <= Math.max(...played.map((m) => m.fullTime as number)) + hoursAfter * HOUR;
}

// ---------------------------------------------------------------------------------------------
// Letters and Continue

// S16.14: filed 24 hours before each deadline, to every manager with a team. S16.16, S09.15: none when
// the deadline passes with the draft still running. null: none goes out.
export function deadlineLetterAt(deadline: number, draftOverAt: number | "no draft" | null): number | null {
  const at = deadline - LETTER_LEAD;
  if (draftOverAt === "no draft" || (draftOverAt !== null && draftOverAt <= at)) return at;
  if (draftOverAt === null || draftOverAt > deadline) return null;
  return silent("the deadline letter when the draft finishes in the last 24 hours before the deadline");
}

// S16.8, S16.9: in Needs you only while the lineup needs something, and only until the deadline.
export function deadlineLetterNeedsYou(now: number, deadline: number, emptySlots: number, startersOutOrDoubtful: number): boolean {
  return now >= deadline - LETTER_LEAD && !hasBegun(now, deadline) && emptySlots + startersOutOrDoubtful > 0;
}

// S12.21 (18 Nov 2026) has Continue walk Needs you, over the 1 Nov answer that sent him to Tactics even
// with nothing wrong. The 1 Nov limits it doesn't touch: the last 24 hours, and only with a team.
export function continueGoesToTactics(a: {
  now: number; deadline: number; hasTeam: boolean; emptySlots: number; startersOutOrDoubtful: number; openedTacticsThisGameweek: boolean;
  onTheClock?: boolean; // S12.67 (29 Dec 2026): his draft pick goes ahead of all of it
}): boolean {
  if (!a.hasTeam || a.onTheClock) return false;
  if (!deadlineLetterNeedsYou(a.now, a.deadline, a.emptySlots, a.startersOutOrDoubtful)) return false;
  if (a.openedTacticsThisGameweek)
    silent("Continue once he has opened Tactics but left the lineup still needing something");
  return true;
}

// ---------------------------------------------------------------------------------------------
// Awards

export type Month = { year: number; month: number };

// S09.5, S09.10: the month its start falls in, UK time.
export function awardMonth(windowStartAt: number, deadline: number): Month {
  const a = londonParts(windowStartAt);
  const b = londonParts(deadline);
  if (a.month !== b.month || a.year !== b.year)
    silent("the award month of a gameweek whose Friday or Tuesday and deadline fall in different months");
  return { year: a.year, month: a.month };
}

// S09.7: no gameweek starting in the month, no award. SPEC.md row 9: given once the month's gameweeks
// are final, a wholly postponed one not holding it up.
export function monthsAwardIsDue(gameweeksOfMonth: { state: GameweekState; whollyPostponed: boolean }[]): boolean {
  const played = gameweeksOfMonth.filter((g) => !g.whollyPostponed);
  if (gameweeksOfMonth.length > 0 && played.length === 0)
    silent("the month's award when its only gameweeks were wholly postponed");
  return played.length > 0 && played.every((g) => g.state === "final");
}

// ---------------------------------------------------------------------------------------------
// The daily move up to live

// S20.20: 07:00 UK time, or later that day when blocked, never with a Premier League match on.
// S20.33: nor on a day a draft is scheduled or running, nor on the day of any league's first deadline.
export function liveMayMoveUp(a: {
  now: number; stagingChecksPass: boolean; premierLeagueMatches: Match[];
  draftsScheduledFor: number[]; aDraftIsRunning: boolean; firstDeadlines: number[];
}): boolean {
  if (!a.stagingChecksPass || londonParts(a.now).hour < 7) return false;
  if (a.premierLeagueMatches.some((m) => matchIsOn(a.now, m))) return false;
  if (a.aDraftIsRunning) return false;
  return ![...a.draftsScheduledFor, ...a.firstDeadlines].some((t) => sameLondonDay(t, a.now));
}
