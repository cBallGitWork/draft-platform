// From a saved line-up to a team's gameweek total, written only from SPEC.md and spec/*.md.
//
// Bullets in spec/05 with no ID are quoted as "S05 Auto-subs" and so on.
// What a man EARNS in a match (categories, role, instruction, player override) is another area:
// the caller gives it as a `Price`. This file settles who counts, in which place, on which role,
// which of his matches count, and what is added up.
// A case the spec leaves open throws Error("silent: ...").

function silent(what: string): never {
  throw new Error(`silent: ${what}`);
}

// ---------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------

/** S05 The pitch: six areas, back to front. */
export type Area = "goalkeeper" | "defence" | "defensiveMidfield" | "midfield" | "attackingMidfield" | "attack";
/** S05 The pitch: five lanes across; one player per cell. */
export type Lane = "left" | "leftCentre" | "centre" | "rightCentre" | "right";
/** S06.13 */
export type Position = "GK" | "CB" | "FB" | "WB" | "DM" | "CM" | "WM" | "AM" | "W" | "SS" | "ST";
/** S22.3 */
export type Line = "GK" | "DEF" | "CM" | "AM" | "FWD";
export type Limits<K extends string> = Record<K, { min: number; max: number }>;

export const LANES: Lane[] = ["left", "leftCentre", "centre", "rightCentre", "right"];
const isWide = (lane: Lane): boolean => lane === "left" || lane === "right";

/** S22.9: classic's starting limits; a league rule, so the caller may pass others. */
export const CLASSIC_LIMITS: Limits<Line> = {
  GK: { min: 1, max: 1 },
  DEF: { min: 3, max: 5 },
  CM: { min: 1, max: 5 },
  AM: { min: 0, max: 4 },
  FWD: { min: 1, max: 3 },
};

/** S05.51 (S17.8 to S17.12 withdrawn): no captain, no vice-captain, no multiplier. */
export const HAS_CAPTAIN = false;

// ---------------------------------------------------------------------------------------------
// Which gameweek a match is in, and whether it counts at all
// ---------------------------------------------------------------------------------------------

/**
 * `postponed` = off, with no new date. A postponed match that has a new date is `toCome` again, on
 * its new kick-off. `fullTime` = over, points still open; `locked` = over, points closed.
 */
export type MatchState = "toCome" | "live" | "fullTime" | "locked" | "postponed" | "abandoned" | "awarded";

export interface Fixture {
  fixtureId: number;
  /** Real kick-off time in ms, the latest one known; null when it has none. */
  kickoff: number | null;
  state: MatchState;
  /** S07.9 "The admin can move a match": the gameweek he put it in, over the date. */
  adminGameweek?: number;
}

const DAY = 24 * 60 * 60 * 1000;

function londonParts(ms: number): { y: number; m: number; d: number; weekday: number; offset: number } {
  const p: Record<string, number> = {};
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London", hourCycle: "h23",
    year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  });
  for (const part of fmt.formatToParts(ms)) if (part.type !== "literal") p[part.type] = Number(part.value);
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return {
    y: p.year, m: p.month - 1, d: p.day,
    weekday: new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(),
    offset: wall - Math.floor(ms / 1000) * 1000,
  };
}

/** Midnight in London, `daysBack` days before the London day `ms` falls on. */
function londonMidnight(ms: number, daysBack: number): number {
  const { y, m, d } = londonParts(ms);
  const wall = Date.UTC(y, m, d) - daysBack * DAY;
  // Clocks change at 01:00 UTC, so the offset at that midnight is the one just before it.
  return wall - londonParts(wall - 60 * 60 * 1000).offset;
}

/**
 * S05.72, S07.15: a gameweek starts on its Friday, or its Tuesday for a midweek one, London time.
 * S05.73: first match on a Monday, the Friday before; on a Thursday, the Tuesday before; where that
 * would reach into the gameweek before, it starts at its own first match.
 * Both arguments go by the round AS FIRST SCHEDULED (S05.22, S07.9), so later moves don't shift it.
 */
export function gameweekStart(firstKickoff: number, lastKickoffOfGameweekBefore: number | null): number {
  const weekday = londonParts(firstKickoff).weekday; // 0 Sunday ... 6 Saturday
  const daysBack = ({ 5: 0, 6: 1, 0: 2, 1: 3, 2: 0, 3: 1, 4: 2 } as Record<number, number>)[weekday];
  const start = londonMidnight(firstKickoff, daysBack);
  if (lastKickoffOfGameweekBefore === null || start > lastKickoffOfGameweekBefore) return start;
  if (weekday === 1 || weekday === 4) return firstKickoff;
  return silent("a gameweek first kicking off on a day other than Monday or Thursday whose Friday or Tuesday reaches into the gameweek before");
}

/**
 * S05.22, S07.9, S05.72: a match counts in the gameweek whose window it KICKS OFF in, whatever round
 * it was first in. So one moved out leaves a blank behind it and one moved in makes a double.
 * `starts[n]` is when gameweek `n + 1` starts, in order. Null = in no gameweek.
 */
