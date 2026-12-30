// A player's points for one match and one gameweek, written from the spec alone
// (SPEC.md, spec/03, 05, 06, 07, 10, 12, 14, 17, 20, 22, 24 and docs/roles-first-values.md, which
// spec/05 S05.3 and "Team instructions" name as the source of the first values).
// Nothing here was read from the project's code or tests.
//
// FPL's numbers: spec/14 "The first scoring set" says "FPL's own scoring without bonus points"
// and prints no table. The numbers in FPL below are FPL's own published 2026/27 values
// (bootstrap-static, game_config.scoring, read 29 Dec 2026).
//
// A case the spec doesn't settle throws Error("silent: ...").
//
// Points are held in TENTHS inside the rule engine (spec/14: "kept in tenths so totals never
// drift") and handed out as points.

export function silent(what: string): never {
  throw new Error("silent: " + what);
}

// ---------------------------------------------------------------------------------------------
// 1. Slots, positions and the first set's four price groups
// ---------------------------------------------------------------------------------------------

export type Area =
  | "goalkeeper"
  | "defence"
  | "defensiveMidfield"
  | "midfield"
  | "attackingMidfield"
  | "attack";
export type Lane = "left" | "leftCentre" | "centre" | "rightCentre" | "right";
export type Slot = { area: Area; lane: Lane };
/** The ten positions a slot can be priced as (spec/14's table). SS is not one of them yet. */
export type SlotPosition = "GK" | "FB" | "CB" | "WB" | "DM" | "WM" | "CM" | "W" | "AM" | "ST";
/** spec/06 S06.13's labels. */
export type PlayerPosition = SlotPosition | "SS";
export type FplGroup = "GK" | "DEF" | "MID" | "FWD";

/** spec/14 "How a rule scores": a slot's position comes from its area and lane, left and right alike. */
export function slotPosition(slot: Slot): SlotPosition {
  const wide = slot.lane === "left" || slot.lane === "right";
  switch (slot.area) {
    case "goalkeeper":
      if (wide) throw new Error("there is no wide goalkeeper slot");
      return "GK";
    case "defence":
      return wide ? "FB" : "CB";
    case "defensiveMidfield":
      return wide ? "WB" : "DM";
    case "midfield":
      return wide ? "WM" : "CM";
    case "attackingMidfield":
      return wide ? "W" : "AM";
    case "attack":
      return "ST"; // both the wide and the centre lanes
  }
}

/** The area each slot position sits in (the same table, read backwards). */
export function areaOfPosition(position: SlotPosition): Area {
  switch (position) {
    case "GK":
      return "goalkeeper";
    case "FB":
    case "CB":
      return "defence";
    case "WB":
    case "DM":
      return "defensiveMidfield";
    case "WM":
    case "CM":
      return "midfield";
    case "W":
    case "AM":
      return "attackingMidfield";
    case "ST":
      return "attack";
  }
}

/**
 * spec/14 "The first scoring set": FPL has only GK, DEF, MID and FWD, "so all three midfield areas
 * take MID's values, and every position takes its area's". So a wing-back slot, which is in the
 * defensive midfield or midfield row, is priced as MID in the BASE scoring (instructions differ,
 * S05.17 below).
 */
export function firstSetGroup(area: Area): FplGroup {
  if (area === "goalkeeper") return "GK";
  if (area === "defence") return "DEF";
  if (area === "attack") return "FWD";
  return "MID";
}

// ---------------------------------------------------------------------------------------------
// 2. How one rule scores (spec/14 "How a rule scores")
// ---------------------------------------------------------------------------------------------

/** One number for all, or by area, or by position. A place left out earns nothing. */
export type Price =
  | { by: "all"; value: number }
  | { by: "area"; values: Partial<Record<Area, number>> }
  | { by: "position"; values: Partial<Record<SlotPosition, number>> };

export type RuleKind =
  | { kind: "perAction"; points: Price } // +3 per assist
  | { kind: "perNumber"; every: number; points: Price } // +1 per 3 saves
  | { kind: "bands"; stacks: boolean; bands: { from: number; points: Price }[] }; // 2 for 60+

export type Rule = RuleKind & {
  /** Points limits: the most and the least one player earns from this rule in ONE match. */
  max?: Price;
  min?: Price;
  /** The minutes he must play before he earns anything from it. */
  minMinutes?: Price;
};

export function priceAt(price: Price | undefined, slot: Slot): number | undefined {
  if (price === undefined) return undefined;
  if (price.by === "all") return price.value;
  if (price.by === "area") return price.values[slot.area];
  return price.values[slotPosition(slot)];
}

/** spec/14: points can be fractions, kept in tenths. */
export function toTenths(points: number): number {
  const tenths = Math.round(points * 10);
  if (Math.abs(tenths - points * 10) > 1e-6) {
    silent("a value or product finer than a tenth of a point (" + points + "): round, cut or refuse");
  }
  return tenths;
}

/**
 * spec/14 "Own stats": catalogue stats added together, each with a weight, which can be negative.
 * With "whole points only" on, an own stat counts whole actions, rounded down
 * (tackles + 0.5 x clearances = 3.5 counts 3). Whole points only starts off.
 */
