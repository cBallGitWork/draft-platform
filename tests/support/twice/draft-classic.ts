// Classic mode, written from the spec alone (spec/22 with spec/03, 04, 05, 06, 07, 08, 09, 14, 20
// where it leans on them). No project code was read. Imports nothing.
// A case the spec does not settle throws Error("silent: ...").

const silent = (what: string): never => {
  throw new Error("silent: " + what);
};

// ---------------------------------------------------------------------------------------------
// The switch
// ---------------------------------------------------------------------------------------------

/** S22.2: classic or not is picked when the league is created, and never switched after. */
export function modeMayBeSet(when: "creating the league" | "after creation"): boolean {
  return when === "creating the league";
}

/** S22.8, S22.16, S05.51, S05.24, SPEC.md Out of scope: what a classic league does not have. */
export const CLASSIC_HAS_NO = [
  "formations", "presets", "roles", "team instructions", "FPL bonus", "captain", "set-piece lists",
  "squad limits by line",
] as const;

// ---------------------------------------------------------------------------------------------
// Lines
// ---------------------------------------------------------------------------------------------

export type Line = "GK" | "DEF" | "CM" | "AM" | "FWD";
export const LINES: readonly Line[] = ["GK", "DEF", "CM", "AM", "FWD"];

/** S06.13: the position labels. */
export type Position = "GK" | "CB" | "FB" | "WB" | "DM" | "CM" | "WM" | "AM" | "W" | "SS" | "ST";

/** S22.3: the line each position sits in. A second striker is FWD, a wing-back DEF, a winger AM. */
const LINE_OF: Record<Position, Line> = {
  GK: "GK",
  CB: "DEF", FB: "DEF", WB: "DEF",
  DM: "CM", CM: "CM", WM: "CM",
  AM: "AM", W: "AM",
  ST: "FWD", SS: "FWD",
};

export function lineOfPosition(position: Position): Line {
  return LINE_OF[position];
}

/** S22.22: on screen his line is his position; his real one (W, CB) is dropped. */
export function positionShown(line: Line): string {
  return line;
}

/** S22.24: a label covering several positions gives the line most of them sit in. */
export function lineOfPositions(positions: readonly Position[]): Line | null {
  if (positions.length === 0) return null;
  const count = countLines(positions.map(lineOfPosition));
  const most = Math.max(...LINES.map((l) => count[l]));
  const top = LINES.filter((l) => count[l] === most);
  if (top.length > 1) return silent("a label whose positions sit equally in two lines");
  return top[0];
}

/**
 * S22.24, S06.4: Sportmonks' label to a line. Clear labels go straight across; "Midfielder" is CM,
 * "Attacker" FWD, "Defender" (CB and FB) DEF.
 */
function lineOfLabel(label: string): Line {
  const l = label.trim().toLowerCase().replace(/[\s-]+/g, " ");
  if (/^goal ?keeper$/.test(l)) return "GK";
  if (l === "defender") return "DEF";
  if (l === "midfielder") return "CM"; // S22.24, 10 Dec 2026
  if (l === "attacker") return "FWD"; // S22.24, 10 Dec 2026
  if (/^(centre|center|central) (back|defender)$/.test(l)) return "DEF"; // CB
  if (/^((left|right|full) back|fullback)$/.test(l)) return "DEF"; // FB
  if (/^((left|right) )?(wing back|wingback)$/.test(l)) return "DEF"; // WB
  if (/^defensive midfield(er)?$/.test(l)) return "CM"; // DM
  if (/^(central|centre|center) midfield(er)?$/.test(l)) return "CM"; // CM
  if (/^(left|right|wide) midfield(er)?$/.test(l)) return "CM"; // WM
  if (/^attacking midfield(er)?$/.test(l)) return "AM"; // AM
  if (/^((left|right) wing(er)?|winger)$/.test(l)) return "AM"; // W
  if (/^(second|secondary|support) striker$/.test(l)) return "FWD"; // SS
  if (/^(striker|centre forward|center forward)$/.test(l)) return "FWD"; // ST
  return silent(`the line for Sportmonks' label "${label}"`);
}

/** S22.24: his detailed position comes first, the broad one only when there is no detailed one. */
export function lineFromLabel(detailed: string | null, broad: string | null): Line | null {
  const label = detailed ?? broad;
  return label === null ? null : lineOfLabel(label);
}

// ---------------------------------------------------------------------------------------------
// The line from his starts, and how it changes
// ---------------------------------------------------------------------------------------------

/** spec/06 From real starts, S22.5: the window is his last 38 starts, last season's and this. */
export const STARTS_WINDOW = 38;