export function gameweekOf(fixture: Fixture, starts: number[]): number | null {
  if (fixture.adminGameweek !== undefined) return fixture.adminGameweek;
  if (fixture.kickoff === null) return null;
  let gameweek: number | null = null;
  starts.forEach((start, i) => {
    if ((fixture.kickoff as number) >= start) gameweek = i + 1;
  });
  return gameweek;
}

/**
 * Abandoned counts as never played, stats and all (S05 Auto-subs, S05.7); so does an awarded one
 * (S05.70); so does a postponed one unless it is rearranged into the same gameweek (S05.4).
 */
export function matchCounts(fixture: Fixture, gameweek: number, starts: number[]): boolean {
  if (fixture.state === "postponed" || fixture.state === "abandoned" || fixture.state === "awarded") return false;
  return gameweekOf(fixture, starts) === gameweek;
}

const isOver = (state: MatchState): boolean => state === "fullTime" || state === "locked";

/**
 * S05.54, S05.70: final once every match that counts has locked; a postponed match with no date, an
 * abandoned or an awarded one never holds it open. One rearranged into the window reopens it, which
 * here is simply false again until that match locks.
 */
export function gameweekFinal(fixtures: Fixture[], gameweek: number, starts: number[]): boolean {
  return fixtures.filter((f) => matchCounts(f, gameweek, starts)).every((f) => f.state === "locked");
}

// ---------------------------------------------------------------------------------------------
// Who played
// ---------------------------------------------------------------------------------------------

/** One man in one match that COUNTS in this gameweek (`matchCounts`). Leave out every other match. */
export interface Outing {
  fixtureId: number;
  state: MatchState;
  /**
   * Minutes on the pitch, an admin's own figure over the feed's (S07.17). 0 for an unused sub (S07.4)
   * or a man in neither team sheet. Null: the sheets say he played but his record hasn't come, so he
   * counts as playing and his points there aren't guessed (S14 How a rule scores).
   */
  // CORRECTED after comparison: null was read as still to play, which would sub off a man known to be on.
  minutes: number | null;
}

export interface Star {
  area: Area;
  role: string;
  /** Null for "?" and "—". */
  stars: number | null;
}

export interface Man {
  playerId: number;
  /**
   * The positions that counted at THIS league's deadline (S06 When positions change; S22.23).
   * SS is listed when he holds it: S06.9 gives it to an ST or AM, S06.11 lets the admin take it away.
   */
  positions: Position[];
  /** Classic: his line at the deadline (S22.4, S22.6), or null. */
  line?: Line | null;
  outings: Outing[];
  /** False: the football data no longer holds him (S05 Auto-subs, #810; S15.22). Default true. */
  inData?: boolean;
  /** True: he has left the competition, shown as "left", scoring nothing (S12.4, S15.3). */
  left?: boolean;
  /** His stars when the line-up locked (S05 Auto-subs); see `starsForSubs`. */
  stars?: Star[];
  /** The red cross (S05.59), as he stands now: only `starterLeaves` asks (S05.95). Default false. */
  injured?: boolean;
}

/** S05.66: if the deadline's stars weren't kept, the same stars worked out again; never first-role. */
export function starsForSubs(keptAtDeadline: Star[] | null, workedOutAgain: Star[]): Star[] {
  return keptAtDeadline ?? workedOutAgain;
}

/**
 * played: minutes in any match that counts, so a double needs only one (S05 Auto-subs).
 * out: every match is over with him on 0, or he has no match at all (postponed S05.4, abandoned,
 *      awarded S05.70, moved to another gameweek S07.9).
 * toCome: he could still get minutes.
 *
 * MINUTES are the only test. The spec says "ends with him on 0 minutes" with no exception, and S07.4
 * marks an unused sub as not having played, so a man booked on the bench is out. (FPL counts a card
 * as playing; no answer here takes that up.)
 */
export type Showing = "played" | "out" | "toCome";

export function showing(man: Man): Showing {
  if (man.inData === false) return "out"; // "score him like he didnt play" (#810)
  const played = man.outings.some((o) => o.minutes === null || o.minutes > 0);
  if (man.left) {
    if (played) silent("a man who played in this gameweek and then left the competition before it ended: keep the points or score nothing");
    return "out"; // S12.4, S15.3
  }
  if (played) return "played";
  return man.outings.every((o) => isOver(o.state)) ? "out" : "toCome";
}

// ---------------------------------------------------------------------------------------------
// Who can stand where
// ---------------------------------------------------------------------------------------------

/** S06.6: the areas each position plays, some in the wide lanes only. */
const PLAYS: Record<Position, { area: Area; wideOnly?: true }[]> = {
  GK: [{ area: "goalkeeper" }],
  CB: [{ area: "defence" }],
  FB: [{ area: "defence" }],
  WB: [{ area: "defence" }, { area: "defensiveMidfield", wideOnly: true }, { area: "midfield", wideOnly: true }],
  DM: [{ area: "defensiveMidfield" }, { area: "midfield" }],
  CM: [{ area: "midfield" }],
  WM: [{ area: "midfield" }, { area: "attackingMidfield", wideOnly: true }],
  AM: [{ area: "attackingMidfield" }, { area: "attack" }],
  W: [{ area: "attackingMidfield" }, { area: "midfield", wideOnly: true }],
  SS: [{ area: "attackingMidfield" }, { area: "attack" }],
  ST: [{ area: "attack" }],
};

