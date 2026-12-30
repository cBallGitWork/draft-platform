// A second writing-out of the draft league's fixtures, table and awards, from SPEC.md and spec/ only.
// Written without opening the project's code or tests. It imports nothing.
//
// How to read it
// - Each function names the spec line it comes from. Lines with no ID are named by file and section.
// - A case the spec doesn't settle throws Error("silent: ..."). Where two readings of the spec give the
//   SAME answer, the answer is returned; it throws only when the readings differ.
// - `Readings` lets a caller name a reading on purpose, to compare against. Leave it out and the case throws.
// - Any other Error (not starting "silent:") is a bad input, not a spec question.
// - Points are given as plain numbers in points (61.5). They are held in tenths (spec/14, "kept in tenths").
// - Times are epoch milliseconds.

export type TeamId = string;

/** The league's average, which plays the team left over (S09.4, S03.4). It is a side, never a row. */
export const AVERAGE = "League average";
/** A side in a game: a team, or the league's average. */
export type Side = string;
export type Game = readonly [Side, Side];

export type Format = "headToHead" | "totalPoints"; // S03.1
export type TieBreak = "pointsFor" | "headToHead" | "pointsAgainst"; // S03.8

export type Readings = {
  /** Which way Points against splits level teams. No spec line says. */
  pointsAgainst?: "fewerIsBetter" | "moreIsBetter";
  /** Whether form takes a gameweek's several games in the order drawn. No spec line says. */
  formWithinGameweek?: "drawnOrder";
};

function silent(what: string): never {
  throw new Error("silent: " + what);
}

// ---------------------------------------------------------------------------------------------
// 1. Which gameweeks have games
// ---------------------------------------------------------------------------------------------

export type GameweekSlot = { gw: number; ticked: boolean; deadline: number };

/** A gameweek begins at the league's own deadline (spec/13 Gameweeks; spec/09 S09.1: "whose deadline hasn't passed"). */
export function hasBegun(slot: { deadline: number }, now: number): boolean {
  return now >= slot.deadline;
}

/**
 * The first scored gameweek, or null when the league has no start set and so scores every ticked
 * gameweek (spec/04 After the draft, S04.12).
 * - `set`: the commissioner's "scoring starts in gameweek N", or null.
 * - `draftEndedAt`: null for a league filled without a draft.
 */
export function scoringStart(slots: readonly GameweekSlot[], set: number | null, draftEndedAt: number | null): number | null {
  const ordered = [...slots].sort((a, b) => a.gw - b.gw);
  const tickedFrom = (from: number): number => {
    const next = ordered.find((s) => s.ticked && s.gw >= from);
    // "unticking N moves the start to the next ticked one"
    return next ? next.gw : silent("scoring start when no ticked gameweek is left to start in");
  };
  const nextAfterDraft = (endedAt: number): number => {
    // "defaulting to the next gameweek after the draft ends; squads and lineups count from that
    // gameweek's deadline": the first ticked gameweek whose deadline is still to come.
    const next = ordered.find((s) => s.ticked && !hasBegun(s, endedAt));
    return next ? next.gw : silent("scoring start when the draft ends after the last ticked gameweek's deadline");
  };
  if (set === null) return draftEndedAt === null ? null : nextAfterDraft(draftEndedAt);
  const start = tickedFrom(set);
  if (draftEndedAt === null) return start;
  const slot = ordered.find((s) => s.gw === start);
  // "A draft still running at N's deadline: scoring starts at the next gameweek after the draft ends"
  return slot && hasBegun(slot, draftEndedAt) ? nextAfterDraft(draftEndedAt) : start;
}

/** May the commissioner set the scoring start to `to` now? (spec/04 After the draft, S04.12) */
export function canSetScoringStart(
  slots: readonly GameweekSlot[], current: number | null, to: number, hasScoredAGameweek: boolean, now: number,
): boolean {
  const slot = (gw: number) => slots.find((s) => s.gw === gw);
  if (hasScoredAGameweek) return false; // "Once a league has scored a gameweek its scoring start is fixed"
  if (current !== null) {
    const c = slot(current);
    if (c && hasBegun(c, now)) return false; // "once N's deadline passes it's fixed"
  }
  const t = slot(to);
  return !!t && t.ticked && !hasBegun(t, now); // "to any gameweek not begun"; "Only ticked gameweeks"
}

/**
 * The gameweeks the round robin is drawn over: ticked only (S09.1, spec/13 Gameweeks, S13.16), from the
 * scoring start (spec/04 "the round robin starts at N"), and none that began before the league existed
 * (spec/13 Gameweeks, 24 Oct 2026).
 */
export function roundRobinGameweeks(slots: readonly GameweekSlot[], start: number | null, leagueMadeAt: number): number[] {
  return [...slots]
    .filter((s) => s.ticked && (start === null || s.gw >= start) && !hasBegun(s, leagueMadeAt))
    .sort((a, b) => a.gw - b.gw)
    .map((s) => s.gw);
}