export function ownStat(parts: { count: number; weight: number }[], wholePointsOnly = false): number {
  let sum = 0;
  for (const p of parts) sum += p.count * p.weight;
  sum = Math.round(sum * 1e6) / 1e6;
  if (!wholePointsOnly || Number.isInteger(sum)) return sum;
  if (sum < 0) silent("whole points only: which way a negative fractional own stat rounds");
  return Math.floor(sum);
}

/** spec/14: whole points only refuses a fractional value (a refusal, not a silent case). */
export function checkWholePoints(value: number, wholePointsOnly: boolean): void {
  if (wholePointsOnly && !Number.isInteger(value)) throw new Error("refused: whole points only");
}

/** One rule's points for one match, its limits and minutes applied. In points. */
export function rulePoints(rule: Rule, count: number, minutes: number, slot: Slot): number {
  let tenths = 0;
  if (rule.kind === "perAction") {
    tenths = toTenths((priceAt(rule.points, slot) ?? 0) * count);
  } else if (rule.kind === "perNumber") {
    if (count < 0) silent("a per-number rule on a negative own stat");
    // "+1 per 3 saves": only a full set of three earns.
    tenths = Math.floor(count / rule.every + 1e-9) * toTenths(priceAt(rule.points, slot) ?? 0);
  } else {
    const reached = rule.bands
      .filter((b) => count >= b.from)
      .sort((a, b) => a.from - b.from);
    if (rule.stacks) {
      for (const b of reached) tenths += toTenths(priceAt(b.points, slot) ?? 0);
    } else if (reached.length > 0) {
      tenths = toTenths(priceAt(reached[reached.length - 1].points, slot) ?? 0);
    }
  }

  const max = priceAt(rule.max, slot);
  const min = priceAt(rule.min, slot);
  const needed = priceAt(rule.minMinutes, slot);
  if (needed !== undefined && minutes < needed) {
    // "the minutes he must play before he earns anything from it"
    if (tenths < 0) silent("whether a rule's minimum minutes also spare him points he would lose");
    if (min !== undefined && min > 0) silent("a points minimum above 0 for a man short of the rule's minutes");
    return 0;
  }
  if (max !== undefined) tenths = Math.min(tenths, toTenths(max));
  if (min !== undefined) tenths = Math.max(tenths, toTenths(min));
  return tenths === 0 ? 0 : tenths / 10;
}

// ---------------------------------------------------------------------------------------------
// 3. What a player did in a match
// ---------------------------------------------------------------------------------------------

/**
 * One player's record for one match. Once a record has arrived, a stat it leaves out is 0
 * (spec/14; S07.3 for one taken away). A record that hasn't arrived is `null`, see matchPoints.
 */
export type MatchStats = {
  /** false = an unused substitute, or a man who wasn't there (S07.4, S07.12). */
  played: boolean;
  minutes: number;

  goals?: number; // never own goals; S07.18, S07.21 moves already applied
  assists?: number; // the official one, else the rules' pick, which counts at once (S24.2, S24.15)
  ownGoals?: number;
  penaltiesSaved?: number;
  penaltiesMissed?: number;
  saves?: number;
  /** Goals his club let in WHILE HE WAS ON (spec/05 "Team instructions", "as in base scoring"). */
  concededWhileOn?: number;
  /** Goals his club let in before half-time, whether he was on or not (S05.16). */
  clubConcededByHalfTime?: number;

  yellows?: number;
  sentOff?: "no" | "secondYellow" | "straightRed";

  shots?: number;
  shotsOnTarget?: number;
  shotsOffTarget?: number;
  bigChancesMissed?: number;
  bigChancesCreated?: number;
  keyPasses?: number;
  throughBalls?: number;
  passes?: number;
  accuratePasses?: number;
  misplacedPasses?: number;
  longBalls?: number;
  accurateLongBalls?: number;
  failedLongBalls?: number;
  crosses?: number;
  accurateCrosses?: number;
  failedCrosses?: number;
  dribblesWon?: number;
  dribbledPast?: number;
  dispossessed?: number;
  possessionLost?: number;
  foulsDrawn?: number;
  fouls?: number;
  offsides?: number;
  tackles?: number;
  tacklesWon?: number;
  lastManTackles?: number;
  interceptions?: number;
  recoveries?: number;
  clearances?: number;
  blocks?: number;
  duelsWon?: number;
  aerialsWon?: number;
  aerialsLost?: number;
  savesInsideBox?: number;
  highClaims?: number;
  punches?: number;
  errorsLeadingToShot?: number;
  errorsLeadingToGoal?: number;
};

export type CountName = Exclude<keyof MatchStats, "played" | "minutes" | "sentOff">;

const n = (s: MatchStats, k: CountName): number => s[k] ?? 0;

/** What a sending-off and bookings are charged as. S14.27. */
export function chargedCards(s: MatchStats): { yellows: number; reds: number } {
  const yellows = n(s, "yellows");
  const off = s.sentOff ?? "no";
  if (off === "secondYellow") return { yellows: 0, reds: 1 }; // a straight red's cost, no yellow on top
  if (off === "straightRed") {
    if (yellows > 0) silent("a booking and then a STRAIGHT red: whether the yellow is charged on top");
    return { yellows: 0, reds: 1 };
  }
  if (yellows > 1) throw new Error("two yellows is a sending-off");
  return { yellows, reds: 0 };
}