/** S22.6: starting thresholds, admin-tunable: warned after 3 in a row, moved after 6. */
export type Thresholds = { warnAfter: number; moveAfter: number };
export const DEFAULT_THRESHOLDS: Thresholds = { warnAfter: 3, moveAfter: 6 };

export type LineChange =
  | { state: "none" }
  | { state: "warned"; to: Line }
  | { state: "moved"; to: Line };

/**
 * S22.6: from the line he holds, a run of starts in a row in another line warns his manager, then
 * moves him there. `starts` is newest first, starts only (a substitute's appearance is no start).
 */
export function lineChange(
  held: Line, starts: readonly Line[], t: Thresholds = DEFAULT_THRESHOLDS,
): LineChange {
  const recent = starts.slice(0, STARTS_WINDOW);
  const newest = recent[0];
  if (newest === undefined || newest === held) return { state: "none" };
  const inOneLine = runLength(recent, (l) => l === newest);
  const outOfHis = runLength(recent, (l) => l !== held);
  if (inOneLine >= t.moveAfter) return { state: "moved", to: newest };
  // S22.6 says "in a row in another line"; spec/06 says "in a row elsewhere".
  if (outOfHis >= t.moveAfter) {
    return silent("a run long enough to move him, out of his line but split between two others");
  }
  if (inOneLine >= t.warnAfter) return { state: "warned", to: newest };
  if (outOfHis >= t.warnAfter) {
    return silent("a run long enough to warn, out of his line but split between two others");
  }
  return { state: "none" };
}

/**
 * S22.5: the line he starts as, the one he has most starts in over the window. Level on starts,
 * the line he started in most recently, as "recent starts win" (S22.6).
 */
export function lineWithMostStarts(starts: readonly Line[]): Line | null {
  const recent = starts.slice(0, STARTS_WINDOW);
  if (recent.length === 0) return null;
  const count = countLines(recent);
  const most = Math.max(...LINES.map((l) => count[l]));
  return recent.find((l) => count[l] === most) ?? null;
}

/**
 * S22.5, S22.6: his line from his starts, newest first. A start whose place gives no line is null.
 * `held` is the line his starts already gave him, or null the first time it is worked out.
 * With a line held, only a run moves him; the balance of the window alone does not.
 * 16 CM and then the last 15 at DEF is DEF.
 */
export function lineFromStarts(
  starts: readonly (Line | null)[], held: Line | null = null, t: Thresholds = DEFAULT_THRESHOLDS,
): Line | null {
  const known = starts.filter((s): s is Line => s !== null);
  if (known.length !== starts.length) {
    // Settled only if a start with no line could not matter: every known start is one line, and one of
    // them is in the window however it is filled.
    const one = new Set(known);
    if (one.size === 0) return held;
    if (starts.slice(0, STARTS_WINDOW).every((s) => s === null)) {
      return silent("a start with a line, behind 38 newer ones that give none");
    }
    if (one.size === 1 && (held === null || one.has(held))) return known[0];
    return silent("a start that gives no line: whether it breaks a run or fills the window");
  }
  const recent = known.slice(0, STARTS_WINDOW);
  const from = held ?? lineWithMostStarts(recent);
  if (from === null) return null;
  const change = lineChange(from, recent, t);
  if (change.state === "moved") return change.to;
  if (held === null) {
    const older = latestRunOf(recent, t.moveAfter);
    if (older !== null && older !== from) {
      return silent(
        "an older run that would have moved him, since ended, against a line with more starts",
      );
    }
  }
  return from;
}

/**
 * S22.6, spec/06 (#895): a line change counts from the league's own deadline, only between
 * gameweeks: the first of the league's deadlines after the change. Null: none has come yet.
 */
export function changeCountsFrom(changedAt: number, leagueDeadlines: readonly number[]): number | null {
  const next = [...leagueDeadlines].sort((a, b) => a - b).find((d) => d >= changedAt);
  if (next === undefined) return null;
  if (next === changedAt) return silent("a line change at the very moment of a deadline");
  return next;
}

/** S22.6: the line in force at `now`, given a change by starts from `before` to `after`. */
export function lineInForce(
  before: Line | null, after: Line | null, changedAt: number,
  leagueDeadlines: readonly number[], now: number,
): Line | null {
  const from = changeCountsFrom(changedAt, leagueDeadlines);
  return from !== null && now >= from ? after : before;
}