/** The gameweeks a total-points league scores: ticked, from the start (S13.16, S04.12). */
export function totalPointsGameweeks(slots: readonly GameweekSlot[], start: number | null, leagueMadeAt: number): number[] {
  const played = [...slots].filter((s) => s.ticked && (start === null || s.gw >= start)).sort((a, b) => a.gw - b.gw);
  if (played.some((s) => hasBegun(s, leagueMadeAt)))
    silent("whether a total-points league with no scoring start scores a ticked gameweek that began before it existed");
  return played.map((s) => s.gw);
}

/** May a gameweek be ticked or unticked now? (spec/13 Gameweeks, S13.12) */
export function canChangeTick(slots: readonly GameweekSlot[], gw: number, now: number): boolean {
  const slot = slots.find((s) => s.gw === gw);
  if (!slot) throw new Error("no such gameweek " + gw);
  if (hasBegun(slot, now)) return false; // "only gameweeks that haven't begun can be ticked or unticked"
  if (!slot.ticked) return true;
  // S13.12: unticking the last ticked gameweek still to come is refused.
  return slots.some((s) => s.gw !== gw && s.ticked && !hasBegun(s, now));
}

/** Table's gameweek arrows step through the gameweeks the league plays (docs/design/approved/table). */
export function stepGameweek(played: readonly number[], current: number, by: 1 | -1): number | null {
  const ordered = [...played].sort((a, b) => a - b);
  const at = ordered.indexOf(current);
  if (at < 0) throw new Error("not a gameweek the league plays: " + current);
  return ordered[at + by] ?? null;
}

// ---------------------------------------------------------------------------------------------
// 2. The round robin
// ---------------------------------------------------------------------------------------------

/**
 * Is this many games a gameweek allowed for this maximum of teams? (spec/03, 22 Oct 2026) "never more
 * than the league's maximum of teams gives a team different opponents for". Asked both when the games
 * are raised and when the maximum is lowered.
 */
export function gamesAGameweekAllowed(games: number, maximumTeams: number): boolean {
  if (!Number.isInteger(games) || games < 1) return false; // "one, or more"
  if (maximumTeams < 2 || maximumTeams > 20) throw new Error("the maximum of teams is 2 to 20 (S13.4)");
  if (games <= maximumTeams - 1) return true;
  if (maximumTeams % 2 === 1 && games === maximumTeams)
    silent("whether the league's average counts as a different opponent in the most games a gameweek");
  return false;
}

/** How many games in one gameweek have the league's average in them (S09.4, S03.4). */
export function averageGamesAGameweek(teamCount: number, games: number): number {
  if (teamCount % 2 === 0) return 0;
  if (games === 1) return 1; // "the team left over each gameweek plays the league's average"
  return silent("who plays the league's average, and how often, with an odd number of teams and two or more games a gameweek");
}

/** The cases where a draw itself isn't settled. */
function assertDrawable(teamCount: number, games: number): void {
  if (teamCount === 1) silent("what a league of one team plays: the only average is its own score");
  if (teamCount > 1 && games > teamCount - 1)
    silent("the draw when fewer teams have joined than the games a gameweek need for different opponents");
}

/** A draw: each gameweek's games, in the order drawn (S10.2 calls them Game 1, Game 2). */
export type Draw = ReadonlyMap<number, readonly Game[]>;

/**
 * ONE legal draw, by the circle method. S09.1's bullet says only "drawn as evenly as possible" and that
 * it "needn't repeat in one order", so another draw that passes `drawProblems` is just as right: never
 * compare pairings with this one, compare them with `drawProblems`.
 */
export function aLegalDraw(teams: readonly TeamId[], gameweeks: readonly number[], games: number): Draw {
  const draw = new Map<number, Game[]>();
  if (teams.length === 0) return draw;
  assertDrawable(teams.length, games);
  averageGamesAGameweek(teams.length, games);
  const sides: Side[] = teams.length % 2 === 0 ? [...teams] : [...teams, AVERAGE];
  const n = sides.length;
  const round = (r: number): Game[] => {
    const turn = r % (n - 1);
    const rest = sides.slice(1).map((_, i, all) => all[(i + turn) % (n - 1)] as Side);
    const ring = [sides[0] as Side, ...rest];
    return Array.from({ length: n / 2 }, (_, i): Game => [ring[i] as Side, ring[n - 1 - i] as Side]);
  };
  let r = 0;
  for (const gw of gameweeks) {
    const drawn: Game[] = [];
    for (let g = 0; g < games; g++) drawn.push(...round(r++));
    draw.set(gw, drawn);
  }
  return draw;
}

const pairKey = (a: Side, b: Side): string => JSON.stringify([a, b].sort());

/** How often each two sides meet over a draw, every possible pair listed, the average's too if it plays. */
export function meetings(teams: readonly TeamId[], draw: Draw): Map<string, number> {
  const all = [...draw.values()].flat();
  const sides: Side[] = all.some((g) => g.includes(AVERAGE)) ? [...teams, AVERAGE] : [...teams];
  const count = new Map<string, number>();
  sides.forEach((a, i) => sides.slice(i + 1).forEach((b) => count.set(pairKey(a, b), 0)));
  for (const [a, b] of all) count.set(pairKey(a, b), (count.get(pairKey(a, b)) ?? 0) + 1);
  return count;
}