/** S20.32 and spec/14: a clean sheet needs 60 minutes and nothing let in while he was on. */
export const CLEAN_SHEET_MINUTES = 60;
export function cleanSheet(s: MatchStats): boolean {
  return s.played && s.minutes >= CLEAN_SHEET_MINUTES && n(s, "concededWhileOn") === 0;
}

/**
 * Goals conceded while he was on (spec/05 Team instructions, S20.32). `on` is 0 for a man who
 * started the real match; `off` is when he was taken off or sent off, or null if he finished it.
 * After a sending-off he is no longer on the pitch, so the spec's words stop the count there
 * (FPL itself would keep counting; the spec's own sentence is followed).
 */
export function goalsConcededWhileOn(on: number, off: number | null, concededAt: number[]): number {
  let count = 0;
  for (const at of concededAt) {
    if ((on > 0 && at === on) || (off !== null && at === off)) {
      silent("a goal in the same minute he came on or went off");
    }
    if (at >= on && (off === null || at < off)) count++;
  }
  return count;
}

/**
 * S07.16: the minutes the substitutions and cards show for a man who played and has nothing sent. He
 * came on, so he is never on the 0 minutes of a man who didn't play (spec/05 Auto-subs): S10.1's first
 * band, from 1 minute, is his.
 */
export function minutesFromEvents(on: number, off: number | null): number {
  return Math.max(1, Math.floor(Math.min(off ?? 90, 90)) - Math.floor(on));
}

/** S07.12: only men who played get a win, draw or loss. (Not priced in the first set.) */
export function result(played: boolean, clubGoals: number, otherGoals: number): "win" | "draw" | "loss" | null {
  if (!played) return null;
  return clubGoals > otherGoals ? "win" : clubGoals < otherGoals ? "loss" : "draw";
}

/**
 * S07.11, S07.20: the winning goal is the one that put the winner in front for good. Returns its
 * index in the goals, in order, or null for a draw or when that goal was an own goal. `side` is
 * the side the goal counts for. (Not priced in the first set.)
 */
export function winningGoal(goals: { side: "home" | "away"; ownGoal: boolean }[]): number | null {
  let lead = 0;
  let index: number | null = null;
  goals.forEach((g, i) => {
    const before = lead;
    lead += g.side === "home" ? 1 : -1;
    if (before === 0) index = i; // someone goes ahead
    if (lead === 0) index = null; // level again
  });
  if (lead === 0 || index === null) return null;
  return goals[index].ownGoal ? null : index;
}

// ---------------------------------------------------------------------------------------------
// 4. Base points: the first scoring set (spec/14 "The first scoring set")
// ---------------------------------------------------------------------------------------------

/** FPL's own values, without bonus points (S07.6) or defensive contribution (4 Nov 2026). */
export const FPL = {
  goal: { GK: 10, DEF: 6, MID: 5, FWD: 4 },
  cleanSheet: { GK: 4, DEF: 4, MID: 1, FWD: 0 },
  concededPer2: { GK: -1, DEF: -1, MID: 0, FWD: 0 },
  assist: 3,
  per3Saves: 1,
  penaltySaved: 5,
  penaltyMissed: -2,
  yellow: -1,
  red: -3,
  ownGoal: -2,
  under60: 1,
  from60: 2,
} as const;

/** S05.19: two at the back replaces these two values for its keeper and defence slots. */
export const TWO_AT_THE_BACK = { cleanSheet: 3, perConceded: -1 } as const;

export type Category =
  | "minutes"
  | "goals"
  | "assists"
  | "cleanSheet"
  | "goalsConceded"
  | "saves"
  | "penaltiesSaved"
  | "penaltiesMissed"
  | "yellowCards"
  | "redCards"
  | "ownGoals";
export type BaseLines = Record<Category, number>;

function byGroup(values: Record<FplGroup, number>): Price {
  return {
    by: "area",
    values: {
      goalkeeper: values.GK,
      defence: values.DEF,
      defensiveMidfield: values.MID,
      midfield: values.MID,
      attackingMidfield: values.MID,
      attack: values.FWD,
    },
  };
}
const all = (value: number): Price => ({ by: "all", value });

/** The first set as rules, for the engine in section 2. */
export const FIRST_SET: Record<Category, Rule> = {
  // The first band starts at 1 minute (S10.1); 2 for 60+, only the highest band.
  minutes: {
    kind: "bands",
    stacks: false,
    bands: [
      { from: 1, points: all(FPL.under60) },
      { from: 60, points: all(FPL.from60) },
    ],
  },
  goals: { kind: "perAction", points: byGroup(FPL.goal) },
  assists: { kind: "perAction", points: all(FPL.assist) },
  cleanSheet: { kind: "perAction", points: byGroup(FPL.cleanSheet), minMinutes: all(CLEAN_SHEET_MINUTES) },
  goalsConceded: { kind: "perNumber", every: 2, points: byGroup(FPL.concededPer2) },
  saves: { kind: "perNumber", every: 3, points: all(FPL.per3Saves) },
  penaltiesSaved: { kind: "perAction", points: all(FPL.penaltySaved) },
  penaltiesMissed: { kind: "perAction", points: all(FPL.penaltyMissed) },
  yellowCards: { kind: "perAction", points: all(FPL.yellow) },
  redCards: { kind: "perAction", points: all(FPL.red) },
  ownGoals: { kind: "perAction", points: all(FPL.ownGoal) },
};