/** "Only keeper goes keeper": a keeper plays only in goal, always (S05 The pitch). */
function outfieldOrKeeper(positions: Position[]): Position[] {
  return positions.includes("GK") ? ["GK"] : positions;
}

export function canPlaySlot(positions: Position[], area: Area, lane: Lane): boolean {
  return outfieldOrKeeper(positions).some((p) =>
    PLAYS[p].some((spot) => spot.area === area && (!spot.wideOnly || isWide(lane))));
}

/** S14 How a rule scores: a slot's position, from its area and lane. */
export function slotPosition(area: Area, lane: Lane): Position {
  const wide = isWide(lane);
  switch (area) {
    case "goalkeeper": return "GK";
    case "defence": return wide ? "FB" : "CB";
    case "defensiveMidfield": return wide ? "WB" : "DM";
    case "midfield": return wide ? "WM" : "CM";
    case "attackingMidfield": return wide ? "W" : "AM";
    case "attack": return "ST";
  }
}

/** S05.35: the default roles by slot position, in the spec's order ("the slot's first role"). */
export const ROLES: Record<Exclude<Position, "SS">, string[]> = {
  GK: ["shot-stopper", "sweeper keeper", "distributor", "commanding keeper"],
  FB: ["overlapping", "inverted", "playmaking", "defensive"],
  WB: ["attacking", "holding", "complete", "inverted", "goalscoring"],
  CB: ["stopper", "ball-playing", "no-nonsense", "attacking", "sweeper", "libero"],
  DM: ["metronome", "quarterback", "third centre-back", "engine", "tower", "destroyer"],
  CM: ["box-to-box", "ball-winner", "attacking 8", "engine"],
  WM: ["wide workhorse", "defensive winger", "wide playmaker", "crosser"],
  AM: ["number 10", "shadow striker", "carrier", "pressing 10"],
  W: ["touchline winger", "dribbler", "inside forward", "wide playmaker", "pressing winger", "tracking winger"],
  ST: ["poacher", "target man", "in-behind striker", "pressing forward", "false 9"],
};

/**
 * The slot's roles this man may take.
 * S05.29: up front, an ST or SS takes any, an AM only false 9; the pressing winger is a W's only.
 * S05 The pitch: sweeper and libero only with three or more centre-backs.
 */
export function rolesOpenTo(positions: Position[], slot: Position, centreBacks: number): string[] {
  return ROLES[slot as Exclude<Position, "SS">].filter((role) => {
    if (slot === "ST" && !positions.includes("ST") && !positions.includes("SS")) {
      return positions.includes("AM") && role === "false 9";
    }
    if (role === "pressing winger") return positions.includes("W");
    if (slot === "CB" && (role === "sweeper" || role === "libero")) return centreBacks >= 3;
    return true;
  });
}

/**
 * S05.44: the role he has most stars for among the slot positions given; with none ("?", "—"), the
 * slot's first role. Null when that needs a slot and more than one is possible.
 */
// CORRECTED after comparison: "where two roles tie for his most stars ... he starts on the slot's
// first role" was read as the slot's first of all, starting a man on a role he has fewer stars for.
// Read with "each lands on the role he has the most stars for in his new slot" (Moving players), it is
// the first of those that tie.
function bestStarRole(man: Man, area: Area, slots: Position[], centreBacks: number): { position: Position; role: string } | null {
  const open = slots.flatMap((position) =>
    rolesOpenTo(man.positions, position, centreBacks).map((role) => ({ position, role })));
  if (open.length === 0) return null;
  const rated = open
    .map((o) => ({ ...o, stars: (man.stars ?? []).find((s) => s.area === area && s.role === o.role)?.stars ?? null }))
    .filter((o): o is { position: Position; role: string; stars: number } => o.stars !== null);
  const most = Math.max(...rated.map((o) => o.stars));
  const top = rated.filter((o) => o.stars === most);
  if (top.length > 0 && top.every((o) => o.position === top[0].position)) return { position: top[0].position, role: top[0].role };
  return slots.length === 1 ? open[0] : null;
}

// ---------------------------------------------------------------------------------------------
// The line-up
// ---------------------------------------------------------------------------------------------

/** One of the eleven in a normal league. An empty slot has `playerId: null` (S05.49, S05.76, S09.2). */
export interface Slot {
  playerId: number | null;
  area: Area;
  lane: Lane;
  /** Null when no man ever gave the slot a role. */
  role: string | null;
  /**
   * With `playerId: null`: empty because nobody could fill it (the first line-up S05.49, the auto team
   * S09.2, the manager's own save S05.94), not because its man left the squad, which S05 Auto-subs says
   * the bench covers. It scores nothing until a man on the bench can play there; from then on it is any
   * other empty slot (S05.94).
   */
  neverFilled?: boolean;
}