/** What is wrong with one gameweek's games. An edited gameweek must pass this too (spec/09 Fixture edits). */
export function gameweekProblems(teams: readonly TeamId[], games: number, drawn: readonly Game[]): string[] {
  const out: string[] = [];
  if (teams.length === 0) return drawn.length ? ["games with no teams"] : [];
  assertDrawable(teams.length, games);
  const plays = new Map<Side, number>();
  const seen = new Set<string>();
  for (const [a, b] of drawn) {
    for (const s of [a, b]) {
      if (s !== AVERAGE && !teams.includes(s)) out.push(`${s} is not in the league`);
      plays.set(s, (plays.get(s) ?? 0) + 1);
    }
    if (a === b) out.push(`${a} plays itself`);
    if (seen.has(pairKey(a, b))) out.push(`${a} and ${b} meet twice in one gameweek`); // spec/03: different opponents
    seen.add(pairKey(a, b));
  }
  // spec/03: "How many head-to-head games each team plays a gameweek". There is no bye (S03.4).
  for (const t of teams) if ((plays.get(t) ?? 0) !== games) out.push(`${t} plays ${plays.get(t) ?? 0} games, not ${games}`);
  const average = plays.get(AVERAGE) ?? 0;
  if (teams.length % 2 === 0) {
    if (average) out.push("the league's average plays with an even number of teams"); // S09.4
  } else if (games === 1 && average !== 1) out.push(`the league's average plays ${average} games, not 1`); // S09.4
  return out;
}

/** What is wrong with a whole fresh draw. Empty means it is a right answer. (S09.1, S09.4, S03.4, spec/13) */
export function drawProblems(teams: readonly TeamId[], gameweeks: readonly number[], games: number, draw: Draw): string[] {
  const out: string[] = [];
  for (const gw of gameweeks) {
    const drawn = draw.get(gw);
    if (!drawn) { if (teams.length) out.push(`GW${gw} has no games`); continue; }
    out.push(...gameweekProblems(teams, games, drawn).map((p) => `GW${gw}: ${p}`));
  }
  for (const gw of draw.keys()) if (!gameweeks.includes(gw)) out.push(`GW${gw} has games but isn't played`);
  if (out.length === 0 && teams.length > 1 && gameweeks.length > 0) {
    averageGamesAGameweek(teams.length, games); // throws where evenness with the average isn't settled
    // "drawn as evenly as possible": every side has the same number of opponents and of games, so the
    // most even draw has every two sides (the average included) meet n or n + 1 times. Always reachable.
    const counts = [...meetings(teams, draw).values()];
    const low = Math.min(...counts), high = Math.max(...counts);
    if (high - low > 1) out.push(`some sides meet ${high} times and others ${low}`);
  }
  return out;
}

/** The pairing itself is not settled, only that it is even. */
export function whoMeetsWhom(_gw: number): never {
  return silent("which teams meet in which gameweek, who is listed first, and how far apart two teams' meetings fall");
}

const sameGames = (a: readonly Game[] | undefined, b: readonly Game[] | undefined): boolean =>
  JSON.stringify(a ?? []) === JSON.stringify(b ?? []);

/**
 * What is wrong with a redraw after the ticked gameweeks or the rules change (spec/09, 22 Oct 2026;
 * spec/13 Gameweeks: "a change reshuffles only fixtures not yet played"; "Once a gameweek has begun,
 * its fixtures are fixed"). `gamesFor` gives the games a gameweek in force in each one.
 */
export function redrawProblems(
  teams: readonly TeamId[], before: Draw, after: Draw, begun: readonly number[],
  stillToCome: readonly number[], gamesFor: (gw: number) => number,
): string[] {
  const out: string[] = [];
  for (const gw of begun) if (!sameGames(before.get(gw), after.get(gw))) out.push(`GW${gw} had begun and changed`);
  for (const gw of stillToCome) out.push(...gameweekProblems(teams, gamesFor(gw), after.get(gw) ?? []).map((p) => `GW${gw}: ${p}`));
  for (const gw of after.keys()) if (!begun.includes(gw) && !stillToCome.includes(gw)) out.push(`GW${gw} has games but isn't played`);
  return out;
}

/** Evenness once some gameweeks are fixed. */
export function redrawEvenness(): never {
  return silent("whether the gameweeks redrawn mid-season are evened out over the whole season or only among themselves");
}

/**
 * What is wrong with the fixtures after a team is added (spec/13 Joining: "A played gameweek's fixtures
 * never change because a team joined"; "Once a gameweek has begun, its fixtures are fixed").
 */