const NO_LINES: BaseLines = {
  minutes: 0,
  goals: 0,
  assists: 0,
  cleanSheet: 0,
  goalsConceded: 0,
  saves: 0,
  penaltiesSaved: 0,
  penaltiesMissed: 0,
  yellowCards: 0,
  redCards: 0,
  ownGoals: 0,
};

/**
 * Base points by category, for the slot he is scored in (spec/14: the slot he starts in for that
 * team, never his own positions; an auto-sub's is the slot he comes on into, spec/05 Auto-subs).
 */
export function baseLines(s: MatchStats, slot: Slot, twoAtTheBack = false): BaseLines {
  if (!s.played) return { ...NO_LINES }; // S07.12: an unused man gets none of any stat
  if (s.minutes <= 0) {
    silent("a man who came on but is recorded on 0 minutes: auto-subbed as not playing, or keeps his stats");
  }
  const cards = chargedCards(s);
  if (slot.area !== "goalkeeper" && n(s, "saves") >= 3) {
    silent("saves by a man scored in an outfield slot (FPL words the rule for the goalkeeper only)");
  }
  const counts: Record<Category, number> = {
    minutes: s.minutes,
    goals: n(s, "goals"),
    assists: n(s, "assists"),
    cleanSheet: cleanSheet(s) ? 1 : 0,
    goalsConceded: n(s, "concededWhileOn"),
    saves: n(s, "saves"),
    penaltiesSaved: n(s, "penaltiesSaved"),
    penaltiesMissed: n(s, "penaltiesMissed"),
    yellowCards: cards.yellows,
    redCards: cards.reds,
    ownGoals: n(s, "ownGoals"),
  };
  const lines = { ...NO_LINES };
  for (const c of Object.keys(FIRST_SET) as Category[]) {
    lines[c] = rulePoints(FIRST_SET[c], counts[c], s.minutes, slot);
  }
  // S05.19: replaced, not added; keeper and defence slots only; the clean sheet keeps its 60
  // minutes; every goal conceded costs 1, with no minutes to play first.
  if (twoAtTheBack && (slot.area === "goalkeeper" || slot.area === "defence")) {
    lines.cleanSheet = counts.cleanSheet * TWO_AT_THE_BACK.cleanSheet;
    lines.goalsConceded = counts.goalsConceded === 0 ? 0 : counts.goalsConceded * TWO_AT_THE_BACK.perConceded;
  }
  return lines;
}

function addTenths(values: number[]): number {
  let t = 0;
  for (const v of values) t += toTenths(v);
  return t === 0 ? 0 : t / 10;
}

export function basePoints(s: MatchStats, slot: Slot, twoAtTheBack = false): number {
  return addTenths(Object.values(baseLines(s, slot, twoAtTheBack)));
}

/**
 * spec/12 "The player card": his base points at one of his own positions, no role, no team
 * instructions, no formation, whoever owned him or benched him.
 */
export function cardPoints(s: MatchStats, position: PlayerPosition): number {
  if (position === "SS") {
    silent("SS's own price (spec/14: to come); SS sits in both attacking midfield and attack (S06.9)");
  }
  const wide = position === "FB" || position === "WB" || position === "WM" || position === "W";
  return basePoints(s, { area: areaOfPosition(position), lane: wide ? "left" : "centre" }, false);
}

/** S05.19 is held with the formation; auto-subs can change the formation (spec/05 Auto-subs). */
export function scoredAsTwoAtTheBack(defendersAtDeadline: number, defendersAfterSubs: number): boolean {
  const before = defendersAtDeadline === 2;
  if (before !== (defendersAfterSubs === 2)) {
    silent("an auto-sub turns a two-at-the-back shape into another, or the reverse: which prices the back line");
  }
  return before;
}

// ---------------------------------------------------------------------------------------------
// 5. Role points (spec/05 "Roles"; docs/roles-first-values.md)
// ---------------------------------------------------------------------------------------------

/** A mix in TENTHS of a stat, so 10 = x1, 5 = a half, 1 = divided by 10, 2 = divided by 5. */
export type Mix = Partial<Record<CountName | "groundDuelsWon", number>>;
export type Role = { bonus: Mix; cost: CountName };