/** As it locked at the deadline (S05.25); a later drop or trade never touches it (S05.78, S05.79, S05.92). */
export interface TacticsLineup {
  mode: "tactics";
  slots: Slot[];
  /** Every squad man not in the eleven, in the manager's order; no reserves (S05 Auto-subs). */
  bench: number[];
  /** S03.10: each area's limits, a league rule with no defaults. */
  limits: Limits<Area>;
}

/** S22.8: no formation, roles or instructions; any eleven inside the line limits stand. */
export interface ClassicLineup {
  mode: "classic";
  eleven: (number | null)[];
  bench: number[];
  limits: Limits<Line>;
}

export type Lineup = TacticsLineup | ClassicLineup;

/** Where a man stands when he is priced. */
export type Place =
  | {
      mode: "tactics";
      area: Area;
      /** S14 How a rule scores: he is scored by his slot, never his own positions. */
      position: Position;
      /** Null = the spec doesn't say which role, see `roleSilent`. */
      role: string | null;
      roleSilent?: string;
    }
  | {
      mode: "classic";
      /** S22.19: a man scores by his own line's row, whatever slot he fills. */
      line: Line;
    };

export interface Counted {
  /** The man picked for this place, or null if it was empty. */
  starter: number | null;
  /** The man whose points count, or null: the slot scores nothing. */
  counts: number | null;
  /** He came off the bench. */
  cameOn: boolean;
  place: Place | null;
}

export interface Outcome {
  /** In the line-up's own order. */
  eleven: Counted[];
  /** Bench men who didn't come on: greyed, not counted (S14.45, S10.14). */
  benchLeft: number[];
  /** Men in defence before and after the subs (normal leagues; 0 in classic). */
  defenceBefore: number;
  defenceAfter: number;
}

type Men = Map<number, Man>;

function manOf(men: Men, playerId: number): Man {
  // A man in the line-up the data has never heard of is one it no longer holds (#810).
  return men.get(playerId) ?? { playerId, positions: [], line: null, outings: [], inData: false };
}

/** S05.71, S06.15, S22.23: no position (classic: no line) at the deadline = not playing, not subbable (S05.69). */
export function hasPlace(man: Man, mode: Lineup["mode"]): boolean {
  return mode === "classic" ? (man.line ?? null) !== null : man.positions.length > 0;
}

// ---------------------------------------------------------------------------------------------
// One sub, normal league
// ---------------------------------------------------------------------------------------------

interface Cell { area: Area; lane: Lane; role: string | null }

const countIn = (cells: Cell[], area: Area): number => cells.filter((c) => c.area === area).length;
const centreBacksIn = (cells: Cell[]): number => cells.filter((c) => c.area === "defence" && !isWide(c.lane)).length;

/** The area a position belongs to. WB ("a defender", but a DM-row slot) and SS (S06.9) have two. */
const HOME: Record<Position, Area[]> = {
  GK: ["goalkeeper"], CB: ["defence"], FB: ["defence"], WB: ["defence", "defensiveMidfield"],
  DM: ["defensiveMidfield"], CM: ["midfield"], WM: ["midfield"], AM: ["attackingMidfield"], W: ["attackingMidfield"],
  SS: ["attackingMidfield", "attack"], ST: ["attack"],
};

/**
 * Would moving slot `i` into `to` keep the limits? S05 Auto-subs. SLOTS are counted, not men: an
 * empty slot "never makes the lineup illegal" (S05.49), and the formation is the slots. Only the
 * two areas that change can be broken by the sub. An area has five cells, one man each.
 */
function moveKeepsLimits(cells: Cell[], i: number, to: Area, limits: Limits<Area>): boolean {
  const from = cells[i].area;
  if (from === to) return true;
  return countIn(cells, from) - 1 >= limits[from].min
    && countIn(cells, to) + 1 <= limits[to].max
    && countIn(cells, to) + 1 <= LANES.length;
}

interface SubTactics { playerId: number; cell: Cell; place: Place }

/**
 * S05 Auto-subs: the first man in bench order who can play the empty slot takes it and its role; if
 * none can, the first who keeps the area limits legal comes on in his own area on his best-star role
 * and the formation changes; if none, nobody. S05.5: keeper for keeper only.
 * `bench` holds only the men who may come on.
 */