export function teamAddedProblems(
  teamsNow: readonly TeamId[], gameweeks: readonly number[], games: number, before: Draw, after: Draw, begun: readonly number[],
): string[] {
  const out: string[] = [];
  for (const gw of begun) if (!sameGames(before.get(gw), after.get(gw))) out.push(`GW${gw} had begun and changed`);
  if (out.length) return out;
  if (begun.some((gw) => (before.get(gw) ?? []).length > 0))
    silent("how the gameweeks still to come are drawn when a team joins mid-season"); // docs/to-grill.md; splits are Later
  // Nothing played: the new team is in the round robin like any other, over what is left to play.
  return drawProblems(teamsNow, gameweeks.filter((gw) => !begun.includes(gw)), games, after);
}

/**
 * A fixture edit: two games of one gameweek are picked and a side swapped between them. The league's
 * average can be swapped like a team. Null when refused, as the gameweek has begun. (S09.1, spec/09 Fixture edits)
 * Every other gameweek stays as drawn: this returns only the one gameweek.
 */
export function swapSides(
  drawn: readonly Game[], first: { game: number; side: 0 | 1 }, second: { game: number; side: 0 | 1 },
  slot: { deadline: number }, now: number,
): Game[] | null {
  if (hasBegun(slot, now)) return null;
  if (first.game === second.game) throw new Error("an edit picks two games");
  const out = drawn.map((g) => [...g] as [Side, Side]);
  const a = out[first.game], b = out[second.game];
  if (!a || !b) throw new Error("no such game");
  [a[first.side], b[second.side]] = [b[second.side], a[first.side]];
  if (a[0] === a[1] || b[0] === b[1]) silent("an edit that would have a side play itself");
  const keys = out.map(([x, y]) => pairKey(x, y));
  if (new Set(keys).size !== keys.length) silent("an edit that would have two teams meet twice in one gameweek");
  return out;
}

// ---------------------------------------------------------------------------------------------
// 3. Scores and results
// ---------------------------------------------------------------------------------------------

// Exact sums: a tenth of a point is this many units, which every number of teams from 1 to 20 divides,
// so the league's average is held exactly.
const TENTH = 232_792_560;

function toTenths(points: number): number {
  const t = Math.round(points * 10);
  if (!Number.isFinite(points) || Math.abs(points * 10 - t) > 1e-6) throw new Error("points are kept in tenths: " + points);
  return t;
}

/** A team's gameweek total: the override's, if there is one, else what it scored (S14.3, S14.4, S14.5). */
export function gameweekTotal(scored: number, override: number | null): number {
  return override === null ? scored : override;
}

/**
 * The league's average for a gameweek: the mean of its teams' totals (S09.4), every team counted, the
 * team that plays it too. "The league's average" says the league's, and the approved picture bears it
 * out (docs/design/approved/table 1440-live.png: nine totals adding to 221.9, average 24.7).
 */
function averageUnits(totals: ReadonlyMap<TeamId, number>): { exact: number; toTheTenth: number } {
  if (totals.size < 2) silent("the league's average in a league of one team");
  let sum = 0;
  for (const p of totals.values()) sum += toTenths(p);
  return { exact: (sum * TENTH) / totals.size, toTheTenth: Math.round(sum / totals.size) * TENTH };
}

/** The league's average to a tenth, as the picture shows it. */
export function leagueAverageShown(totals: ReadonlyMap<TeamId, number>): number {
  return averageUnits(totals).toTheTenth / TENTH / 10;
}

export type Outcome = "W" | "D" | "L";

/** 3 for a win, 1 for a draw, 0 for a loss (spec/09, 21 Oct 2026). */
export const TABLE_POINTS: Readonly<Record<Outcome, number>> = { W: 3, D: 1, L: 0 };

const outcome = (mine: number, theirs: number): Outcome => (mine > theirs ? "W" : mine < theirs ? "L" : "D");

export type PlayedGameweek = {
  gw: number;
  /**
   * final: every match locked. live: under way with a match kicked off; its points move the table,
   * marked not final (spec/07; S10.10; spec/10 "Live scores ... for every league's head-to-head and table").
   * waiting: past its deadline with no match kicked off yet.
   */
  state: "final" | "live" | "waiting";
  /** Every team's total for the gameweek, overrides already in (gameweekTotal). */
  totals: ReadonlyMap<TeamId, number>;
  /** The gameweek's games in the order drawn. Empty in a total-points league. */
  games: readonly Game[];
};

export type TeamResult = {
  gw: number; order: number; team: TeamId; opponent: Side; outcome: Outcome;
  forUnits: number; againstUnits: number; againstUnitsToTheTenth: number; final: boolean;
};

/**
 * Each team's result in each game. One total for the gameweek, "counted as a separate result against
 * each opponent" (S10.2). The higher total wins and equal totals draw.
 */