/** docs/roles-first-values.md, slot by slot. Mixes and costs only: it prints no bars. */
export const ROLES: Record<SlotPosition, Record<string, Role>> = {
  ST: {
    "Poacher": { bonus: { goals: 20, shotsOnTarget: 10 }, cost: "bigChancesMissed" },
    "Target man": { bonus: { aerialsWon: 10 }, cost: "aerialsLost" },
    "In-behind striker": { bonus: { dribblesWon: 10, foulsDrawn: 10 }, cost: "offsides" },
    "Pressing forward": { bonus: { tacklesWon: 10, interceptions: 10, recoveries: 10 }, cost: "fouls" },
    "False 9": { bonus: { keyPasses: 10, throughBalls: 10, dribblesWon: 10, accuratePasses: 1 }, cost: "dispossessed" },
  },
  W: {
    "Touchline winger": { bonus: { accurateCrosses: 10, dribblesWon: 10 }, cost: "dispossessed" },
    "Dribbler": { bonus: { dribblesWon: 10, foulsDrawn: 10 }, cost: "dispossessed" },
    "Inside forward": { bonus: { shots: 10, shotsOnTarget: 10, goals: 20 }, cost: "bigChancesMissed" },
    "Wide playmaker": { bonus: { keyPasses: 10, throughBalls: 10, bigChancesCreated: 10 }, cost: "possessionLost" },
    "Pressing winger": { bonus: { tacklesWon: 10, recoveries: 10 }, cost: "fouls" },
    "Tracking winger": { bonus: { tacklesWon: 10, interceptions: 10, blocks: 10, clearances: 10 }, cost: "dribbledPast" },
  },
  AM: {
    "Number 10": { bonus: { keyPasses: 10, bigChancesCreated: 20, throughBalls: 10 }, cost: "shotsOffTarget" },
    "Shadow striker": { bonus: { shots: 10, shotsOnTarget: 10, goals: 20 }, cost: "offsides" },
    "Carrier": { bonus: { dribblesWon: 10, foulsDrawn: 10 }, cost: "dispossessed" },
    "Pressing 10": { bonus: { tacklesWon: 10, interceptions: 10, recoveries: 5 }, cost: "fouls" },
  },
  WM: {
    "Wide workhorse": { bonus: { recoveries: 5, tackles: 10, accurateCrosses: 10 }, cost: "fouls" },
    "Defensive winger": { bonus: { tackles: 10, interceptions: 10, blocks: 10 }, cost: "dribbledPast" },
    "Wide playmaker": { bonus: { accurateLongBalls: 10, keyPasses: 10 }, cost: "failedLongBalls" },
    "Crosser": { bonus: { accurateCrosses: 10, crosses: 5 }, cost: "failedCrosses" },
  },
  GK: {
    "Shot-stopper": { bonus: { saves: 10, savesInsideBox: 10, penaltiesSaved: 30 }, cost: "errorsLeadingToGoal" },
    "Sweeper keeper": { bonus: { interceptions: 10, tacklesWon: 10, lastManTackles: 10, clearances: 10 }, cost: "errorsLeadingToShot" },
    "Distributor": { bonus: { accurateLongBalls: 10, accuratePasses: 2 }, cost: "failedLongBalls" },
    "Commanding keeper": { bonus: { highClaims: 10, punches: 10 }, cost: "aerialsLost" },
  },
  CM: {
    "Box-to-box": { bonus: { recoveries: 5, tacklesWon: 10, shots: 10 }, cost: "dispossessed" },
    "Ball-winner": { bonus: { tacklesWon: 10, interceptions: 10, groundDuelsWon: 10 }, cost: "fouls" },
    "Attacking 8": { bonus: { dribblesWon: 10, keyPasses: 10 }, cost: "dispossessed" },
    "Engine": { bonus: { recoveries: 10, interceptions: 10, accuratePasses: 1 }, cost: "dribbledPast" },
  },
  WB: {
    "Attacking wing-back": { bonus: { accurateCrosses: 10, keyPasses: 10, dribblesWon: 10 }, cost: "dispossessed" },
    "Holding wing-back": { bonus: { tacklesWon: 10, interceptions: 10, recoveries: 5 }, cost: "dribbledPast" },
    "Complete wing-back": { bonus: { accurateCrosses: 10, dribblesWon: 10, tacklesWon: 10, interceptions: 10 }, cost: "possessionLost" },
    "Inverted wing-back": { bonus: { accuratePasses: 1, keyPasses: 10 }, cost: "fouls" },
    "Goalscoring wing-back": { bonus: { shots: 10, shotsOnTarget: 10, goals: 20 }, cost: "bigChancesMissed" },
  },
  FB: {
    "Overlapping full-back": { bonus: { accurateCrosses: 20, crosses: 10, dribblesWon: 10 }, cost: "dispossessed" },
    "Inverted full-back": { bonus: { accuratePasses: 1 }, cost: "misplacedPasses" },
    "Playmaking full-back": { bonus: { accurateLongBalls: 10, keyPasses: 10 }, cost: "failedLongBalls" },
    "Defensive full-back": { bonus: { tacklesWon: 10, interceptions: 10, clearances: 10, blocks: 10 }, cost: "dribbledPast" },
  },
  DM: {
    "Metronome": { bonus: { accuratePasses: 1 }, cost: "misplacedPasses" },
    "Quarterback": { bonus: { accurateLongBalls: 10 }, cost: "failedLongBalls" },
    "Third centre-back": { bonus: { clearances: 10, blocks: 10, interceptions: 10 }, cost: "errorsLeadingToShot" },
    "Engine": { bonus: { recoveries: 10, interceptions: 10, accuratePasses: 1 }, cost: "dribbledPast" },
    "Tower": { bonus: { aerialsWon: 10 }, cost: "aerialsLost" },
    "Destroyer": { bonus: { tacklesWon: 20, groundDuelsWon: 10 }, cost: "fouls" },
  },
  CB: {
    "Stopper": { bonus: { tacklesWon: 10, blocks: 10, aerialsWon: 10 }, cost: "dribbledPast" },
    "Ball-playing CB": { bonus: { accurateLongBalls: 10, accuratePasses: 1 }, cost: "failedLongBalls" },
    "No-nonsense CB": { bonus: { clearances: 10, longBalls: 10 }, cost: "errorsLeadingToShot" },
    "Attacking CB": { bonus: { shots: 20, goals: 30 }, cost: "dispossessed" },
    "Sweeper": { bonus: { recoveries: 10, interceptions: 10, lastManTackles: 10 }, cost: "dribbledPast" },
    "Libero": { bonus: { dribblesWon: 10, accuratePasses: 1 }, cost: "dispossessed" },
  },
};