export type LineSources = {
  /** S22.7: the admin's line for him; "none" when he has taken it away (S05.71); null for no say. */
  admin: Line | "none" | null;
  /** His starts, newest first; null for a start whose place gives no line. */
  starts: readonly (Line | null)[];
  heldFromStarts?: Line | null;
  /** True when his starts' line still waits for the admin (spec/06, The admin oversees them). */
  startsWaitForAdmin?: boolean;
  label: { detailed: string | null; broad: string | null };
  labelConfirmed?: boolean;
  /** S06.1: the area the admin set for a player no feed has placed. Never a line (S22.23). */
  adminArea?: string | null;
};

export type HeldLine = { line: Line; from: "admin" | "starts" | "label"; confirmed: boolean } | null;

/**
 * S22.4, S22.5, S22.7, S22.21, S22.23, S22.24: his one line. The admin's say stands over his
 * starts, and his starts over his label. With none of the three he has no line; the admin's area
 * for him never gives one.
 */
export function lineOfPlayer(s: LineSources, t: Thresholds = DEFAULT_THRESHOLDS): HeldLine {
  if (s.admin === "none") return null;
  if (s.admin !== null) return { line: s.admin, from: "admin", confirmed: true };
  const fromLabel = lineFromLabel(s.label.detailed, s.label.broad);
  const fromStarts = lineFromStarts(s.starts, s.heldFromStarts ?? null, t);
  if (fromStarts !== null) {
    // S22.24 "starts take over once he has them"; spec/06 needs 3 starts to give a position.
    if (s.starts.length < 3 && fromStarts !== fromLabel) {
      return silent("whether 1 or 2 starts are enough to take over from his label");
    }
    if (s.startsWaitForAdmin === true && fromStarts !== fromLabel) {
      return silent("whether a line from starts waits for the admin's approval, as a position does");
    }
    return { line: fromStarts, from: "starts", confirmed: true };
  }
  if (fromLabel === null) return null;
  return { line: fromLabel, from: "label", confirmed: s.labelConfirmed === true };
}

/** S04.34, S08.36, S08.37: with no line he can't be drafted, claimed, signed or traded. */
export function canBePicked(line: Line | null): boolean {
  return line !== null;
}

/** S08.36, S08.37: a squad that holds him keeps him and can still drop him. */
export function canBeDropped(): boolean {
  return true;
}

// ---------------------------------------------------------------------------------------------
// The squad: no limits by line
// ---------------------------------------------------------------------------------------------

/**
 * S22.10, SPEC.md Out of scope: a classic squad has no limit by line, neither most nor fewest, so
 * the 2, 4, 3 and 2 a new league starts with (S03.13) never apply to it.
 */
export function squadLimitsOf(_line: Line): { fewest: 0; most: null } {
  return { fewest: 0, most: null };
}

export type ClassicSquadRules = {
  /** The league's maximum squad size, never above 25 (spec/03); null for not set. */
  maxSquad: number | null;
  /** The most from one club; null when off, as it starts (spec/03). */
  maxPerClub: number | null;
};

/**
 * S04.18, S04.19 as classic keeps them (S22.10): a draft pick is stopped by the club limit, a full
 * squad or having no line (S04.34), never by a minimum for a line, his own team's or another's
 * (S04.19 and S04.35 rest on minimums classic does not have).
 */
export function pickRefusal(
  player: { line: Line | null; club: string }, squad: readonly { club: string }[], rules: ClassicSquadRules,
): "no line" | "squad full" | "club limit" | null {
  if (rules.maxSquad === null) return silent("a pick with no maximum squad size: the draft can't start (spec/04)");
  if (player.line === null) return "no line";
  if (squad.length >= rules.maxSquad) return "squad full";
  const sameClub = squad.filter((p) => p.club === player.club).length;
  if (rules.maxPerClub !== null && sameClub >= rules.maxPerClub) return "club limit";
  return null;
}

// ---------------------------------------------------------------------------------------------
// The lineup
// ---------------------------------------------------------------------------------------------

export type Limits = Record<Line, { min: number; max: number }>;

/** S22.9: where each line's limits on the pitch start. A league rule, so always passed in. */
export const DEFAULT_LIMITS: Limits = {
  GK: { min: 1, max: 1 },
  DEF: { min: 3, max: 5 },
  CM: { min: 1, max: 5 },
  AM: { min: 0, max: 4 },
  FWD: { min: 1, max: 3 },
};

export const ELEVEN = 11;