export function results(gameweeks: readonly PlayedGameweek[]): TeamResult[] {
  const out: TeamResult[] = [];
  for (const g of [...gameweeks].sort((a, b) => a.gw - b.gw)) {
    if (g.state === "waiting" && g.games.length)
      silent("whether a gameweek past its deadline counts in the table (as 0-0 draws) before any match kicks off");
    const units = (side: Side): { exact: number; toTheTenth: number } => {
      if (side === AVERAGE) return averageUnits(g.totals);
      const p = g.totals.get(side);
      if (p === undefined) throw new Error(`GW${g.gw}: no total for ${side}`);
      return { exact: toTenths(p) * TENTH, toTheTenth: toTenths(p) * TENTH };
    };
    g.games.forEach(([a, b], order) => {
      const x = units(a), y = units(b);
      const result = outcome(x.exact, y.exact);
      if (result !== outcome(x.toTheTenth, y.toTheTenth))
        silent("whether a team level with the league's average only once it is rounded to a tenth has drawn");
      const mirrored: Outcome = result === "W" ? "L" : result === "L" ? "W" : "D";
      const add = (team: Side, opponent: Side, o: Outcome, mine: typeof x, theirs: typeof x): void => {
        if (team === AVERAGE) return; // never a row in the table
        out.push({
          gw: g.gw, order, team, opponent, outcome: o, forUnits: mine.exact, againstUnits: theirs.exact,
          againstUnitsToTheTenth: theirs.toTheTenth, final: g.state === "final",
        });
      };
      add(a, b, result, x, y);
      add(b, a, mirrored, y, x);
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// 4. The tie-breaks
// ---------------------------------------------------------------------------------------------

/** Every league has all three, starting in this order (S03.8). */
export const STARTING_TIE_BREAKS: readonly TieBreak[] = ["pointsFor", "headToHead", "pointsAgainst"];

/** A league saved with fewer keeps its own first and gets the rest after them (S03.8). */
export function completeTieBreaks(saved: readonly TieBreak[]): TieBreak[] {
  return [...saved, ...STARTING_TIE_BREAKS.filter((t) => !saved.includes(t))];
}

/** Up and Down: the first can't go up, the last can't go down (S03.2, docs/design/approved/settings). */
export function moveTieBreak(order: readonly TieBreak[], which: TieBreak, by: "up" | "down"): TieBreak[] {
  const out = [...order];
  const at = out.indexOf(which), to = by === "up" ? at - 1 : at + 1;
  if (at < 0) throw new Error("not a tie-break of this league: " + which);
  if (to >= 0 && to < out.length) [out[at], out[to]] = [out[to] as TieBreak, out[at] as TieBreak];
  return out;
}

/**
 * The value of a league rule in force at `now`: a change counts from the first deadline after it was
 * saved (S03.9 for the tie-breaks, S03.11 for every rule). `changes` are in the order saved.
 */
export function ruleInForce<T>(starting: T, changes: readonly { savedAt: number; value: T }[], deadlines: readonly number[], now: number): T {
  let value = starting;
  for (const c of changes) if (deadlines.some((d) => d > c.savedAt && d <= now)) value = c.value;
  return value;
}

/** The format is locked once the league's first scored gameweek has begun (S03.1). */
export function canChangeFormat(firstScoredDeadline: number | null, now: number): boolean {
  return firstScoredDeadline === null || now < firstScoredDeadline;
}

// ---------------------------------------------------------------------------------------------
// 5. The table
// ---------------------------------------------------------------------------------------------

export type HeadToHeadRow = {
  team: TeamId; played: number; won: number; drawn: number; lost: number;
  /** Fantasy points for and against, to a tenth, and the difference (docs/design/approved/table: P W D L F A +/- Pts Form). */
  pointsFor: number; pointsAgainst: number; difference: number;
  tablePoints: number;
};

type Counted = HeadToHeadRow & { forUnits: number; againstUnits: number; againstUnitsToTheTenth: number };

function countRows(teams: readonly TeamId[], all: readonly TeamResult[]): Counted[] {
  return teams.map((team) => {
    const mine = all.filter((r) => r.team === team);
    const n = (o: Outcome): number => mine.filter((r) => r.outcome === o).length;
    const sum = (f: (r: TeamResult) => number): number => mine.reduce((s, r) => s + f(r), 0);
    const forUnits = sum((r) => r.forUnits), againstUnits = sum((r) => r.againstUnits);
    const shown = (units: number): number => Math.round(units / TENTH) / 10;
    return {
      team, played: mine.length, won: n("W"), drawn: n("D"), lost: n("L"),
      pointsFor: shown(forUnits), pointsAgainst: shown(againstUnits), difference: shown(forUnits - againstUnits),
      tablePoints: TABLE_POINTS.W * n("W") + TABLE_POINTS.D * n("D") + TABLE_POINTS.L * n("L"),
      forUnits, againstUnits, againstUnitsToTheTenth: sum((r) => r.againstUnitsToTheTenth),
    };
  });
}

/** Splits a group into tiers, best first, by a number where more is better. */
function tiersBy<T>(group: readonly T[], value: (t: T) => number): T[][] {
  const values = [...new Set(group.map(value))].sort((a, b) => b - a);
  return values.map((v) => group.filter((t) => value(t) === v));
}

/**
 * Head-to-head: the results of the games between the teams level. For two teams, the one that won more
 * of them; level there, or never met, and the next tie-break is asked. For three or more the spec
 * doesn't say how, so an answer is given only where every usual way agrees.
 */
function splitHeadToHead(group: readonly Counted[], all: readonly TeamResult[]): Counted[][] {
  const between = (a: TeamId, b: TeamId): TeamResult[] => all.filter((r) => r.team === a && r.opponent === b);
  const points = (rs: readonly TeamResult[]): number => rs.reduce((s, r) => s + TABLE_POINTS[r.outcome], 0);
  const net = (a: TeamId, b: TeamId): number => Math.sign(points(between(a, b)) - points(between(b, a)));
  if (group.length === 2) return tiersBy(group, (t) => points(between(t.team, (group.find((o) => o !== t) as Counted).team)));
  const own = (t: Counted): TeamResult[] => group.filter((o) => o !== t).flatMap((o) => between(t.team, o.team));
  const orders = [
    tiersBy(group, (t) => points(own(t))), // a mini table of their games
    tiersBy(group, (t) => (own(t).length ? points(own(t)) / own(t).length : 0)), // the same, a game
    tiersBy(group, (t) => group.filter((o) => o !== t && net(t.team, o.team) > 0).length), // how many it is ahead of
  ];
  // Level however it is counted (none has met, all have drawn, or each beat the next in a ring).
  if (orders.every((o) => o.length === 1)) return [[...group]];
  const text = orders.map((o) => JSON.stringify(o.map((tier) => tier.map((t) => t.team).sort())));
  const pairwise = (orders[0] as Counted[][]).flat();
  const strict = (orders[0] as Counted[][]).every((tier) => tier.length === 1)
    && pairwise.every((a, i) => pairwise.slice(i + 1).every((b) => net(a.team, b.team) > 0));
  if (strict && text.every((t) => t === text[0])) return orders[0] as Counted[][];
  return silent("how Head-to-head splits three or more teams level: their own mini table, or each pair");
}

function splitPointsAgainst(group: readonly Counted[], readings: Readings): Counted[][] {
  const exact = tiersBy(group, (t) => -t.againstUnits);
  const rounded = tiersBy(group, (t) => -t.againstUnitsToTheTenth);
  if (exact.length === 1 && rounded.length === 1) return exact; // level either way
  const names = (tiers: Counted[][]): string => JSON.stringify(tiers.map((x) => x.map((t) => t.team)));
  if (names(exact) !== names(rounded)) silent("whether Points against counts the league's average exactly or to a tenth");
  if (readings.pointsAgainst === "fewerIsBetter") return exact;
  if (readings.pointsAgainst === "moreIsBetter") return exact.reverse();
  return silent("which way Points against splits teams level: fewer conceded first, or more");
}

/** `topOnly` follows only the leading teams, so a tie lower down that isn't settled can't stop an award. */
function splitLevel(
  group: readonly Counted[], all: readonly TeamResult[], order: readonly TieBreak[], readings: Readings, topOnly = false,
): Counted[][] {
  if (group.length < 2 || order.length === 0) return [[...group]];
  const [first, ...rest] = order;
  const tiers =
    first === "pointsFor" ? tiersBy(group, (t) => t.forUnits) // S03.8 Points for: the more scored, the higher
    : first === "headToHead" ? splitHeadToHead(group, all)
    : splitPointsAgainst(group, readings);
  return (topOnly ? tiers.slice(0, 1) : tiers).flatMap((tier) => splitLevel(tier, all, rest, readings, topOnly));
}

/**
 * The head-to-head table, best first, as tiers: teams in one tier are level after every tie-break.
 * Ranked by table points (spec/09, "a real football table"), then the league's tie-breaks in its order
 * (S03.8). `order` is the order in force (ruleInForce, S03.9), all three of them (completeTieBreaks), or
 * fewer only for a league saved with fewer, until its next deadline (S03.8). There is always a table,
 * everyone on 0 at the start (S08.18).
 */
export function headToHeadTable(
  teams: readonly TeamId[], gameweeks: readonly PlayedGameweek[], order: readonly TieBreak[], readings: Readings = {}, topOnly = false,
): HeadToHeadRow[][] {
  const all = results(gameweeks);
  const tiers = tiersBy(countRows(teams, all), (t) => t.tablePoints);
  return (topOnly ? tiers.slice(0, 1) : tiers)
    .flatMap((tier) => splitLevel(tier, all, order, readings, topOnly))
    .map((tier) => tier.map(({ forUnits: _f, againstUnits: _a, againstUnitsToTheTenth: _t, ...row }) => row));
}

export type TotalPointsRow = { team: TeamId; played: number; points: number };

/**
 * A total-points league's table: played and points scored (S03.1; docs/design/approved/table
 * 1440-total-points.png). Level on points scored is level on all three tie-breaks: Points for is the
 * same figure, and with no games there is no head-to-head and nothing against.
 */
export function totalPointsTable(teams: readonly TeamId[], gameweeks: readonly PlayedGameweek[]): TotalPointsRow[][] {
  const rows = teams.map((team) => {
    const mine = gameweeks.filter((g) => g.totals.has(team));
    if (mine.some((g) => g.state === "waiting")) silent("whether a gameweek past its deadline counts as played before any match kicks off");
    return { team, played: mine.length, points: mine.reduce((s, g) => s + toTenths(g.totals.get(team) as number), 0) / 10 };
  });
  return tiersBy(rows, (r) => r.points);
}

/** The place each team is shown in. Throws when two are level after everything. */
export function places(tiers: readonly (readonly { team: TeamId }[])[]): Map<TeamId, number> {
  const out = new Map<TeamId, number>();
  let place = 1;
  for (const tier of tiers) {
    if (tier.length > 1) silent("the places of teams level after every tie-break: shared, or split some other way");
    for (const row of tier) out.set(row.team, place++);
  }
  return out;
}

/** The table shows "not final" while a gameweek in it isn't (S10.10; Glossary, not final). */
export function tableIsFinal(gameweeks: readonly PlayedGameweek[]): boolean {
  return gameweeks.every((g) => g.state === "final");
}

/**
 * Reverse table order for waivers when a gameweek ends: the bottom first; teams level after the table's
 * own tie-breaks go by the reverse of the draft order (S08.18, S03.5). Later claims move teams on from here.
 */
export function reverseTableOrder(tiers: readonly (readonly { team: TeamId }[])[], draftOrder: readonly TeamId[]): TeamId[] {
  const pick = (t: TeamId): number => {
    const at = draftOrder.indexOf(t);
    return at >= 0 ? at : silent("the order of a level team with no place in the draft order");
  };
  return [...tiers].reverse().flatMap((tier) =>
    tier.length === 1 ? tier.map((r) => r.team) : tier.map((r) => r.team).sort((a, b) => pick(b) - pick(a)));
}

/** Position-change arrows are not wanted (Craig, 8 Nov 2026, docs/design/approved/table/README.md). */
export const TABLE_SHOWS_PLACE_ARROWS = false;

/**
 * Form: a team's last five results, oldest first, the newest on the right (S12.28, S12.62). A live
 * result is drawn as an outline until final (docs/design/approved/table), both of them where a team
 * plays two games in the gameweek. A game against
 * the league's average is a result like any other (S09.4).
 */
export function form(team: TeamId, format: Format, gameweeks: readonly PlayedGameweek[], readings: Readings = {}): { outcome: Outcome; final: boolean }[] {
  if (format === "totalPoints") silent("a team's form in a total-points league, which has no results");
  const mine = results(gameweeks).filter((r) => r.team === team);
  if (!readings.formWithinGameweek) {
    for (const gw of new Set(mine.map((r) => r.gw)))
      if (new Set(mine.filter((r) => r.gw === gw).map((r) => r.outcome)).size > 1) {
        const later = mine.filter((r) => r.gw > gw).length;
        if (later < 5) silent("the order of two different results from one gameweek in a team's form");
      }
  }
  return mine.slice(-5).map((r) => ({ outcome: r.outcome, final: r.final }));
}

// ---------------------------------------------------------------------------------------------
// 6. The table on Home
// ---------------------------------------------------------------------------------------------

/** Home's table: all of it up to 10 teams, beyond that the top five and the manager's row (spec/12 League home). */
export function homeTable(ranked: readonly TeamId[], mine: TeamId | null): TeamId[] {
  if (ranked.length <= 10) return [...ranked];
  return ranked.filter((t, i) => i < 5 || t === mine);
}

export type HomeTableBox = { place: number; points: number; gap: { by: number; to: "behind 1st" | "ahead of 2nd" } | null };

/**
 * The deadline strip's Table box: place, points and the gap ("2nd, 18 pts, 1 behind 1st", or "N ahead
 * of 2nd" on top); in total points only place and points (S12.10). `ranked` is best first.
 */
export function homeTableBox(ranked: readonly { team: TeamId; points: number }[], team: TeamId, format: Format): HomeTableBox {
  const at = ranked.findIndex((r) => r.team === team);
  const me = ranked[at];
  if (!me) throw new Error("not in the table: " + team);
  if (format === "totalPoints") return { place: at + 1, points: me.points, gap: null };
  const other = at === 0 ? ranked[1] : ranked[0];
  if (!other) silent("the Table box's gap in a league of one team");
  const by = Math.abs(me.points - other.points);
  if (by === 0) silent("what the Table box says when the gap is 0 points");
  return { place: at + 1, points: me.points, gap: { by, to: at === 0 ? "ahead of 2nd" : "behind 1st" } };
}

// ---------------------------------------------------------------------------------------------
// 7. Awards
// ---------------------------------------------------------------------------------------------

/** A moment's month on UK time, as "2026-10" (S09.10). */
export function ukMonth(at: number): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "2-digit" }).formatToParts(new Date(at));
  const get = (type: string): string => (parts.find((p) => p.type === type) as { value: string }).value;
  return get("year") + "-" + get("month");
}

/**
 * The month a gameweek belongs to: the one its start falls in, UK time (S09.10). The spec has two
 * starts: the league's own deadline (spec/13 Gameweeks) and the gameweek's Friday or Tuesday (S05.72, S07.15).
 */
export function gameweekMonth(g: { deadline: number; windowOpens: number }): string {
  const byDeadline = ukMonth(g.deadline), byWindow = ukMonth(g.windowOpens);
  if (byDeadline !== byWindow)
    silent("the month of a gameweek whose Friday (or Tuesday) and whose league deadline fall in different months");
  return byDeadline;
}

export type MonthGameweek = PlayedGameweek & { deadline: number; windowOpens: number };

/**
 * Manager of the Month. `gameweeks` are the league's own, ticked and scored (S13.16).
 * - Head-to-head: the most table points over the month's games (S09.11). Total points: the most points
 *   scored (S09.5, S09.11).
 * - Level teams are split by the league's tie-breaks in its order (S09.6), counting only that month's
 *   gameweeks (S09.9).
 * Returns null for a month with no gameweek: no award and nothing sent (S09.7). "not final" until every
 * gameweek of the month is.
 */
export function managerOfTheMonth(
  month: string, format: Format, teams: readonly TeamId[], gameweeks: readonly MonthGameweek[],
  order: readonly TieBreak[], readings: Readings = {},
): TeamId | null | "not final" {
  const inMonth = gameweeks.filter((g) => gameweekMonth(g) === month);
  if (inMonth.length === 0) return null;
  if (!tableIsFinal(inMonth)) return "not final";
  const top: readonly { team: TeamId }[] | undefined =
    format === "headToHead" ? headToHeadTable(teams, inMonth, order, readings, true)[0] : totalPointsTable(teams, inMonth)[0];
  if (!top || !top[0]) throw new Error("a league with no teams");
  if (top.length > 1) silent("who is Manager of the Month when teams are still level after every tie-break");
  return top[0].team;
}

/** Which tie-break order a month goes by when it changed during it. */
export function monthTieBreaks(ordersInForce: readonly (readonly TieBreak[])[]): readonly TieBreak[] {
  const first = ordersInForce[0];
  if (!first) throw new Error("no gameweek in the month");
  if (ordersInForce.some((o) => JSON.stringify(o) !== JSON.stringify(first)))
    silent("which tie-break order Manager of the Month goes by when the league changed it during the month");
  return first;
}

/** An award already given, when a score in its gameweeks then changes (S14.2, S07.14). */
export function awardAfterAScoreChange(before: readonly string[], after: readonly string[]): readonly string[] {
  if (JSON.stringify([...before].sort()) === JSON.stringify([...after].sort())) return before;
  return silent("whether an award already announced moves when an override or a reopened gameweek changes who won it");
}

export type SeasonMatch = {
  gw: number; minutes: number;
  /** His points under the site's set, or in a classic league classic's points at his line (S22.26). */
  points: number;
  /** What his role added or took away, when a team started him. */
  rolePoints?: number;
};

/**
 * Player of the Season: the most points over the league's own gameweeks, from its first scored one
 * (S09.5, S09.12); level, the better points per game, a game being every match he got on in (S09.13);
 * still level, they share it (S09.14). `leagueGameweeks` are the ones the league scores.
 */
export function playerOfTheSeason(players: ReadonlyMap<string, readonly SeasonMatch[]>, leagueGameweeks: readonly number[], seasonFinal: boolean): string[] | "not final" {
  if (!seasonFinal) return "not final";
  const winners = (withRoles: boolean): string[] => {
    const lines = [...players].map(([id, matches]) => {
      const his = matches.filter((m) => leagueGameweeks.includes(m.gw));
      const points = his.reduce((s, m) => s + toTenths(m.points) + (withRoles ? toTenths(m.rolePoints ?? 0) : 0), 0);
      return { id, points, games: his.filter((m) => m.minutes > 0).length };
    });
    const top = tiersBy(lines, (l) => l.points)[0] ?? [];
    if (top.length < 2) return top.map((l) => l.id);
    if (top.some((l) => l.games === 0)) silent("points per game for a player who played no match");
    // Compared by cross-multiplying, so no rounding can split or join them.
    return top.filter((l) => top.every((o) => l.points * o.games >= o.points * l.games)).map((l) => l.id).sort();
  };
  const base = winners(false), total = winners(true);
  if (JSON.stringify(base) !== JSON.stringify(total)) silent("whether Player of the Season's points take in his role points");
  return base;
}

/** The awards a team's page and My team's header show: the three newest, then "and N more" (S09.8). */
export function awardsShown<T extends { wonAt: number }>(won: readonly T[]): { shown: T[]; more: number } {
  const newestFirst = [...won].sort((a, b) => b.wonAt - a.wonAt);
  return { shown: newestFirst.slice(0, 3), more: Math.max(0, newestFirst.length - 3) };
}