/** S05.27: the role's plain mix, in stats (a half recovery is 0.5). */
export function roleBonusStat(role: Role, s: MatchStats): number {
  let tenths = 0;
  for (const [stat, weight] of Object.entries(role.bonus) as [CountName | "groundDuelsWon", number][]) {
    // docs/roles-first-values.md, Ball-winner: ground duels won = duels won - aerials won.
    const count = stat === "groundDuelsWon" ? n(s, "duelsWon") - n(s, "aerialsWon") : n(s, stat);
    tenths += count * weight;
  }
  return tenths / 10;
}

/** Up to three bars a side: the count at which he gains (or loses) another whole point. */
export type RoleBars = { bonus: number[]; cost: number[] };

/**
 * docs/roles-first-values.md: "Its bars are drawn when the mixes are built ... then the backtest
 * refits them". Neither the spec nor the page it points to prints one.
 */
export function firstRoleBars(position: SlotPosition, roleName: string): RoleBars {
  return silent("the bars of " + roleName + " (" + position + "): the spec prints the mix and the cost, never the bars");
}

export type RolePoints = { gained: number; lost: number; net: number };

/**
 * spec/05 Roles: +1 at each of up to three bars of the bonus mix, -1 at each of up to three bars of
 * the one bad action, whole points only, so at most 3 a match either way. The bars count per match
 * whatever his minutes (S05.1). S05.2 shows the net and each side.
 */
export function rolePoints(role: Role, bars: RoleBars, s: MatchStats): RolePoints {
  if (bars.bonus.length > 3 || bars.cost.length > 3) throw new Error("a role has at most three bars a side");
  if (!s.played) return { gained: 0, lost: 0, net: 0 };
  const bonus = roleBonusStat(role, s);
  const cost = n(s, role.cost);
  const gained = bars.bonus.filter((bar) => bonus >= bar).length;
  const lost = bars.cost.filter((bar) => cost >= bar).length;
  return { gained, lost, net: gained - lost };
}

// ---------------------------------------------------------------------------------------------
// 6. Team instructions (spec/05 "Team instructions"; the table in docs/roles-first-values.md)
// ---------------------------------------------------------------------------------------------

export type AttackingInstruction =
  | "Play out from the back"
  | "Boot it to the big man"
  | "Get it wide"
  | "Shoot on sight"
  | "Gung-ho";
export type DefensiveInstruction =
  | "Press high"
  | "Clear it"
  | "Get stuck in"
  | "Keep it tight early"
  | "Park the bus";
export type Instruction = AttackingInstruction | DefensiveInstruction;

/** S05.17: GK/DEF is the keeper, full-back, centre-back and wing-back slots; the rest are ATT/MID. */
export function isGkDef(slot: Slot): boolean {
  const p = slotPosition(slot);
  return p === "GK" || p === "FB" || p === "CB" || p === "WB";
}

const per = (count: number, every: number): number => Math.floor(count / every);

/** How a man is in the fantasy line-up: named in the eleven, or on from the bench (an auto-sub). */
export type LineupPlace = "starter" | "autoSub";

/**
 * One instruction's whole points for one player in one match: his own club's real match, for every
 * starter and every bench player who comes on. No limit on it (5 Nov 2026).
 */