/** S22.9, S05.65: a most is a number from its fewest to 11. */
export function limitsMaySave(limits: Limits): boolean {
  for (const l of LINES) {
    const { min, max } = limits[l];
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0) return false;
    if (max < min || max > ELEVEN) return false;
  }
  const fewest = LINES.reduce((n, l) => n + limits[l].min, 0);
  const most = LINES.reduce((n, l) => n + limits[l].max, 0);
  if (fewest > ELEVEN || most < ELEVEN) return silent("limits that no eleven can meet");
  if (limits.GK.min !== 1 || limits.GK.max !== 1) {
    return silent("whether the keeper's limit can be anything but exactly 1");
  }
  return true;
}

/** S03.11: a change to the limits counts from the next deadline. */
export function limitsInForce(before: Limits, after: Limits, changedAt: number, nextDeadline: number, now: number): Limits {
  if (nextDeadline < changedAt) throw new Error("nextDeadline must follow changedAt");
  return now >= nextDeadline ? after : before;
}

export type LimitBroken = { line: Line; rule: "at least" | "at most"; limit: number };

/**
 * S22.8, S22.9: any eleven that keep each line inside its limits stand. `null` is an empty slot:
 * it never makes the lineup illegal (S05.49), so it may stand for any line still short.
 * Empty result: it stands.
 */
export function limitsBroken(slots: readonly (Line | null)[], limits: Limits): LimitBroken[] {
  if (slots.length !== ELEVEN) throw new Error("a lineup has 11 slots, an empty one passed as null");
  const count = countLines(slots.filter((s): s is Line => s !== null));
  if (count.GK > 1 && count.GK <= limits.GK.max) {
    // S05.5 "dont allow 2 in goal" is written of auto-subs; S22.9 lets the league change limits.
    return silent("an eleven with two keepers where the league's limits allow two");
  }
  const broken: LimitBroken[] = [];
  const empty = slots.length - LINES.reduce((n, l) => n + count[l], 0);
  const short: LimitBroken[] = [];
  let missing = 0;
  for (const line of LINES) {
    const { min, max } = limits[line];
    if (count[line] > max) broken.push({ line, rule: "at most", limit: max });
    if (count[line] < min) {
      missing += min - count[line];
      short.push({ line, rule: "at least", limit: min });
    }
  }
  if (missing > empty) broken.push(...short);
  return broken;
}

export function lineupStands(slots: readonly (Line | null)[], limits: Limits): boolean {
  return limitsBroken(slots, limits).length === 0;
}

/** The shape an eleven makes, back to front without the keeper: "3-2-4-1". Lines with nobody drop out. */
export function shapeOf(eleven: readonly Line[]): string {
  const count = countLines(eleven);
  return (["DEF", "CM", "AM", "FWD"] as const).map((l) => count[l]).filter((n) => n > 0).join("-");
}

/** Every split of eleven men that keeps the limits, for checking against. S22.8, S22.9. */
export function everyValidShape(limits: Limits): Record<Line, number>[] {
  const out: Record<Line, number>[] = [];
  const range = (l: Line) => {
    const r: number[] = [];
    for (let n = limits[l].min; n <= limits[l].max; n++) r.push(n);
    return r;
  };
  for (const GK of range("GK")) for (const DEF of range("DEF")) for (const CM of range("CM")) {
    for (const AM of range("AM")) for (const FWD of range("FWD")) {
      if (GK + DEF + CM + AM + FWD === ELEVEN) out.push({ GK, DEF, CM, AM, FWD });
    }
  }
  return out;
}

export type SwapResult = { ok: true } | { ok: false; why: "no line yet" | LimitBroken[] };

/**
 * S05.74, S22.8, S22.21: a starter leaves only by swapping with a bench player. The swap is refused
 * if the man coming on has no line, or the eleven would leave a line's limits.
 */
export function swap(
  eleven: readonly (Line | null)[], outIndex: number, benchLine: Line | null, limits: Limits,
): SwapResult {
  if (benchLine === null) return { ok: false, why: "no line yet" };
  const after = eleven.map((l, i) => (i === outIndex ? benchLine : l));
  const broken = limitsBroken(after, limits);
  if (broken.length === 0) return { ok: true };
  if (!lineupStands(eleven, limits)) {
    // S06.7 lets other changes save that gameweek, but not how a line's limits judge them.
    return silent("a swap that leaves an eleven, already outside its limits by a line change, still outside");
  }
  return { ok: false, why: broken };
}

/** S05.49 fills a 4-4-2 or a preset; a classic league has neither (S22.8). */
export function firstLineup(): never {
  return silent("how a classic team's first lineup is filled from its draft picks");
}

/** S05.75 picks by stars for roles; a classic league has no roles (S22.8). */
export function bestEleven(): never {
  return silent("what Best XI ranks by in a classic league");
}