function subForSlot(cells: Cell[], i: number, bench: Man[], limits: Limits<Area>): SubTactics | null {
  const slot = cells[i];
  const first = bench.find((m) => canPlaySlot(m.positions, slot.area, slot.lane));
  if (first) {
    const position = slotPosition(slot.area, slot.lane);
    const open = rolesOpenTo(first.positions, position, centreBacksIn(cells));
    let role: string | null = null;
    let roleSilent: string | undefined;
    if (slot.role === null) roleSilent = "the role of an auto-sub taking a slot that never had one";
    // A slot's role that isn't in S05.35's list (the set is data) is taken as it stands.
    else if (open.includes(slot.role) || !ROLES[position as Exclude<Position, "SS">].includes(slot.role)) role = slot.role;
    // S05.29: "if you put an am at fwd, can only be a false 9".
    else if (open.length === 1) role = open[0];
    // The manager's sweeper stays a sweeper: the role locked with the line-up (S05.25).
    else if (slot.role === "sweeper" || slot.role === "libero") role = slot.role;
    else roleSilent = `the role of an auto-sub who can play the slot but may not take its role (${slot.role})`;
    return {
      playerId: first.playerId,
      cell: { ...slot, role },
      place: { mode: "tactics", area: slot.area, position, role, ...(roleSilent ? { roleSilent } : {}) },
    };
  }
  if (slot.area === "goalkeeper") return null; // S05.5
  for (const man of bench) {
    if (man.positions.includes("GK")) continue; // S05.5
    const homes = [...new Set(man.positions.flatMap((p) => HOME[p]))];
    const legal = homes.filter((a) => moveKeepsLimits(cells, i, a, limits));
    if (legal.length > 1) silent("which area an auto-sub who changes the formation comes on in, when he has more than one of his own that is legal");
    if (legal.length === 0) {
      const others = [...new Set(man.positions.flatMap((p) => PLAYS[p].map((s) => s.area)))].filter((a) => !homes.includes(a));
      if (others.some((a) => moveKeepsLimits(cells, i, a, limits))) {
        silent("an auto-sub whose own area would break the limits but another area his position plays would not");
      }
      continue;
    }
    return comeOnInOwnArea(cells, i, man, legal[0]);
  }
  return null;
}

/** On in his own area, on his best-star role as it stood at the deadline (S05 Auto-subs, S05.44). */
function comeOnInOwnArea(cells: Cell[], i: number, man: Man, area: Area): SubTactics {
  const others = cells.filter((_, j) => j !== i);
  const freeLanes = LANES.filter((lane) => !others.some((c) => c.area === area && c.lane === lane));
  const playable = [...new Set(LANES.filter((l) => canPlaySlot(man.positions, area, l)).map((l) => slotPosition(area, l)))];
  // S05.89 puts his own position before his stars "when the site picks a side", but names Best XI, a
  // draft pick and a change of formation, not auto-subs. So it is used only where both readings agree
  // or stars can't tell.
  const own = playable.filter((p) => man.positions.includes(p) || (p === "ST" && man.positions.includes("SS"))
    || (p === "AM" && man.positions.includes("SS")));
  const read = (slots: Position[]) =>
    bestStarRole(man, area, slots, centreBacksIn(others) + (slots.includes("CB") ? 1 : 0)); // S05: sweeper with three, him included
  const byStars = read(playable);
  const byOwn = own.length > 0 ? read(own) : null;
  if (byStars && byOwn && (byStars.position !== byOwn.position || byStars.role !== byOwn.role)) {
    silent("an auto-sub who changes the formation and has most stars for a role outside his own position (a centre-back's best role being a full-back's)");
  }
  const pick = byOwn ?? byStars;
  if (!pick) silent("the position of an auto-sub who changes the formation when his stars tie or he has none, and he has no one position of his own there");
  const lanes = freeLanes.filter((l) => slotPosition(area, l) === pick.position);
  if (lanes.length === 0) silent("the cell for an auto-sub who changes the formation, when the lanes of his best-star role are taken");
  return {
    playerId: man.playerId,
    cell: { area, lane: lanes[0], role: pick.role }, // left and right are priced alike (S14)
    place: { mode: "tactics", area, position: pick.position, role: pick.role },
  };
}

// ---------------------------------------------------------------------------------------------
// One sub, classic league
// ---------------------------------------------------------------------------------------------

/**
 * S22.11: the first bench man, in bench order, who keeps the line-up valid; S22.12: else empty.
 * `others` are the lines of the other ten; null for a place with no man, or a man with no line. A
 * starter who didn't play and wasn't replaced still holds his line ("like classic fpl autosub logic").
 * S05.5: whatever the limits say, one keeper, and only a keeper for a keeper.
 */
function subForClassic(starterLine: Line | null, others: (Line | null)[], bench: Man[], limits: Limits<Line>): number | null {
  const vacant = others.filter((l) => l === null).length;
  const goalEmpty = !others.includes("GK");
  for (const man of bench) {
    const line = man.line as Line;
    if (starterLine !== null && (starterLine === "GK") !== (line === "GK")) continue; // S05.5
    if (line === "GK" && !goalEmpty) continue; // S05.5: never two in goal
    if (classicStands([...others, line], vacant, limits)) return man.playerId;
  }
  return null;
}

/** S22.8, S22.9: every line inside its limits; the keeper's exactly one (S05.5). */
function classicStands(lines: (Line | null)[], vacant: number, limits: Limits<Line>): boolean {
  let short = 0;
  for (const line of Object.keys(limits) as Line[]) {
    const { min, max } = line === "GK" ? { min: 1, max: 1 } : limits[line];
    const n = lines.filter((l) => l === line).length;
    if (n > max) return false;
    short += Math.max(0, min - n);
  }
  if (short === 0) return true;
  if (short > vacant) return false;
  return silent("whether a classic side with another place still empty is valid when it is short of a line's fewest");
}