export function instructionPoints(
  instruction: Instruction,
  s: MatchStats,
  slot: Slot,
  place: LineupPlace,
): number {
  if (!s.played) return 0; // S07.12; the double-gameweek half-time case is in gameweekPoints
  const gkDef = isGkDef(slot);
  const defender = gkDef && slot.area !== "goalkeeper";
  let points = 0;
  switch (instruction) {
    case "Play out from the back": {
      // GK/DEF +1 per 30 accurate passes; errors leading to a shot or goal -3 each
      if (gkDef) points += per(n(s, "accuratePasses"), 30);
      const errors = n(s, "errorsLeadingToShot") + n(s, "errorsLeadingToGoal");
      if (errors > 0 && !gkDef) {
        silent("Play out from the back: whether an error by a man outside GK/DEF costs him");
      }
      points -= 3 * errors;
      break;
    }
    case "Boot it to the big man":
      // S05.37: no headed goals. "forwards' aerials won": the attack area (Glossary, area).
      if (slot.area === "attack") points += per(n(s, "aerialsWon"), 2);
      if (gkDef) points -= per(n(s, "failedLongBalls"), 8);
      break;
    case "Get it wide":
      points += n(s, "accurateCrosses");
      points -= per(n(s, "failedCrosses"), 2);
      break;
    case "Shoot on sight": // S05.37: any range
      points += n(s, "shots");
      points -= per(n(s, "shotsOffTarget"), 2);
      break;
    case "Gung-ho":
      points += n(s, "goals") + n(s, "assists");
      if (gkDef) points -= per(n(s, "concededWhileOn"), 2);
      break;
    case "Press high": // S05.42: everyone up front, attacking midfielders too; fouls in any slot
      if (slot.area === "attack" || slot.area === "attackingMidfield") {
        points += per(n(s, "tacklesWon") + n(s, "interceptions"), 2);
      }
      points -= n(s, "fouls");
      break;
    case "Clear it": // S05.37: every clearance. "defenders' ...", "defenders losing the ball"
      if (defender) {
        points += per(n(s, "clearances") + n(s, "blocks"), 3);
        points -= per(n(s, "possessionLost"), 6);
      }
      break;
    case "Get stuck in": {
      const withWon = per(n(s, "tacklesWon") + n(s, "duelsWon"), 5);
      const withAll = per(n(s, "tackles") + n(s, "duelsWon"), 5);
      if (withWon !== withAll) {
        silent('Get stuck in: whether "tackles and duels won" counts every tackle or only tackles won');
      }
      points += withWon;
      const cards = chargedCards(s); // S14.27: a second yellow costs what a straight red does
      points -= 2 * cards.yellows + 5 * cards.reds;
      points -= per(n(s, "fouls"), 2);
      break;
    }
    case "Keep it tight early": {
      // S05.16: his club's half-time score, for every starter, on the pitch by then or not; a
      // bench player who comes on scores nothing from it.
      if (place === "autoSub") break;
      const letIn = s.clubConcededByHalfTime;
      if (letIn === undefined) throw new Error("Keep it tight early needs his club's half-time score");
      points += letIn === 0 ? 1 : -letIn;
      break;
    }
    case "Park the bus":
      if (gkDef && cleanSheet(s)) points += 1; // a clean sheet "as in base scoring"
      points -= n(s, "goals") + n(s, "assists"); // all players
      break;
  }
  return points === 0 ? 0 : points;
}

/** The shape decides which instructions a formation offers (S05.41); subs can change the shape. */
export function instructionStillScores(allowedAtDeadline: boolean, allowedAfterSubs: boolean): boolean {
  if (allowedAtDeadline && !allowedAfterSubs) {
    silent("an auto-sub leaves a shape that doesn't allow the instruction picked: does it still score");
  }
  return allowedAtDeadline;
}

// ---------------------------------------------------------------------------------------------
// 7. One player, one match, for the team that has him
// ---------------------------------------------------------------------------------------------

export type InLineup = {
  slot: Slot;
  place: LineupPlace;
  twoAtTheBack: boolean;
  role: Role;
  bars: RoleBars;
  attacking?: AttackingInstruction;
  defensive?: DefensiveInstruction;
};

/**
 * "abandoned" and "awarded" count as never played (S05.7, S05.70); so does "postponed" unless it
 * is rearranged into the same gameweek, when it is just a "played" match of it (S05.4).
 */
export type MatchState = "played" | "abandoned" | "awarded" | "postponed";

export type PlayerMatch = {
  state: MatchState;
  /** null: his whole record hasn't arrived, shown as a dash, and nothing is guessed (spec/14). */
  stats: MatchStats | null;
  /** A commissioner's or the admin's override of his points in this match (S14.2). */
  override?: number;
};

export type MatchPoints = {
  base: BaseLines;
  basePoints: number;
  role: RolePoints;
  attacking: number;
  defensive: number;
  /** Set when his points were overridden. */
  override: number | null;
  total: number;
};

/**
 * The order it is built and shown in: each category's points, cut by that rule's own limits; then
 * the role on top (spec/14: "a role's adjustment is added on top"); then the team instructions,
 * each its own line under the role's (spec/05). Role and instructions add up with no limit
 * beyond the role's own 3 (5 Nov 2026). No captain or multiplier (S05.51, spec/17), and no limit on
 * a player's whole match (SPEC, Out of scope).
 * Returns null while his record hasn't arrived, or when the match counts as never played.
 */