// ---------------------------------------------------------------------------------------------
// Who played
// ---------------------------------------------------------------------------------------------

export type MatchPlayed = {
  minutes: number;
  /** Not finished, finished, or one that counts as never played. */
  state: "to come" | "under way" | "finished" | "abandoned" | "awarded" | "postponed out of the gameweek";
};

/**
 * spec/05 Auto-subs, S05.4, S05.6, S05.70: whether he played in the gameweek. Minutes in either of
 * two matches will do. An abandoned, awarded or postponed match counts as never played. No match,
 * or none the football data holds (#810), is not playing. Null: not known yet.
 */
export function playedInGameweek(matches: readonly MatchPlayed[]): boolean | null {
  const real = matches.filter((m) => m.state === "to come" || m.state === "under way" || m.state === "finished");
  if (real.some((m) => m.minutes > 0)) return true;
  if (real.some((m) => m.state !== "finished")) return null;
  return false;
}

// ---------------------------------------------------------------------------------------------
// Auto-subs
// ---------------------------------------------------------------------------------------------

/** `line` is the one his team kept for him at the deadline (S22.6, S22.23); null for none. */
export type Man = { id: string; line: Line | null; played: boolean | null };

/** A slot left by a man no longer in the squad: his line then, or null if it never held one. */
export type Slot = Man | { id: null; line: Line | null };

export type Subbed = { eleven: (string | null)[]; on: { slot: number; id: string }[] };

/**
 * Whether a man of `line` can take slot `index` and keep the lineup valid (S22.11). The other
 * slots hold their men's lines whether or not those men played, and so does a slot nobody could
 * fill, as classic FPL auto-subs work (S22.12). A keeper is replaced only by a keeper and never
 * comes on for an outfield player, whatever the limits (S05.5).
 */
export function fits(lines: readonly (Line | null)[], index: number, line: Line | null, limits: Limits): boolean {
  if (line === null) return false; // S05.69, S22.21, S22.23
  const leaving = lines[index];
  if (leaving !== null && (leaving === "GK") !== (line === "GK")) return false;
  if (line === "GK" && lines.some((l, i) => i !== index && l === "GK")) return false;
  return lineupStands(lines.map((l, i) => (i === index ? line : l)), limits);
}

/** S05.52: one at a time in lineup order, the goalkeeper's slot first. */
function slotOrder(lines: readonly (Line | null)[]): number[] {
  const all = lines.map((_, i) => i);
  return [...all.filter((i) => lines[i] === "GK"), ...all.filter((i) => lines[i] !== "GK")];
}

/**
 * S22.11, S22.12, S22.23, S05.52, S05.69, S05.71: each slot whose man didn't play is taken by the
 * first bench player, in bench order, who played, has a line and keeps the lineup valid. None, and
 * it stays empty. A starter with no line at the deadline counts as not playing, minutes or not.
 * No limit on how many come on. That the man coming on must himself have played is read from "classic
 * fpl autosub logic" (S22.12) and "fpl rules" (S05.52); no line says it outright.
 */
export function autoSubs(starters: readonly Slot[], bench: readonly Man[], limits: Limits): Subbed {
  const lines = starters.map((s) => s.line);
  if (!lineupStands(lines, limits)) {
    return silent("auto-subs on an eleven already outside a line's limits at the deadline");
  }
  const eleven: (string | null)[] = starters.map((s) => s.id);
  const on: { slot: number; id: string }[] = [];
  const used = new Set<string>();
  for (const i of slotOrder(lines)) {
    const s = starters[i];
    const missing = s.id === null || s.line === null || s.played === false;
    if (!missing) continue; // he played, or it isn't known yet
    eleven[i] = null;
    for (const b of bench) {
      if (used.has(b.id) || b.played === false || !fits(lines, i, b.line, limits)) continue;
      if (b.played === null) {
        return silent("a live auto-sub when the first bench player who fits has yet to play");
      }
      eleven[i] = b.id;
      lines[i] = b.line;
      used.add(b.id);
      on.push({ slot: i, id: b.id });
      break;
    }
  }
  return { eleven, on };
}

// ---------------------------------------------------------------------------------------------
// A starter leaving the squad, and the auto team
// ---------------------------------------------------------------------------------------------

export type AfterLeaving = {
  /** Who has the slot now; null for empty. */
  inSlot: string | null;
  bench: string[];
};

/** `injured`: out with the red cross (S05.59), not doubtful or suspended. */
type BenchMan = { id: string; line: Line | null; injured?: boolean };