// ---------------------------------------------------------------------------------------------
// All the subs
// ---------------------------------------------------------------------------------------------

/** Two things the spec leaves open only while matches are still to be played; see `whoCounts`. */
interface LiveReading {
  /** A bench man still to play holds the slot for now, or is passed over for now. */
  benchToComeHolds: boolean;
  /** A starter on 0 in the first match of a double is covered at once, or only after the second. */
  coverAfterFirstOfDouble: boolean;
}

function settle(lineup: Lineup, men: Men, reading: LiveReading): Outcome {
  const starters = lineup.mode === "tactics" ? lineup.slots.map((s) => s.playerId) : lineup.eleven;

  /** Does this place need a sub now? */
  const needsSub = (playerId: number | null): boolean => {
    if (playerId === null) return true; // S05 Auto-subs: filled "as if he hadn't played"
    const man = manOf(men, playerId);
    if (!hasPlace(man, lineup.mode)) return true; // S05.71, S06.15
    const s = showing(man);
    if (s === "out") return true; // replaced straight away
    return s === "toCome" && reading.coverAfterFirstOfDouble
      && man.outings.some((o) => isOver(o.state) && o.minutes === 0);
  };

  /** S05.69 no position, never; and only a man who played ("as FPL does ... fpl rules", S05.52). */
  const mayComeOn = (man: Man): boolean => {
    if (!hasPlace(man, lineup.mode)) return false;
    const s = showing(man);
    return s === "played" || (s === "toCome" && reading.benchToComeHolds);
  };

  let bench = lineup.bench.map((id) => manOf(men, id));
  const waiting = () => bench.filter(mayComeOn);
  const takeOff = (id: number) => { bench = bench.filter((m) => m.playerId !== id); };
  const eleven: Counted[] = [];

  if (lineup.mode === "tactics") {
    const cells: Cell[] = lineup.slots.map(({ area, lane, role }) => ({ area, lane, role }));
    const defenceBefore = countIn(cells, "defence");
    lineup.slots.forEach((slot, i) => {
      eleven[i] = {
        starter: slot.playerId, counts: slot.playerId, cameOn: false,
        place: { mode: "tactics", area: slot.area, position: slotPosition(slot.area, slot.lane), role: slot.role,
          ...(slot.role === null ? { roleSilent: "a starter in a slot with no role" } : {}) },
      };
    });
    // S05.52: one at a time, in line-up order, goalkeeper first. No limit on how many (S05 Auto-subs).
    for (const i of keeperFirst(lineup.slots.map((s) => s.area === "goalkeeper"))) {
      if (!needsSub(starters[i])) continue;
      const sub = subForSlot(cells, i, waiting(), lineup.limits);
      const { area, lane } = lineup.slots[i];
      const nobodyFits = starters[i] === null && lineup.slots[i].neverFilled
        && !waiting().some((m) => canPlaySlot(m.positions, area, lane)); // S05.94
      if (!sub || nobodyFits) {
        eleven[i] = { starter: starters[i], counts: null, cameOn: false, place: null }; // scores nothing
        continue;
      }
      cells[i] = sub.cell;
      takeOff(sub.playerId);
      eleven[i] = { starter: starters[i], counts: sub.playerId, cameOn: true, place: sub.place };
    }
    return { eleven, benchLeft: bench.map((m) => m.playerId), defenceBefore, defenceAfter: countIn(cells, "defence") };
  }

  const lines: (Line | null)[] = starters.map((id) => (id === null ? null : manOf(men, id).line ?? null));
  starters.forEach((id, i) => {
    const line = lines[i];
    eleven[i] = { starter: id, counts: id, cameOn: false, place: line === null ? null : { mode: "classic", line } };
  });
  // S05.52's goalkeeper first: the keeper's place is his, or the one empty place in a side without one.
  const noKeeper = !lines.includes("GK") && lines.filter((l) => l === null).length === 1;
  for (const i of keeperFirst(lines.map((l) => l === "GK" || (l === null && noKeeper)))) {
    if (!needsSub(starters[i])) continue;
    const id = subForClassic(lines[i], lines.filter((_, j) => j !== i), waiting(), lineup.limits);
    if (id === null) {
      eleven[i] = { starter: starters[i], counts: null, cameOn: false, place: null }; // S22.12
      continue;
    }
    const line = manOf(men, id).line as Line;
    lines[i] = line;
    takeOff(id);
    eleven[i] = { starter: starters[i], counts: id, cameOn: true, place: { mode: "classic", line } };
  }
  return { eleven, benchLeft: bench.map((m) => m.playerId), defenceBefore: 0, defenceAfter: 0 };
}

function keeperFirst(isKeeper: boolean[]): number[] {
  const order = isKeeper.map((_, i) => i);
  return [...order.filter((i) => isKeeper[i]), ...order.filter((i) => !isKeeper[i])];
}