export function matchPoints(match: PlayerMatch, lineup: InLineup): MatchPoints | null {
  if (match.state !== "played") return null; // its overrides go with it (S05.7)
  const s = match.stats;
  if (s === null) {
    if (match.override !== undefined) {
      silent("an override on a match his record hasn't arrived for (S14.5 has only a lost man's last saved row)");
    }
    return null;
  }
  if (match.override !== undefined && !s.played) {
    silent("an override on a man who didn't play: whether he is still auto-subbed, his overridden points lost");
  }
  const base = baseLines(s, lineup.slot, lineup.twoAtTheBack);
  const basePts = addTenths(Object.values(base));
  const role = rolePoints(lineup.role, lineup.bars, s);
  const attacking = lineup.attacking ? instructionPoints(lineup.attacking, s, lineup.slot, lineup.place) : 0;
  const defensive = lineup.defensive ? instructionPoints(lineup.defensive, s, lineup.slot, lineup.place) : 0;
  let total = addTenths([basePts, role.net, attacking, defensive]);
  let override: number | null = null;
  if (match.override !== undefined) {
    // S14.4: it stands over a later stat correction, until changed or removed (S14.5).
    if (role.net + attacking + defensive !== 0) {
      silent("whether an override replaces his base points, his role and instructions still on top, or his whole total");
    }
    override = match.override;
    total = match.override;
  }
  return { base, basePoints: basePts, role, attacking, defensive, override, total };
}

// ---------------------------------------------------------------------------------------------
// 8. One player, one gameweek
// ---------------------------------------------------------------------------------------------

/** S03.14: a league rule. Both matches count by default. */
export type DoubleRule = "both" | "best";

/** S05.71, spec/05 Auto-subs: a starter is replaced only if he played in none of his matches. */
export function countsAsNotPlaying(matches: PlayerMatch[]): boolean {
  return !matches.some((m) => m.state === "played" && m.stats !== null && m.stats.played && m.stats.minutes > 0);
}

/**
 * His points for his team in a gameweek. Each match is scored on its own (a rule's limits and a
 * role's bars are per match: spec/14, S05.1), then they are added, or only his best counts.
 * Which matches fall in the gameweek (S07.9: the one each kicks off in) is the caller's. A match
 * whose record hasn't arrived adds nothing yet, and the gameweek is not final (spec/14, S07.10).
 */
export function gameweekPoints(matches: PlayerMatch[], lineup: InLineup, rule: DoubleRule = "both"): number {
  const real = matches.filter((m) => m.state === "played" && m.stats !== null);
  const on = real.filter((m) => m.stats !== null && m.stats.played);
  if (on.length > 0 && on.length < real.length) {
    if (lineup.defensive === "Keep it tight early" && lineup.place === "starter") {
      silent("Keep it tight early in a double, for the match a starter didn't play in");
    }
  }
  const totals: number[] = [];
  for (const m of real) {
    const p = matchPoints(m, lineup);
    if (p !== null) totals.push(p.total);
  }
  if (totals.length === 0) return 0; // a blank week, or nothing played
  if (rule === "both") return addTenths(totals);
  const best = Math.max(...totals);
  const bestPlayed = on.length === 0 ? 0 : Math.max(...on.map((m) => matchPoints(m, lineup)!.total));
  if (best !== bestPlayed) {
    silent("best match: whether a match he sat out, at 0, beats one he played for less than 0");
  }
  return best;
}

/** spec/05, S09.2, S05.49: a slot nobody fills scores nothing. */
export function emptySlotPoints(): number {
  return 0;
}

/**
 * spec/14 On screen, spec/10: a bench man's points show greyed on the matchup and don't count
 * unless he is subbed on. The spec doesn't say what they are priced at there.
 */
export function benchPointsOnMatchup(): number {
  return silent("which position a bench man who never came on is priced at on the matchup, and with what role");
}

// ---------------------------------------------------------------------------------------------
// 9. Classic mode's own set (spec/22 S22.13 to S22.19): by his line, whatever slot he fills
// ---------------------------------------------------------------------------------------------

export type Line = "GK" | "DEF" | "CM" | "AM" | "FWD";

/** S22.14. Quarters are kept exactly; only full sets earn. */
export function midfieldStat(s: MatchStats): number {
  return n(s, "tackles") + n(s, "interceptions") + n(s, "blocks") + n(s, "recoveries") / 4;
}
export function defenderStat(s: MatchStats): number {
  return n(s, "tackles") + n(s, "interceptions") + n(s, "blocks") + n(s, "clearances") / 4;
}

export function classicPoints(s: MatchStats, line: Line): number {
  if (!s.played) return 0;
  if (s.minutes <= 0) silent("a man who came on but is recorded on 0 minutes: auto-subbed as not playing, or keeps his stats");
  const cards = chargedCards(s);
  const back = line === "GK" || line === "DEF";
  let p = s.minutes >= 60 ? 2 : 1; // S22.18
  p += n(s, "goals") * (line === "FWD" ? 4 : 5);
  p += n(s, "assists") * 3;
  if (cleanSheet(s)) p += back ? 4 : line === "CM" ? 2 : 0;
  if (back) p -= per(n(s, "concededWhileOn"), 2);
  if (line === "AM") p += per(midfieldStat(s), 5);
  if (line === "CM") p += per(midfieldStat(s), 4);
  if (line === "DEF") p += per(defenderStat(s), 4);
  if (line === "GK") p += per(n(s, "saves"), 2);
  // S22.15: every line
  p += -1 * cards.yellows - 3 * cards.reds - 2 * n(s, "ownGoals");
  p += -2 * n(s, "penaltiesMissed") + 5 * n(s, "penaltiesSaved");
  return p;
}