/**
 * S05.76, S05.78, S05.79, S05.92 in a classic league. `lines` is the eleven before he went and
 * `index` his slot. The man signed for him goes in, whatever line he plays, if the eleven still
 * makes a valid formation; if not he joins the end of the bench and the first sub who does comes
 * in; if none, the slot stays empty. With nobody signed, the first sub comes in at once. Either way
 * an injured sub comes in only if no fit one can (S05.95, 29 Dec 2026).
 * For a gameweek not begun: one already begun keeps the eleven it locked.
 */
export function starterLeaves(
  lines: readonly (Line | null)[], index: number, bench: readonly BenchMan[],
  signed: BenchMan | null, limits: Limits,
): AfterLeaving {
  const ids = bench.map((b) => b.id);
  if (signed !== null && fits(lines, index, signed.line, limits)) return { inSlot: signed.id, bench: ids };
  const after = signed === null ? ids : [...ids, signed.id];
  const canComeIn = bench.filter((b) => fits(lines, index, b.line, limits));
  const sub = canComeIn.find((b) => b.injured !== true) ?? canComeIn[0];
  if (sub === undefined) return { inSlot: null, bench: after };
  return { inSlot: sub.id, bench: after.filter((id) => id !== sub.id) };
}

/**
 * S05.76 for several starters signed for in one waiver run. Every man won has joined by the time the
 * line-up is put right, so each is on the end of the bench, in the order won, until he goes in: one
 * won by a later bid may be the first sub for an earlier slot, rather than leave a man short. A slot
 * whose own man is already in elsewhere goes to the first sub.
 */
export function startersSignedFor(
  eleven: readonly (Line | null)[], bench: readonly BenchMan[],
  swaps: readonly { index: number; signed: BenchMan }[], limits: Limits,
): { slots: (string | null)[]; bench: string[] } {
  const lines = [...eleven];
  const slots: (string | null)[] = eleven.map((_, i) => `starter ${i}`);
  let sitting: BenchMan[] = [...bench, ...swaps.map((s) => s.signed)];
  for (const { index, signed } of swaps) {
    const waiting = sitting.some((b) => b.id === signed.id);
    const others = sitting.filter((b) => b.id !== signed.id);
    const { inSlot } = starterLeaves(lines, index, others, waiting ? signed : null, limits);
    slots[index] = inSlot;
    if (inSlot === null) continue;
    lines[index] = sitting.find((b) => b.id === inSlot)!.line;
    sitting = sitting.filter((b) => b.id !== inSlot);
  }
  return { slots, bench: sitting.map((b) => b.id) };
}

/** S05.78: a one-for-one trade is as a signing. Beyond that the spec doesn't pair men to slots. */
export function tradedStarters(
  lines: readonly (Line | null)[], outIndexes: readonly number[], bench: readonly BenchMan[],
  cameIn: readonly BenchMan[], limits: Limits,
): AfterLeaving {
  if (outIndexes.length !== 1 || cameIn.length > 1) {
    return silent("which man takes which starter's slot in a trade that isn't one for one");
  }
  return starterLeaves(lines, outIndexes[0], bench, cameIn[0] ?? null, limits);
}

/** spec/05 The deadline (28 Oct 2026), S05.79: a man on the bench going changes nothing in the
 * eleven, and a man who joins goes to the end of the bench. */
export function benchManLeaves(bench: readonly string[], gone: string, joined: string | null): string[] {
  const left = bench.filter((id) => id !== gone);
  return joined === null ? left : [...left, joined];
}

/**
 * S09.2, S09.3: at the deadline the auto team swaps each starter who is out for the first bench
 * player who fits, the way an auto-sub comes on; none, and the slot stays empty. Doubtful is not out.
 */
export function autoTeam(
  starters: readonly (BenchMan & { out: boolean })[], bench: readonly (BenchMan & { out: boolean })[], limits: Limits,
): (string | null)[] {
  const lines: (Line | null)[] = starters.map((s) => s.line);
  if (!lineupStands(lines, limits)) return silent("how the auto team mends an eleven outside a line's limits");
  const eleven: (string | null)[] = starters.map((s) => s.id);
  const used = new Set<string>();
  for (const i of slotOrder(lines)) {
    const s = starters[i];
    if (!s.out && s.line !== null) continue;
    eleven[i] = null;
    const sub = bench.find((b) => !used.has(b.id) && fits(lines, i, b.line, limits));
    if (sub === undefined) continue;
    if (sub.out) return silent("whether the auto team passes over a bench player who is out himself");
    eleven[i] = sub.id;
    lines[i] = sub.line;
    used.add(sub.id);
  }
  return eleven;
}