/**
 * Whose points count, now or at the end (S05 Auto-subs, S05.52, S22.11).
 * With every match over there is one answer. While some are to come, two things aren't settled (see
 * `LiveReading`): every reading is worked out, and if they don't agree it throws.
 */
export function whoCounts(lineup: Lineup, men: Man[]): Outcome {
  const size = lineup.mode === "tactics" ? lineup.slots.length : lineup.eleven.length;
  if (size !== 11) throw new Error(`a line-up has eleven places, not ${size}`);
  const byId: Men = new Map(men.map((m) => [m.playerId, m]));
  const run = (benchToComeHolds: boolean, coverAfterFirstOfDouble: boolean): Outcome =>
    settle(lineup, byId, { benchToComeHolds, coverAfterFirstOfDouble });
  const same = (a: Outcome, b: Outcome): boolean => JSON.stringify(a) === JSON.stringify(b);

  const base = run(true, false);
  if (!same(base, run(false, false))) {
    silent("live: whether a bench man still to play holds a missing starter's slot for now, or a later one who has played does");
  }
  if (!same(base, run(true, true)) || !same(base, run(false, true))) {
    silent("live: whether a starter on 0 minutes in the first match of a double is covered before the second");
  }
  return base;
}

// ---------------------------------------------------------------------------------------------
// The points
// ---------------------------------------------------------------------------------------------

/**
 * What this man earns in this match standing here: base, role and instructions together, any player
 * override included (S14.2). Null: his record hasn't come and nobody has overridden him, so nothing
 * is guessed (S14 How a rule scores).
 */
// CORRECTED after comparison: an override in a match whose record hasn't come was left out, though
// any match can be overridden, "open ones included" (S14.2).
export type Price = (playerId: number, fixtureId: number, how: Priced) => number | null;

export interface Priced {
  place: Place;
  /** He came off the fantasy bench; see `instructionReaches`. */
  cameOn: boolean;
  /** S05.19: clean sheet 3 and −1 a goal, for the keeper and defence slots of a side with two at the back. */
  twoAtTheBack: boolean;
}

/** S03.14: both matches of a double count (the default), or only the better one. */
export type DoubleRule = "both" | "best";

/**
 * S05 Team instructions: every starter and every bench man who comes on scores an instruction, but
 * S05.16: a bench man who comes on scores nothing from Keep it tight early.
 */
// CORRECTED after comparison: S05.16's "a bench player who comes on" is the real match's substitute
// (it answers "he comes on at 60'... anyone who started"), so his record carries it, not the fantasy
// bench. Every counted man's price takes both instructions.
export function instructionReaches(_instruction: string, _cameOn: boolean): boolean {
  return true;
}

/** One counted man's points over his matches in the gameweek (S03.14, S07). */
export function manPoints(man: Man, how: Priced, rule: DoubleRule, price: Price): number {
  if (how.place.mode === "tactics" && how.place.roleSilent) silent(how.place.roleSilent);
  const earned: number[] = [];
  let satOut = false;
  for (const o of man.outings) {
    const points = price(man.playerId, o.fixtureId, how);
    if (points === null) continue;
    if (o.minutes === null || o.minutes > 0) earned.push(points);
    else {
      // S07.12 says a man on the bench all match gets none of "every other stat of his", in an answer
      // about wins; S03.14 says both matches count. A card there is not settled.
      if (points !== 0) silent("points (a booking) from a match he had no minutes in, for a man who still counts");
      if (o.state !== "toCome") satOut = true; // Live, he is on 0 so far, which is no more settled.
    }
  }
  if (earned.length === 0) return 0;
  if (rule === "both") return tenths(earned.reduce((a, b) => a + b, 0));
  if (earned.length > 2) silent("best match with three matches in one gameweek");
  const best = Math.max(...earned);
  if (best < 0 && satOut) silent("best match when he lost points in one and never got on in the other");
  return tenths(best);
}

/** S14 How a rule scores: fractions are kept in tenths, so totals never drift. */
const tenths = (n: number): number => Math.round(n * 10) / 10 + 0;

export interface TeamScore {
  total: number;
  /** In the line-up's order; 0 for an empty slot. Null when the total was set by hand. */
  points: number[] | null;
  outcome: Outcome | null;
}

/**
 * The team's total: the eleven places that count, nothing for an empty one, nothing for the bench
 * (S05 Auto-subs, S14.45). No captain (S05.51), no floor or ceiling (SPEC.md, Out of scope).
 * S14.3, S14.4: a team override sets the total, over everything.
 */