// ---------------------------------------------------------------------------------------------
// Scoring
// ---------------------------------------------------------------------------------------------

export type Stats = {
  minutes: number;
  /** He came on, though his minutes may read 0. */
  cameOn?: boolean;
  goals: number;
  assists: number;
  /** His club's goals let in while he was on the pitch (spec/05 Team instructions, "as in base scoring"). */
  concededWhileOn: number;
  saves: number;
  /** S22.14 says "tackles": every tackle, not only those won. */
  tackles: number;
  interceptions: number;
  blockedShots: number;
  recoveries: number;
  clearances: number;
  yellow: boolean;
  sentOff: "no" | "second yellow" | "straight red";
  ownGoals: number;
  penaltiesMissed: number;
  penaltiesSaved: number;
};

type Row = {
  goal: number;
  assist: number;
  cleanSheet: number;
  /** Goals let in for each −1; null for none. */
  concededPer: number | null;
  defcon: { stat: "midfield" | "defender"; per: number } | null;
  /** Saves for each +1; null for none. */
  savesPer: number | null;
};

/** S22.13: classic's base scoring set, by line. */
const ROWS: Record<Line, Row> = {
  FWD: { goal: 4, assist: 3, cleanSheet: 0, concededPer: null, defcon: null, savesPer: null },
  AM: { goal: 5, assist: 3, cleanSheet: 0, concededPer: null, defcon: { stat: "midfield", per: 5 }, savesPer: null },
  CM: { goal: 5, assist: 3, cleanSheet: 2, concededPer: null, defcon: { stat: "midfield", per: 4 }, savesPer: null },
  DEF: { goal: 5, assist: 3, cleanSheet: 4, concededPer: 2, defcon: { stat: "defender", per: 4 }, savesPer: null },
  GK: { goal: 5, assist: 3, cleanSheet: 4, concededPer: 2, defcon: null, savesPer: 2 },
};

/** S22.15: the same for every line. */
const EVERY_LINE = { yellow: -1, red: -3, ownGoal: -2, penaltyMissed: -2, penaltySaved: 5 } as const;

const LONG_ENOUGH = 60;

/** S22.13, S22.18: 1 for playing, 2 at 60 minutes. */
export function appearancePoints(minutes: number, cameOn?: boolean): number {
  if (minutes >= LONG_ENOUGH) return 2;
  if (minutes > 0) return 1;
  if (cameOn === true) return silent("the appearance point for a man who came on but has 0 minutes");
  return 0;
}

/** S22.14: tackles + interceptions + blocked shots + a quarter of recoveries. In quarters, so exact. */
export function midfieldStatQuarters(s: Stats): number {
  return 4 * (s.tackles + s.interceptions + s.blockedShots) + s.recoveries;
}

/** S22.14: tackles + interceptions + blocked shots + a quarter of clearances. In quarters, so exact. */
export function defenderStatQuarters(s: Stats): number {
  return 4 * (s.tackles + s.interceptions + s.blockedShots) + s.clearances;
}

/** S22.13, S22.14: +1 for every full 4 (or 5) of the line's stat, with no most. */
export function defconPoints(line: Line, s: Stats): number {
  const rule = ROWS[line].defcon;
  if (rule === null) return 0;
  const quarters = rule.stat === "midfield" ? midfieldStatQuarters(s) : defenderStatQuarters(s);
  return Math.floor(quarters / (4 * rule.per));
}

/** S22.13, S20.32: 60 minutes or more with nothing let in while he was on. */
export function keptCleanSheet(s: Stats): boolean {
  return s.minutes >= LONG_ENOUGH && s.concededWhileOn === 0;
}

/** S22.15, S14.27: a second yellow costs what a straight red does, −3 in all. */
export function cardPoints(s: Stats): number {
  if (s.sentOff === "second yellow") return EVERY_LINE.red;
  if (s.sentOff === "straight red") {
    if (s.yellow) return silent("a yellow and then a straight red: −4, or −3 in all");
    return EVERY_LINE.red;
  }
  return s.yellow ? EVERY_LINE.yellow : 0;
}

export type Breakdown = {
  appearance: number;
  goals: number;
  assists: number;
  cleanSheet: number;
  goalsConceded: number;
  defcon: number;
  saves: number;
  cards: number;
  ownGoals: number;
  penaltiesMissed: number;
  penaltiesSaved: number;
  total: number;
};

/**
 * S22.13 to S22.19: one match's points by his line's row, whatever slot he fills. No FPL bonus
 * (S22.16), no role or instruction points (S22.8), no limit on any row.
 */
export function matchPoints(line: Line, s: Stats): Breakdown {
  const row = ROWS[line];
  const b = {
    appearance: appearancePoints(s.minutes, s.cameOn),
    goals: s.goals * row.goal,
    assists: s.assists * row.assist,
    cleanSheet: keptCleanSheet(s) ? row.cleanSheet : 0,
    goalsConceded: row.concededPer === null ? 0 : 0 - Math.floor(s.concededWhileOn / row.concededPer),
    defcon: defconPoints(line, s),
    saves: row.savesPer === null ? 0 : Math.floor(s.saves / row.savesPer),
    cards: cardPoints(s),
    ownGoals: 0 + s.ownGoals * EVERY_LINE.ownGoal,
    penaltiesMissed: 0 + s.penaltiesMissed * EVERY_LINE.penaltyMissed,
    penaltiesSaved: s.penaltiesSaved * EVERY_LINE.penaltySaved,
  };
  return { ...b, total: Object.values(b).reduce((n, v) => n + v, 0) };
}

/** S03.14: a double gameweek counts both matches (the default) or only his better one. */
export type DoubleRule = "both" | "best match";

/** His gameweek: each match scored apart, by the line he held at the deadline. */
export function gameweekPoints(line: Line, matches: readonly Stats[], rule: DoubleRule = "both"): number {
  const totals = matches.map((m) => matchPoints(line, m).total);
  if (rule === "both" || totals.length < 2) return totals.reduce((n, v) => n + v, 0);
  const best = Math.max(...totals);
  const sat = matches.some((m) => m.minutes === 0);
  if (sat && matches.some((m, i) => m.minutes > 0 && totals[i] < 0)) {
    return silent("best match when he scored below 0 in one and didn't play the other");
  }
  return best;
}

/**
 * A team's gameweek: the eleven after auto-subs, an empty slot scoring nothing (S22.12), the rest
 * of the bench not counting (S14.45), nobody doubled (S05.51).
 */
export function teamPoints(eleven: readonly (string | null)[], pointsOf: (id: string) => number): number {
  return eleven.reduce<number>((n, id) => n + (id === null ? 0 : pointsOf(id)), 0);
}

/** S22.25: auto-pick's fallback, last season's matches at classic's points for his line. */
export function lastSeasonPoints(line: Line, matches: readonly Stats[]): number {
  return matches.reduce((n, m) => n + matchPoints(line, m).total, 0);
}

/**
 * S22.25, spec/04: the fallback order: most points last season first, level men A to Z by the name
 * shown, newcomers after everyone, by name.
 */
export function fallbackOrder<T extends { name: string; lastSeason: number | null }>(players: readonly T[]): T[] {
  const byName = (a: T, b: T) => a.name.localeCompare(b.name, "en-GB");
  const had = players.filter((p) => p.lastSeason !== null);
  const newcomers = players.filter((p) => p.lastSeason === null);
  had.sort((a, b) => (b.lastSeason as number) - (a.lastSeason as number) || byName(a, b));
  return [...had, ...newcomers.sort(byName)];
}

/**
 * S22.26, S09.12: Player of the Season's points: classic's, at his line, over the league's own
 * gameweeks from its first scored one.
 */
export function playerOfTheSeasonPoints(gameweeks: readonly { line: Line; matches: readonly Stats[] }[]): number {
  if (new Set(gameweeks.map((g) => g.line)).size > 1) {
    return silent("Player of the Season for a man whose line changed: each week's line, or his line now");
  }
  // Which double-gameweek rule applies is not said; both rules agree when no gameweek has two matches.
  if (gameweeks.some((g) => g.matches.length > 1)) {
    return silent("whether a league's best-match rule reaches Player of the Season");
  }
  return gameweeks.reduce((n, g) => n + gameweekPoints(g.line, g.matches), 0);
}

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------

function countLines(lines: readonly Line[]): Record<Line, number> {
  const count: Record<Line, number> = { GK: 0, DEF: 0, CM: 0, AM: 0, FWD: 0 };
  for (const l of lines) count[l] += 1;
  return count;
}

function runLength<T>(list: readonly T[], keep: (t: T) => boolean): number {
  const end = list.findIndex((t) => !keep(t));
  return end === -1 ? list.length : end;
}

/** The line of the newest run of at least `length` starts in a row, or null. */
function latestRunOf(starts: readonly Line[], length: number): Line | null {
  let i = 0;
  while (i < starts.length) {
    const n = runLength(starts.slice(i), (l) => l === starts[i]);
    if (n >= length) return starts[i];
    i += n;
  }
  return null;
}