export function teamTotal(lineup: Lineup, men: Man[], rule: DoubleRule, price: Price, teamOverride: number | null = null): TeamScore {
  if (teamOverride !== null) return { total: teamOverride, points: null, outcome: null };
  const outcome = whoCounts(lineup, men);
  const byId: Men = new Map(men.map((m) => [m.playerId, m]));
  const before = outcome.defenceBefore === 2;
  if (lineup.mode === "tactics" && before !== (outcome.defenceAfter === 2)) {
    silent("whether two at the back's prices follow when an auto-sub makes, or ends, two at the back");
  }
  const points = outcome.eleven.map((c) => {
    if (c.counts === null || c.place === null) return 0;
    const twoAtTheBack = before && c.place.mode === "tactics"
      && (c.place.area === "goalkeeper" || c.place.area === "defence");
    return manPoints(manOf(byId, c.counts), { place: c.place, cameOn: c.cameOn, twoAtTheBack }, rule, price);
  });
  return { total: tenths(points.reduce((a, b) => a + b, 0)), points, outcome };
}

/** S13.16, S04.12: an unticked gameweek, or one before the league's scoring start, scores nothing. */
export function gameweekScores(ticked: number[], scoringStart: number | null, gameweek: number): boolean {
  return ticked.includes(gameweek) && (scoringStart === null || gameweek >= scoringStart);
}

/**
 * S07: once final, every screen shows the saved total, even if a later data fix would differ.
 * S07.14: a reopened gameweek's saved total is replaced once it is final again, so pass null while open.
 * S14.3, S14.4: an override made afterwards still sets it.
 */
export function shownTotal(savedWhenFinal: number | null, workedOut: number, teamOverride: number | null): number {
  return teamOverride ?? savedWhenFinal ?? workedOut;
}

// ---------------------------------------------------------------------------------------------
// A starter who leaves BEFORE the deadline: the saved line-up is mended at once
// ---------------------------------------------------------------------------------------------

/**
 * S05.76 signed for him, S05.78 traded for him, S05.79 dropped with nobody in, S05.92 released or
 * moved by the commissioner. The man who came in takes the slot if he can play it, on his best-star
 * role there (classic: if the eleven stays valid); otherwise he goes to the end of the bench and the
 * first sub comes in, picked as auto-subs pick, whoever has played or not, but a fit man before an
 * injured one, who comes in only if no fit sub can (S05.95); else the slot stays empty.
 * `men` carry their positions, line and stars as they stand now.
 */
export function starterLeaves(lineup: Lineup, leaver: number, cameIn: number[], men: Man[]): Lineup {
  const byId: Men = new Map(men.map((m) => [m.playerId, m]));
  const joined = cameIn.map((id) => manOf(byId, id));
  const placed = (id: number | null): boolean => id !== null && !cameIn.includes(id);
  const queue = (used: number | null): number[] =>
    [...lineup.bench.filter(placed), ...cameIn].filter((id) => id !== used); // joins at the end, in order
  const placeable = queue(null).map((id) => manOf(byId, id)).filter((m) => hasPlace(m, lineup.mode)); // S05.69
  // S05.95 changes who is tried first, never the bench's own order.
  const benchMen = [...placeable.filter((m) => !m.injured), ...placeable.filter((m) => m.injured)];
  const oneOf = (fit: Man[]): Man | undefined =>
    fit.length > 1 ? silent("which of several men who came in for one starter takes his slot") : fit[0];

  if (lineup.mode === "tactics") {
    const i = lineup.slots.findIndex((s) => s.playerId === leaver);
    if (i < 0) return { ...lineup, bench: queue(leaver) }; // S05.79: a bench man leaving changes nothing in the eleven
    const slot = lineup.slots[i];
    const put = (s: Slot): Lineup => ({
      ...lineup, slots: lineup.slots.map((old, j) => (j === i ? s : old)), bench: queue(s.playerId),
    });
    const man = oneOf(joined.filter((m) => canPlaySlot(m.positions, slot.area, slot.lane)));
    if (man) {
      const role = bestStarRole(man, slot.area, [slotPosition(slot.area, slot.lane)], centreBacksIn(lineup.slots));
      return put({ ...slot, playerId: man.playerId, role: role ? role.role : slot.role });
    }
    const sub = subForSlot(lineup.slots.map(({ area, lane, role }) => ({ area, lane, role })), i, benchMen, lineup.limits);
    if (!sub) return put({ ...slot, playerId: null });
    if (sub.place.mode === "tactics" && sub.place.roleSilent) silent(sub.place.roleSilent);
    return put({ ...sub.cell, playerId: sub.playerId }); // the formation changes with him if it must
  }

  const i = lineup.eleven.indexOf(leaver);
  if (i < 0) return { ...lineup, bench: queue(leaver) };
  const others = lineup.eleven.filter((_, j) => j !== i).map((id) => (id === null ? null : manOf(byId, id).line ?? null));
  const vacant = others.filter((l) => l === null).length;
  const put = (id: number | null): Lineup => ({
    ...lineup, eleven: lineup.eleven.map((old, j) => (j === i ? id : old)), bench: queue(id),
  });
  const man = oneOf(joined.filter((m) => hasPlace(m, "classic") && classicStands([...others, m.line as Line], vacant, lineup.limits)));
  if (man) return put(man.playerId);
  return put(subForClassic(manOf(byId, leaver).line ?? null, others, benchMen, lineup.limits));
}
