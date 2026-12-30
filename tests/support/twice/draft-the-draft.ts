// The draft, written a second time from SPEC.md, spec/04 and spec/13 alone (with spec/01, 03, 05, 06, 08, 09,
// 11, 20 and 22 where they are pointed to). Nobody looked at the project's code to write it.
// Where the spec gives no answer a function throws Error("silent: ...").
// "04 The picks" and the like name the section of a spec/04 bullet that carries no ID.
//
// Readings that lean on more than one line of the spec (not guesses, but worth knowing when a check differs):
//  R1. Other teams' minimums (S04.35) are met TOGETHER: two keepers left for two teams who need one each means
//      a third team may take neither. From "So every finished squad is legal" (04 The picks) with S04.35.
//  R2. The squad minimums are held on the glossary's six areas, so the starting "3 in midfield" (S03.13) is the
//      midfield area: a DM or CM fills it (S06.6), a player who is only an AM doesn't.
//  R3. A pick made "at once" is made when that team's clock would have started, which is 10 seconds after the
//      pick before it ("the next clock waits the usual 10 seconds, as after every other pick").
//  R4. "His first auto-pick" (full clock) is the first since the missed picks last put him on auto-pick.
//  R5. Missed picks are the manager's ("how many timeouts a manager gets"), so a new manager starts on 0.

export const SECOND = 1000;
export function silent(what: string): never {
  throw new Error("silent: " + what);
}
export const UNDO_WINDOW_MS = 10 * SECOND; // 04 The draft room
export const GAP_MS = 10 * SECOND; // 04 Auto-pick (#1091): every pick is followed by 10 seconds
export const OUTAGE_LATE_MS = 60 * SECOND; // S04.22
export const PLATFORM_SQUAD_CEILING = 25; // S15.9, spec/03 Squad make-up
export const MIN_TEAMS_TO_START = 2; // 04 Starting it (#1089)

// ---------------------------------------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------------------------------------

export const NEW_LEAGUE = {
  pickSeconds: 90, // 04 The picks (#1087)
  missedPicksBeforeAuto: 2 as number | "never", // 04 Auto-pick
  undrafted: "waivers" as "waivers" | "freeAgents", // 04 The picks, last bullet
  maxTeams: 8, // S13.15
  squadMaximumForEightTeams: 16, // S13.15
  squadMinimums: { goalkeeper: 2, defence: 4, midfield: 3, attack: 2 } as Minimums, // S03.13, R2
  clubMaximum: null as number | null, // spec/03: off by default
};

/** 04 The picks (#1087): "shortest 15 seconds longest 24 hours". */
export function pickTimeAllowed(seconds: number): boolean {
  return seconds >= 15 && seconds <= 24 * 60 * 60;
}

/** 04 Auto-pick (#1087): "1 fewest, 15 most", or never. 0 isn't one. */
export function missedPickLimitAllowed(limit: number | "never"): boolean {
  return limit === "never" || (Number.isInteger(limit) && limit >= 1 && limit <= 15);
}

/** S04.39: a draft is slow when its pick time is an hour or more. */
export function isSlowDraft(pickSeconds: number): boolean {
  return pickSeconds >= 60 * 60;
}

/** spec/11: "On the clock" is emailed only when the pick clock is over 10 minutes. */
export function emailsOnTheClock(pickSeconds: number): boolean {
  return pickSeconds > 10 * 60;
}

/**
 * S04.1, S04.30: the draft starts on the newest rules, a change still waiting for the next gameweek included.
 * After the start the squad rules don't move (04 The picks, #1090).
 */
export function rulesTheDraftStartsOn<T extends object>(inForce: T, waiting: Partial<T> | null): T {
  return { ...inForce, ...(waiting ?? {}) };
}

/** 04 The picks (#1089), S04.1: the rounds are the squad maximum. No maximum, no draft (#1088). */
export function numberOfRounds(squadMaximum: number | null): number {
  if (squadMaximum === null) throw new Error("Can't start without a max");
  return squadMaximum;
}

/**
 * S04.43, S04.44: the pick time can't be changed while the draft is running unpaused; the draft room's own box
 * works only while paused.
 */
export function pickTimeCanChange(where: "leagueSettings" | "draftRoom", draft: "toCome" | "running" | "paused"): boolean {
  return where === "draftRoom" ? draft === "paused" : draft !== "running";
}

/** S04.41: a league's competitions can be changed until its draft starts. */
export function competitionsCanChange(draftStarted: boolean): boolean {
  return !draftStarted;
}

// ---------------------------------------------------------------------------------------------------------
// Starting it
// ---------------------------------------------------------------------------------------------------------

export type StartCheck = { teams: number; squadMaximum: number | null; playersInSquads: number };
export type StartRefusal = "tooFewTeams" | "noSquadMaximum" | "squadsNotEmpty";

/** 04 Starting it (#1089), 04 The picks (#1088), S04.13. The teams that exist play, full league or not. */
export function whyItCantStart(c: StartCheck): StartRefusal[] {
  const why: StartRefusal[] = [];
  if (c.teams < MIN_TEAMS_TO_START) why.push("tooFewTeams");
  if (c.squadMaximum === null) why.push("noSquadMaximum");
  if (c.playersInSquads > 0) why.push("squadsNotEmpty");
  return why;
}

/** 04 Starting it (#1089): in the future, and only with 2 teams. Squads may still hold players (S04.13). */
export function startDateCanBeSet(date: number, now: number, teams: number): boolean {
  return date > now && teams >= MIN_TEAMS_TO_START;
}

/**
 * What happens when the start date comes. 04 Starting it, S04.13; the letter is 04 The draft room (#1102).
 * A draft that doesn't start goes back to waiting for the commissioner to press start.
 */
export function whenStartDateComes(c: StartCheck): { starts: boolean; dateCleared: boolean; letterToCommissioner: boolean } {
  const why = whyItCantStart(c);
  if (why.length === 0) return { starts: true, dateCleared: false, letterToCommissioner: false };
  if (why.every((w) => w === "noSquadMaximum"))
    silent("whether the start date is cleared when it comes and the only thing missing is a squad maximum");
  return { starts: false, dateCleared: true, letterToCommissioner: true };
}

/** 04 Starting it (#1089): no team joins once it has started, or past the league's maximum (spec/13 Teams). */
export function newTeamCanJoin(draftStarted: boolean, teams: number, maxTeams: number): boolean {
  return !draftStarted && teams < maxTeams;
}

// ---------------------------------------------------------------------------------------------------------
// The order
// ---------------------------------------------------------------------------------------------------------

/** 04 Starting it (#1087, #1089): with nothing set, the order the teams joined. */
export function orderTeamsJoined(teams: { team: string; joinedAt: number }[]): string[] {
  const sorted = [...teams].sort((a, b) => a.joinedAt - b.joinedAt);
  for (let i = 1; i < sorted.length; i++)
    if (sorted[i].joinedAt === sorted[i - 1].joinedAt) silent("the order of two teams that joined at the same moment");
  return sorted.map((t) => t.team);
}

/** 04 Starting it: a team that joins goes "straight to the bottom", whether the order was set, drawn or neither. */
export function orderAfterJoin(order: string[], team: string): string[] {
  return [...order, team];
}

/** 04 Starting it (#1089): the commissioner sets it or draws it as often as he likes, until the draft starts. */
export function setOrder(current: string[], next: string[], draftStarted: boolean): string[] {
  if (draftStarted) throw new Error("the order is fixed once the draft has started");
  if (current.length !== next.length || new Set(next).size !== next.length || next.some((t) => !current.includes(t)))
    throw new Error("the order must hold every team once");
  return [...next];
}

/** 04 The picks: snake only. Round 1 runs down the order, round 2 back up it. Rounds count from 1. */
export function roundOrder(order: string[], round: number): string[] {
  return round % 2 === 1 ? [...order] : [...order].reverse();
}

// ---------------------------------------------------------------------------------------------------------
// Traded picks
// ---------------------------------------------------------------------------------------------------------

/** S04.3: a pick is a team's pick in a round, never a fixed slot. `team` is whose it was to begin with. */
export type PickRef = { team: string; round: number };
/** S04.2: one pick each way. `a` gives `aGives` to `b` and gets `bGives`. In the order the trades went through. */
export type PickTrade = { a: string; b: string; aGives: PickRef; bGives: PickRef };

const refKey = (p: PickRef): string => p.round + "|" + p.team;

/** S04.2, 04 The picks: one pick for one pick, no players with it, and only before the draft starts. */
export function pickOfferAllowed(o: {
  draftStarted: boolean;
  picksEachWay: [number, number];
  playersEachWay: [number, number];
}): boolean {
  if (o.picksEachWay[0] + o.picksEachWay[1] === 0) throw new Error("not a pick offer");
  return (
    !o.draftStarted &&
    o.picksEachWay[0] === 1 &&
    o.picksEachWay[1] === 1 &&
    o.playersEachWay[0] === 0 &&
    o.playersEachWay[1] === 0
  );
}

/** S04.4: at the start every pick trade in review and every open pick offer closes, both managers told. */
export function pickTradeAtStart(state: "open" | "inReview" | "through"): { goesThrough: boolean; lettersToBoth: boolean } {
  return state === "through" ? { goesThrough: true, lettersToBoth: false } : { goesThrough: false, lettersToBoth: true };
}

/**
 * S04.11: when the draft starts, a trade with a pick in a round the draft no longer has is undone, both picks
 * going back to their old owners.
 */
export function tradesThatStand(trades: PickTrade[], rounds: number): { stand: PickTrade[]; undone: PickTrade[] } {
  const isUndone = (t: PickTrade) => t.aGives.round > rounds || t.bGives.round > rounds;
  const undone = trades.filter(isUndone);
  trades.forEach((t, i) => {
    if (!isUndone(t)) return;
    const itsPicks = [refKey(t.aGives), refKey(t.bGives)];
    const movedOn = trades
      .slice(i + 1)
      .some((l) => !isUndone(l) && (itsPicks.includes(refKey(l.aGives)) || itsPicks.includes(refKey(l.bGives))));
    if (movedOn) silent("a trade undone by a cut squad maximum when one of its picks was traded on again");
  });
  return { stand: trades.filter((t) => !isUndone(t)), undone };
}

/** Who owns a pick now. S04.3. */
export function ownerOf(pick: PickRef, trades: PickTrade[]): string {
  let owner = pick.team;
  for (const t of trades) {
    if (refKey(t.aGives) === refKey(pick)) {
      if (owner !== t.a) throw new Error("traded by a team that doesn't own it");
      owner = t.b;
    } else if (refKey(t.bGives) === refKey(pick)) {
      if (owner !== t.b) throw new Error("traded by a team that doesn't own it");
      owner = t.a;
    }
  }
  return owner;
}

export type Turn = {
  turn: number; // from 1, across the whole draft
  round: number;
  placeInRound: number; // from 1
  column: string; // S04.33: the team it came from, whose column and place on the board it keeps
  team: string; // who picks
  via: string | null; // S04.33: named for its owner "via" the team it came from
};

/** The whole draft: snake (04 The picks), traded picks where the first owner's turn falls (S04.3, S04.33). */
export function allTurns(order: string[], rounds: number, trades: PickTrade[]): Turn[] {
  const standing = tradesThatStand(trades, rounds).stand; // S04.11
  const turns: Turn[] = [];
  for (let round = 1; round <= rounds; round++)
    roundOrder(order, round).forEach((column, i) => {
      const team = ownerOf({ team: column, round }, standing);
      turns.push({
        turn: turns.length + 1,
        round,
        placeInRound: i + 1,
        column,
        team,
        via: team === column ? null : column,
      });
    });
  return turns;
}

/** Who is up, given how many picks stand (an undone pick doesn't). Null once the last pick is in. */
export function whoIsUp(turns: Turn[], picksMade: number): Turn | null {
  return turns[picksMade] ?? null;
}

/** How many picks a team still has, the one on the clock included. */
export function picksLeft(turns: Turn[], picksMade: number, team: string): number {
  return turns.slice(picksMade).filter((t) => t.team === team).length;
}

/** The next turn that is this team's, and how many picks are made before it. Null when it has none left. */
export function nextTurnOf(turns: Turn[], picksMade: number, team: string): { turn: Turn; picksAway: number } | null {
  const i = turns.slice(picksMade).findIndex((t) => t.team === team);
  return i < 0 ? null : { turn: turns[picksMade + i], picksAway: i };
}

// ---------------------------------------------------------------------------------------------------------
// Positions and areas (spec/06, for the squad's minimums)
// ---------------------------------------------------------------------------------------------------------

export type Area = "goalkeeper" | "defence" | "defensiveMidfield" | "midfield" | "attackingMidfield" | "attack";
export type Position = "GK" | "CB" | "FB" | "WB" | "DM" | "CM" | "WM" | "AM" | "W" | "SS" | "ST";
export type Minimums = Partial<Record<Area, number>>;

/** S06.6. */
const AREAS: Record<Position, Area[]> = {
  GK: ["goalkeeper"],
  CB: ["defence"],
  FB: ["defence"],
  WB: ["defence", "defensiveMidfield", "midfield"],
  DM: ["defensiveMidfield", "midfield"],
  CM: ["midfield"],
  WM: ["midfield", "attackingMidfield"],
  AM: ["attackingMidfield", "attack"],
  W: ["attackingMidfield", "midfield"],
  SS: ["attackingMidfield", "attack"],
  ST: ["attack"],
};

/**
 * The areas a player counts in. S06.6; any ST or AM can play SS too, with nobody marking him (S06.9), unless
 * the admin has taken his SS away by hand (S06.11).
 */
export function areasOf(positions: Position[], ssTakenAway = false): Area[] {
  const all = new Set<Area>(positions.flatMap((p) => AREAS[p]));
  if (!ssTakenAway && positions.some((p) => p === "ST" || p === "AM")) AREAS.SS.forEach((a) => all.add(a));
  return [...all];
}

/** S22.10: a classic league's squad has no limits by line, so no minimums. The club maximum isn't one by line. */
export function minimumsFor(classic: boolean, minimums: Minimums): Minimums {
  return classic ? {} : minimums;
}

// ---------------------------------------------------------------------------------------------------------
// Which players a pick may take
// ---------------------------------------------------------------------------------------------------------

/** An undrafted player. */
export type Player = {
  id: string;
  name: string; // the name the site shows
  club: string;
  hasPosition: boolean; // classic: his line (S04.34). The admin's area alone isn't one
  areas: Area[]; // as he stands now
  inLeaguesCompetitions: boolean; // S04.10; false once he has left (S04.25)
};
/** S04.27: a drafted player counts at the areas he had when he was drafted, for the rest of the draft. */
export type Drafted = { id: string; clubWhenDrafted: string; clubNow: string; areasWhenDrafted: Area[] };
export type TeamState = { team: string; squad: Drafted[]; picksLeft: number }; // the pick on the clock included
export type SquadRules = { minimums: Minimums; clubMaximum: number | null };

export type WhyNot =
  | "noPosition" // S04.34: hidden, not greyed
  | "notInCompetition" // S04.10, S04.25
  | "clubFull" // 04 The picks
  | "tooFewPicksLeft" // S04.19
  | "noLegalFinish" // 04 The picks (#1088)
  | "anotherTeamNeedsHim"; // S04.35

type Man = { id: string; club: string; areas: Area[] };
type Side = { team: string; owned: Man[]; picksLeft: number };

const total = (m: Minimums): number => Object.values(m).reduce((s: number, n) => s + (n ?? 0), 0);
const asMan = (p: Player): Man => ({ id: p.id, club: p.club, areas: p.areas });

function asSide(t: TeamState, rules: SquadRules): Side {
  if (rules.clubMaximum !== null && t.squad.some((d) => d.clubNow !== d.clubWhenDrafted))
    silent("which club a drafted player counts for under the club maximum when he changes club during the draft");
  return {
    team: t.team,
    picksLeft: t.picksLeft,
    owned: t.squad.map((d) => ({ id: d.id, club: d.clubNow, areas: d.areasWhenDrafted })),
  };
}

const withMan = (s: Side, m: Man): Side => ({ ...s, owned: [...s.owned, m], picksLeft: s.picksLeft - 1 });

const clubRoom = (s: Side, club: string, max: number | null): number =>
  max === null ? Infinity : Math.max(0, max - s.owned.filter((o) => o.club === club).length);

/**
 * How many of the minimums a squad still misses. spec/03: a player who can play two areas fills one minimum,
 * whichever helps the squad, so this is the best way of sharing them out.
 */
export function minimumsStillMissing(squadAreas: Area[][], minimums: Minimums): number {
  const units = (Object.keys(minimums) as Area[]).flatMap((a) => Array<Area>(minimums[a] ?? 0).fill(a));
  const unitOf = new Map<number, number>(); // man -> unit
  const place = (u: number, seen: Set<number>): boolean => {
    for (let m = 0; m < squadAreas.length; m++) {
      if (seen.has(m) || !squadAreas[m].includes(units[u])) continue;
      seen.add(m);
      const held = unitOf.get(m);
      if (held === undefined || place(held, seen)) {
        unitOf.set(m, u);
        return true;
      }
    }
    return false;
  };
  return units.filter((_, u) => !place(u, new Set())).length;
}

/** Biggest flow through a small network, and how much of it went from one node to the next. */
function flowOf(edges: [string, string, number][], from: string, to: string): { flow: number; sent: (a: string, b: string) => number } {
  const room = new Map<string, Map<string, number>>();
  const node = (n: string) => room.get(n) ?? room.set(n, new Map()).get(n)!;
  for (const [a, b, c] of edges) {
    node(a).set(b, (node(a).get(b) ?? 0) + c);
    node(b).set(a, node(b).get(a) ?? 0);
  }
  let flow = 0;
  for (;;) {
    const cameFrom = new Map<string, string>([[from, from]]);
    const queue = [from];
    for (let i = 0; i < queue.length && !cameFrom.has(to); i++)
      for (const [next, c] of node(queue[i]))
        if (c > 0 && !cameFrom.has(next)) {
          cameFrom.set(next, queue[i]);
          queue.push(next);
        }
    if (!cameFrom.has(to)) return { flow, sent: (a, b) => room.get(b)?.get(a) ?? 0 };
    let push = Infinity;
    for (let n = to; n !== from; n = cameFrom.get(n)!) push = Math.min(push, node(cameFrom.get(n)!).get(n)!);
    for (let n = to; n !== from; n = cameFrom.get(n)!) {
      const p = cameFrom.get(n)!;
      node(p).set(n, node(p).get(n)! - push);
      node(n).set(p, node(n).get(p)! + push);
    }
    flow += push;
  }
}

/**
 * 04 The picks (#1088): can this squad use every pick it has left on undrafted players and end up legal, with
 * every minimum met and no club over the maximum?
 */
function legalFinishExists(side: Side, pool: Man[], rules: SquadRules): boolean {
  const missing = minimumsStillMissing(side.owned.map((o) => o.areas), rules.minimums);
  const spare = side.picksLeft - missing;
  if (spare < 0) return false;
  const edges: [string, string, number][] = [["start", "spare", spare], ["signed", "end", side.picksLeft]];
  for (const a of Object.keys(rules.minimums)) edges.push(["start", "area:" + a, rules.minimums[a as Area] ?? 0]);
  side.owned.forEach((o, i) => {
    edges.push(["owned:" + i, "end", 1]);
    for (const a of o.areas) if (a in rules.minimums) edges.push(["area:" + a, "owned:" + i, 1]);
  });
  // Players alike in club and areas are counted together.
  const kinds = new Map<string, { club: string; areas: Area[]; count: number }>();
  for (const p of pool) {
    const key = p.club + "|" + [...p.areas].sort().join(",");
    const kind = kinds.get(key) ?? { club: p.club, areas: p.areas, count: 0 };
    kind.count++;
    kinds.set(key, kind);
  }
  const clubs = new Set<string>();
  for (const [key, k] of kinds) {
    clubs.add(k.club);
    edges.push(["kind:" + key, "club:" + k.club, k.count], ["spare", "kind:" + key, k.count]);
    for (const a of k.areas) if (a in rules.minimums) edges.push(["area:" + a, "kind:" + key, k.count]);
  }
  for (const c of clubs) edges.push(["club:" + c, "signed", Math.min(side.picksLeft, clubRoom(side, c, rules.clubMaximum))]);
  // All minimums met and all spare picks used; the squad's own men can't fill more than total - missing of them.
  return flowOf(edges, "start", "end").flow === total(rules.minimums) + spare;
}

/**
 * S04.35 (R1): can all these teams reach every minimum from the same undrafted players, none used twice and no
 * club over any team's maximum?
 */
export function allCanReachMinimums(sides: Side[], pool: Man[], rules: SquadRules): boolean {
  const areas = (Object.keys(rules.minimums) as Area[]).filter((a) => (rules.minimums[a] ?? 0) > 0);
  // Players alike in club and areas are counted together; one who fills no minimum is no help to anyone.
  const kinds = new Map<string, { club: string; areas: Area[]; count: number }>();
  for (const p of pool) {
    const helps = areas.filter((a) => p.areas.includes(a));
    if (helps.length === 0) continue;
    const key = p.club + "|" + helps.join(",");
    const kind = kinds.get(key) ?? { club: p.club, areas: helps, count: 0 };
    kind.count++;
    kinds.set(key, kind);
  }
  const clubs = new Map<string, string[]>();
  for (const [key, { club }] of kinds) clubs.set(club, [...(clubs.get(club) ?? []), key]);
  const fixed: [string, string, number][] = [...kinds].map(([key, { count }]) => ["start", "kind:" + key, count]);
  sides.forEach((side, s) => {
    for (const a of areas) fixed.push([s + ":" + a, "end", rules.minimums[a]!]);
    side.owned.forEach((m, i) => {
      fixed.push(["start", s + ":owned:" + i, 1]);
      for (const a of areas) if (m.areas.includes(a)) fixed.push([s + ":owned:" + i, s + ":" + a, 1]);
    });
    for (const [key, k] of kinds) for (const a of k.areas) fixed.push([s + ":kind:" + key, s + ":" + a, k.count]);
  });
  /** `most`: how many of each kind each team may take, where a club maximum has been shared out among its kinds. */
  const solve = (most: Map<string, number>): boolean => {
    const cap = (s: number, key: string) => Math.min(kinds.get(key)!.count, clubRoom(sides[s], kinds.get(key)!.club, rules.clubMaximum), most.get(s + ":" + key) ?? Infinity);
    const lent = sides.flatMap((_, s) => [...kinds.keys()].map((key): [string, string, number] => ["kind:" + key, s + ":kind:" + key, cap(s, key)]));
    const { flow, sent } = flowOf([...fixed, ...lent], "start", "end");
    if (flow < sides.length * total(rules.minimums)) return false;
    // A share-out that puts a team over its maximum at a club: try each way of sharing its room there among the kinds.
    for (const [s, side] of sides.entries())
      for (const [club, keys] of clubs) {
        const room = clubRoom(side, club, rules.clubMaximum);
        if (keys.reduce((taken, key) => taken + sent("kind:" + key, s + ":kind:" + key), 0) <= room) continue;
        const ways = (left: number, [key, ...rest]: string[]): Map<string, number>[] =>
          key === undefined
            ? [new Map()]
            : Array.from({ length: Math.min(left, cap(s, key)) + 1 }, (_, n) => n).flatMap((n) => ways(left - n, rest).map((way) => new Map([...way, [s + ":" + key, n]])));
        return ways(room, keys).some((way) => solve(new Map([...most, ...way])));
      }
    return true;
  };
  return solve(new Map());
}

/** The undrafted players anyone could still be given: a position and a place in the league's competitions. */
function pickable(undrafted: Player[]): Player[] {
  return undrafted.filter((p) => p.hasPosition && p.inLeaguesCompetitions); // S04.34, S04.10, S04.25
}

/**
 * Why a team can't take a player, or null when it can. It binds a manager's pick, the commissioner's and
 * auto-pick alike (04 The picks; S04.34). `undrafted` holds the player himself; `others` is every other team.
 * There is no maximum per area (SPEC.md Out of scope; spec/03).
 */
export function whyCantPick(
  player: Player,
  team: TeamState,
  others: TeamState[],
  undrafted: Player[],
  rules: SquadRules,
): WhyNot | null {
  if (!undrafted.some((p) => p.id === player.id)) throw new Error("already drafted");
  if (team.picksLeft < 1) throw new Error("this team has no picks left");
  if (!player.hasPosition) return "noPosition";
  if (!player.inLeaguesCompetitions) return "notInCompetition";

  const man = asMan(player);
  const side = asSide(team, rules);
  const after = withMan(side, man);

  // The squad-only checks.
  if (clubRoom(side, man.club, rules.clubMaximum) === 0) return "clubFull";
  if (minimumsStillMissing(after.owned.map((o) => o.areas), rules.minimums) > after.picksLeft) return "tooFewPicksLeft";

  // The undrafted players count too, unless no legal finish exists whoever he picks (#1088).
  const pool = pickable(undrafted).map(asMan);
  const poolAfter = pool.filter((p) => p.id !== man.id);
  const finishBefore = legalFinishExists(side, pool, rules);
  if (finishBefore && !legalFinishExists(after, poolAfter, rules)) return "noLegalFinish";

  // The other teams' minimums count too (S04.35).
  const rest = others.map((o) => asSide(o, rules));
  const blocks = blocksAnotherTeam(side, after, rest, pool, poolAfter, rules);
  if (blocks && !finishBefore)
    silent("whether another team's minimums still grey a player out for a team that has no legal finish itself");
  return blocks ? "anotherTeamNeedsHim" : null;
}

function blocksAnotherTeam(
  side: Side,
  after: Side,
  rest: Side[],
  pool: Man[],
  poolAfter: Man[],
  rules: SquadRules,
): boolean {
  if (rest.length === 0 || allCanReachMinimums([after, ...rest], poolAfter, rules)) return false;
  if (allCanReachMinimums([side, ...rest], pool, rules)) return true; // this pick is what breaks it
  // It was broken already. He is still Bob's last hope if Bob could finish with him and can't without him.
  const lost = rest.filter((r) => allCanReachMinimums([r], pool, rules) && !allCanReachMinimums([r], poolAfter, rules));
  const missing = (s: Side) => minimumsStillMissing(s.owned.map((o) => o.areas), rules.minimums);
  const helpsHimself = missing(after) < missing(side);
  if (lost.length > 0 && !helpsHimself) return true;
  if (lost.length > 0) silent("two teams that both need the last player who can fill a minimum");
  const man = after.owned[after.owned.length - 1];
  const wanted = rest.some((r) => missing(withMan(r, man)) < missing(r));
  if (wanted) silent("who may take a player the others need once too few are left for every team's minimums");
  return false;
}

/** Every player the team may take. An empty list is an error, not the end of that team's draft (#1090). */
export function legalPicks(team: TeamState, others: TeamState[], undrafted: Player[], rules: SquadRules): Player[] {
  const legal = undrafted.filter((p) => whyCantPick(p, team, others, undrafted, rules) === null);
  if (legal.length === 0) throw new Error("no legal pick: an error, the draft pauses (S04.36)");
  return legal;
}

// ---------------------------------------------------------------------------------------------------------
// Auto-pick's choice
// ---------------------------------------------------------------------------------------------------------

export type AutoPickLists = {
  queue: string[]; // best first
  doNotDraft: string[];
  ranking: Record<string, number>; // the admin's, 1 is best; empty when none is uploaded
  lastSeasonPoints: Record<string, number>; // classic points at his line in a classic league (S22.25). Absent: a newcomer
  injured?: string[]; // everyone with the red cross (S04.46, S05.59). Not the doubtful or the suspended
};

/** 04 Auto-pick (#1094): A to Z by the name the site shows. */
function byName(a: Player, b: Player): number {
  const c = a.name.localeCompare(b.name, "en");
  if (c === 0 && a.id !== b.id) silent("two players level on everything who share a name");
  return c;
}

/**
 * The order when the queue is out: the ranking; then the players it leaves out by last season's points; then
 * newcomers by name. 04 Auto-pick (#1094), 04 The queue and the ranking, S04.8, S04.9.
 */
export function usualOrder(players: Player[], lists: AutoPickLists): Player[] {
  const rank = (p: Player) => lists.ranking[p.id];
  const points = (p: Player) => lists.lastSeasonPoints[p.id];
  return [...players].sort((a, b) => {
    if (rank(a) !== undefined || rank(b) !== undefined) return (rank(a) ?? Infinity) - (rank(b) ?? Infinity);
    if (points(a) === undefined || points(b) === undefined) {
      if (points(a) === undefined && points(b) === undefined) return byName(a, b);
      return points(a) === undefined ? 1 : -1;
    }
    return points(b) - points(a) || byName(a, b);
  });
}

/**
 * 04 Auto-pick: the best left in his queue, then the usual order, skipping anyone he can't take or on his
 * do-not-draft list. If every legal player is on that list, it is ignored for this pick only (#1094).
 * Drafted players and any who left stay listed in a queue but are skipped (#1092, S04.25).
 * An injured man is skipped too, unless he is in the queue (S04.46).
 */
export function autoPickChoice(
  team: TeamState,
  others: TeamState[],
  undrafted: Player[],
  rules: SquadRules,
  lists: AutoPickLists,
): Player {
  const barred = new Set(lists.doNotDraft);
  if (lists.queue.some((id) => barred.has(id))) throw new Error("no player is on both lists"); // #1092
  const byId = new Map(undrafted.map((p) => [p.id, p]));
  const can = (p: Player) => whyCantPick(p, team, others, undrafted, rules) === null;
  const queued = lists.queue.map((id) => byId.get(id)).filter((p): p is Player => p !== undefined);
  const usual = usualOrder(pickable(undrafted), lists);
  const injured = new Set(lists.injured ?? []);
  const fit = (p: Player) => !injured.has(p.id);
  const first = queued.find(can) ?? usual.find((p) => !barred.has(p.id) && fit(p) && can(p));
  if (first) return first;
  // Nobody he may take is fit, off the do-not-draft list and out of the queue.
  const legal = usual.filter(can);
  if (legal.length === 0) throw new Error("no legal pick: an error, the draft pauses (S04.36)");
  if (!legal.some(fit)) silent("whom auto-pick takes when every player it may take is injured and none is in the queue");
  if (!legal.every((p) => barred.has(p.id)))
    silent("whether auto-pick takes an injured man or a fit one on the do-not-draft list when those are all that is left");
  return legal.find(fit)!; // every legal player is on the list, so it is ignored for this pick (#1094)
}

/** S04.15: auto-pick keeps a gone manager's lists while the team has none; a new manager starts with both empty. */
export function listsAfter<T extends { queue: string[]; doNotDraft: string[] }>(
  lists: T,
  change: "managerGone" | "newManager",
): T {
  return change === "managerGone" ? lists : { ...lists, queue: [], doNotDraft: [] };
}

/** S04.36: a failed auto-pick, a clock that can't start and a draft that can't finish all do this. */
export function onDraftFault(): { paused: true; letterToCommissioner: true } {
  return { paused: true, letterToCommissioner: true };
}

// ---------------------------------------------------------------------------------------------------------
// Who picks for a team, missed picks and going on auto-pick
// ---------------------------------------------------------------------------------------------------------

export type Control = {
  hasManager: boolean;
  commissionerPicksForIt: boolean; // "I'll pick for this one"
  auto: "off" | "turnedOnHimself" | "byMissedPicks";
  autoPicksSinceOn: number; // R4
  missedPicks: number; // across the whole draft, not in a row (#1091)
};

export const newManager: Control = {
  hasManager: true,
  commissionerPicksForIt: false,
  auto: "off",
  autoPicksSinceOn: 0,
  missedPicks: 0,
};

/** 04 Auto-pick, S04.44: only a team with no manager, and only before the draft starts. */
export function canMarkPickForThisOne(hasManager: boolean, draftStarted: boolean): boolean {
  return !hasManager && !draftStarted;
}

/** 04 Auto-pick (#1094), S04.44: off auto-pick, the commissioner's mark gone, no missed picks of his own (R5). */
export function whenManagerTakesTeam(): Control {
  return { ...newManager };
}

/** S04.28: before the draft or during it; his missed picks stay as they are. */
export function turnAutoPickOn(c: Control): Control {
  if (!c.hasManager) throw new Error("no manager to turn it on");
  return { ...c, auto: "turnedOnHimself", autoPicksSinceOn: 0 };
}

/** 04 Auto-pick (#1094): a manager who takes control back has his missed picks set to 0. */
export function takeControlBack(c: Control): Control {
  if (!c.hasManager || c.auto === "off") throw new Error("he isn't on auto-pick");
  return { ...c, auto: "off", autoPicksSinceOn: 0, missedPicks: 0 };
}

/**
 * A team's clock ran out in the ordinary way and the draft picked for it. 04 Auto-pick: it counts even if he is
 * online. A team with no manager counts none, the commissioner's own to pick included (#1095).
 */
export function afterClockRanOut(c: Control, limit: number | "never"): { control: Control; counted: boolean; putOnAuto: boolean } {
  if (!c.hasManager) return { control: c, counted: false, putOnAuto: false };
  if (c.auto !== "off")
    silent("whether a clock that runs out for a manager already on auto-pick counts as a missed pick");
  const missedPicks = c.missedPicks + 1;
  const putOnAuto = limit !== "never" && missedPicks >= limit;
  return {
    control: putOnAuto
      ? { ...c, missedPicks, auto: "byMissedPicks", autoPicksSinceOn: 0 }
      : { ...c, missedPicks },
    counted: true,
    putOnAuto,
  };
}

/** S04.37: "Missed picks 1 of 2", never "Timeouts". */
export function missedPicksText(missed: number, limit: number | "never"): string {
  if (limit === "never") silent("what the panel reads when missed picks never put a manager on auto-pick");
  return `Missed picks ${missed} of ${limit}`;
}

// ---------------------------------------------------------------------------------------------------------
// The clock. Every time is the server's, in ms (S04.24)
// ---------------------------------------------------------------------------------------------------------

/**
 * When the next clock starts after a pick. 04 The draft room, 04 Auto-pick (#1091): 10 seconds after every pick,
 * whoever made it. In a test league on staging it starts at once after a bot's (S20.49).
 */
export function nextClockStarts(pickMadeAt: number, testLeagueBot = false): number {
  return pickMadeAt + (testLeagueBot ? 0 : GAP_MS);
}

/** 04 The draft room (#1090): the draft ends after the last pick's 10 seconds, with any frozen time added (#1091). */
export function draftEndsAt(lastPickMadeAt: number, pausedForMs = 0): number {
  return lastPickMadeAt + UNDO_WINDOW_MS + pausedForMs;
}

/**
 * When the draft makes this pick if nobody else does.
 * - Put back by the commissioner's undo: the full clock, even for a team picked for at once (S04.44).
 * - No manager: at once, unless the commissioner took the team on (#1091).
 * - On auto-pick by missed picks: the full clock the first time, then at once (#1091).
 * - Turned on himself: at once every time, the first too (S04.28).
 */
export function draftPicksAt(c: Control, clockStartsAt: number, pickMs: number, putBackByUndo: boolean): number {
  const clockEnds = clockStartsAt + pickMs;
  if (putBackByUndo) return clockEnds;
  if (!c.hasManager) return c.commissionerPicksForIt ? clockEnds : clockStartsAt;
  if (c.auto === "off") return clockEnds;
  if (c.auto === "turnedOnHimself") return clockStartsAt;
  return c.autoPicksSinceOn === 0 ? clockEnds : clockStartsAt;
}

/** S04.28, S04.5: he turns auto-pick on, leaves or is removed with his clock running: the pick is made now. */
export function pickNowAfter(
  what: "turnedAutoOn" | "managerGone",
  now: number,
  state: { paused: boolean; putBackByUndo: boolean },
): number {
  if (state.paused) silent(`a manager on the clock who ${what === "managerGone" ? "leaves" : "turns auto-pick on"} while the draft is paused`);
  if (state.putBackByUndo)
    silent(`a manager who ${what === "managerGone" ? "leaves" : "turns auto-pick on"} on a pick an undo put back, which auto-pick waits on`);
  return now;
}

export type ClockCheck =
  | { does: "wait" }
  | { does: "autoPick"; missedPick: boolean }
  | { does: "restartClock"; clockStartsAt: number; clockEndsAt: number; says: "Draft resumed after a break"; upNextLetter: false };

/**
 * What the server does when it looks at a running clock. S04.22: a pick 1 minute or more late means the site
 * was down, so it is no missed pick and the team gets its full clock again; a team with no manager is picked
 * for at once. Whether that goes for a team with no manager whose clock was the commissioner's to use, as he picks
 * for it or his undo put its pick back, is a question with Craig (30 Dec 2026), so it is left open here. `hadAClock`
 * is false where the pick was due at once (draftPicksAt gave the clock's start).
 */
export function checkClock(c: Control, clockEndsAt: number, now: number, pickMs: number, hadAClock = true): ClockCheck {
  if (now < clockEndsAt) return { does: "wait" };
  if (!c.hasManager) {
    if (hadAClock && now - clockEndsAt >= OUTAGE_LATE_MS)
      silent("a team with no manager whose clock, the commissioner's to use, ran out in an outage: picked for at once or a fresh clock");
    return { does: "autoPick", missedPick: false };
  }
  if (now - clockEndsAt >= OUTAGE_LATE_MS) {
    if (!hadAClock)
      silent("a manager on auto-pick whose at-once pick fell due while the site was down: picked for at once or a full clock");
    return {
      does: "restartClock",
      clockStartsAt: now,
      clockEndsAt: now + pickMs,
      says: "Draft resumed after a break",
      upNextLetter: false,
    };
  }
  // Only a clock that ran out is a missed pick (S04.37); one made at once had none.
  return { does: "autoPick", missedPick: hadAClock && afterClockRanOut(c, "never").counted };
}

// ---------------------------------------------------------------------------------------------------------
// Pausing
// ---------------------------------------------------------------------------------------------------------

export type Paused =
  | { during: "clock"; msLeft: number }
  | { during: "undoWindow"; msLeft: number } // the 10 seconds after a manager's own pick
  | { during: "gap"; msLeft: number } // the 10 seconds after any other pick
  | { during: "waitingForResume" }; // an undo or a pick-for while paused: the next clock hasn't begun

/** S04.42: the time left is kept. #1091: a manager's undo window freezes too. No cap on pauses. */
export function pause(now: number, clockStartsAt: number, clockEndsAt: number, lastPickWasManagersOwn: boolean): Paused {
  if (now < clockStartsAt)
    return { during: lastPickWasManagersOwn ? "undoWindow" : "gap", msLeft: clockStartsAt - now };
  return { during: "clock", msLeft: Math.max(0, clockEndsAt - now) };
}

/**
 * S04.42: it carries on with the time left. S04.43: if the pick time was changed, the pick on the clock restarts
 * on the full new time. S04.44: after an undo or pick-for while paused, the next clock starts, in full, on resume.
 */
export function resume(p: Paused, now: number, pickMs: number, pickTimeChanged: boolean): { clockStartsAt: number; clockEndsAt: number } {
  if (p.during === "gap") silent("what is left of the 10 seconds after an auto-pick or a commissioner's pick when a pause falls in them");
  if (p.during === "undoWindow") return { clockStartsAt: now + p.msLeft, clockEndsAt: now + p.msLeft + pickMs };
  if (p.during === "waitingForResume" || pickTimeChanged) return { clockStartsAt: now, clockEndsAt: now + pickMs };
  return { clockStartsAt: now, clockEndsAt: now + (p as { msLeft: number }).msLeft };
}

// ---------------------------------------------------------------------------------------------------------
// Making a pick
// ---------------------------------------------------------------------------------------------------------

export type PickAttempt = {
  by: "manager" | "commissioner";
  managersTeam: string | null; // the manager's own team
  madeForTurn: number; // the turn he was looking at
  turnNow: number | null; // null once every pick is in
  teamUp: string | null;
  paused: boolean;
  clockStarted: boolean; // false in the 10 seconds after the pick before
  onAutoPick: boolean; // is this manager on auto-pick
};

/**
 * S04.20: a pick counts only for the turn it was made on, even when his next turn is up and the player is free.
 * The commissioner can pick for any team on the clock, managed or not (#1095), and while paused (S04.44).
 * Whether the player himself may be taken is whyCantPick.
 */
export function pickCounts(a: PickAttempt): "yes" | "tooLate" | "notHisTurn" {
  if (a.turnNow === null || a.madeForTurn < a.turnNow) return "tooLate";
  if (a.madeForTurn > a.turnNow) return "notHisTurn";
  if (a.by === "manager" && a.managersTeam !== a.teamUp) return "notHisTurn";
  if (a.by === "commissioner" && a.paused) return "yes";
  if (a.paused) silent("whether a manager can make his pick while the draft is paused");
  if (!a.clockStarted) silent("whether a pick can be made in the 10 seconds before the team's clock starts");
  if (a.by === "manager" && a.onAutoPick)
    silent("whether a manager on auto-pick can pick on his full clock without taking control back first");
  return "yes";
}

/** S04.20. The player he tried for stays in his queue. */
export function tooLateText(autoPickTook: string): string {
  return `Too late: auto-pick took ${autoPickTook} for you`;
}

// ---------------------------------------------------------------------------------------------------------
// Undo
// ---------------------------------------------------------------------------------------------------------

export type MadePick = {
  turn: number;
  team: string;
  by: "manager" | "auto" | "commissioner";
  madeAt: number;
  countedAsMissed: boolean; // it came from a missed pick
  thatPutHimOnAuto: boolean;
};

/**
 * 04 The draft room: his own pick, for 10 seconds, never an auto-pick or a commissioner's. The next clock waits for
 * those 10 seconds, so it is always the last pick. `pausedForMs` is time paused since he made it (#1091).
 */
export function managerCanUndo(last: MadePick | null, team: string, now: number, paused: boolean, pausedForMs = 0): boolean {
  if (!last || last.team !== team || last.by !== "manager") return false;
  if (paused) silent("whether a manager can use his frozen 10-second undo while the draft is paused");
  return now - last.madeAt - pausedForMs < UNDO_WINDOW_MS;
}

/** 04 The draft room gives a manager his undo but not the clock he goes back to. */
export function clockAfterManagersUndo(): never {
  return silent("how long a manager has to pick again after undoing his own pick");
}

/**
 * 04 The commissioner: the last pick only, again and again if he likes, paused or not (S04.44), with no confirm,
 * but never once the draft has ended (#1095).
 */
export function commissionerCanUndo(picksMade: number, draftEnded: boolean): boolean {
  return picksMade > 0 && !draftEnded;
}

/**
 * 04 The commissioner, S04.44: the pick put back gets a full clock at the pick time as it is now, starting at
 * once, or on resume if paused (null here). draftPicksAt must then be told putBackByUndo.
 */
export function clockAfterCommissionersUndo(now: number, pickMs: number, paused: boolean): { clockStartsAt: number; clockEndsAt: number } | null {
  return paused ? null : { clockStartsAt: now, clockEndsAt: now + pickMs };
}

/**
 * 04 The commissioner (#1095): undoing an auto-pick that came from a missed pick takes that miss off his count,
 * and takes him off auto-pick if that miss put him on it.
 */
export function controlAfterUndo(c: Control, undone: MadePick): Control {
  if (undone.by !== "auto") return c;
  if (undone.countedAsMissed) {
    if (c.missedPicks === 0) silent("undoing a missed pick after its count has gone back to 0 (control taken back, or a new manager)");
    const off = undone.thatPutHimOnAuto && c.auto === "byMissedPicks";
    return { ...c, missedPicks: c.missedPicks - 1, auto: off ? "off" : c.auto, autoPicksSinceOn: off ? 0 : c.autoPicksSinceOn };
  }
  return c.auto === "off" ? c : { ...c, autoPicksSinceOn: Math.max(0, c.autoPicksSinceOn - 1) };
}

// ---------------------------------------------------------------------------------------------------------
// Letters about who is up
// ---------------------------------------------------------------------------------------------------------

/** 04 The draft room (#1102), S04.14, S04.22: does the manager now up get "You're up next"? */
export function upNextLetter(
  after: "pick" | "commissionersUndo" | "commissionersPick" | "resume" | "restartAfterOutage",
  paused: boolean,
): { sent: boolean; withDeadline: boolean } {
  if (after === "resume" || after === "restartAfterOutage") return { sent: false, withDeadline: false };
  if (after === "commissionersUndo" && !paused)
    silent("whether a commissioner's undo in a running draft sends a fresh up-next letter");
  return { sent: true, withDeadline: !paused };
}

// ---------------------------------------------------------------------------------------------------------
// A draft mid-season, and what the draft holds up
// ---------------------------------------------------------------------------------------------------------

export type Gameweek = { gw: number; deadline: number; ticked: boolean };

const nextTicked = (gws: Gameweek[], test: (g: Gameweek) => boolean): Gameweek | undefined =>
  [...gws].sort((a, b) => a.gw - b.gw).find((g) => g.ticked && test(g));

/**
 * S04.12, 04 After the draft (#1097): the gameweek scoring starts in, worked out when the draft ends.
 * Not set: the next gameweek after the draft ends. Set to N: N, unless the draft was still running at N's
 * deadline, when it moves to the next one after the draft ends and the commissioner is told. Only ticked
 * gameweeks count, so an unticked N gives way to the next ticked one.
 */
export function scoringStartWhenDraftEnds(
  gws: Gameweek[],
  setTo: number | null,
  draftEndedAt: number,
): { gw: number; movedLetter: boolean } {
  const next = nextTicked(gws, (g) => g.deadline > draftEndedAt);
  if (!next) return silent("a draft that ends after the last ticked gameweek's deadline");
  if (setTo === null) return { gw: next.gw, movedLetter: false };
  const start = nextTicked(gws, (g) => g.gw >= setTo);
  if (!start) return silent("a scoring start set past the last ticked gameweek");
  return start.deadline > draftEndedAt ? { gw: start.gw, movedLetter: false } : { gw: next.gw, movedLetter: true };
}

/**
 * S04.12: it can be set to any ticked gameweek not begun, until the deadline of the one it is set to now. A
 * league with no start set that has already scored a gameweek can't set one.
 */
export function scoringStartCanBeSet(
  gws: Gameweek[],
  current: number | null,
  to: number,
  now: number,
  s: { alreadyScoredAGameweek: boolean; draftRunning: boolean },
): boolean {
  if (current === null && s.alreadyScoredAGameweek) return false;
  const passed = current !== null && (gws.find((g) => g.gw === current)?.deadline ?? Infinity) <= now;
  if (passed && s.draftRunning) silent("setting the scoring start by hand after its deadline has passed with the draft still running");
  if (passed) return false;
  return gws.some((g) => g.gw === to && g.ticked && g.deadline > now);
}

/** S04.12: gameweeks before the start score nothing and have no head-to-head; no start set, every ticked one scores. */
export function gameweekScores(g: Gameweek, scoringStart: number | null): boolean {
  return g.ticked && (scoringStart === null || g.gw >= scoringStart);
}

/** S09.15, S16.16: a deadline passed while the draft runs: no lineups from the auto team and no deadline letter. */
export function deadlineDuringDraft(draftRunning: boolean): { autoTeamSetsLineups: boolean; deadlineLetter: boolean } {
  return { autoTeamSetsLineups: !draftRunning, deadlineLetter: !draftRunning };
}

/**
 * What is open around the draft. Free agency, claims and drops, and trades with a player in them, wait until it
 * is over (S08.1, S08.7). Pick trades are open before it starts only (04 The picks). The commissioner's assign,
 * move and release are refused while it is live (#1090).
 */
export function whatIsOpen(draft: "toCome" | "live" | "over"): {
  freeAgencyAndClaims: boolean;
  playerTrades: boolean;
  pickTrades: boolean;
  commissionersMoves: boolean;
} {
  return {
    freeAgencyAndClaims: draft === "over",
    playerTrades: draft === "over",
    pickTrades: draft === "toCome",
    commissionersMoves: draft !== "live",
  };
}

/** 04 The picks, last bullet; S08.38: nobody signs an undrafted player until he is on waivers. */
export function undraftedPlayerGoesTo(setting: "waivers" | "freeAgents", putOnWaiversYet: boolean): "waivers" | "freeAgents" | "held" {
  if (setting === "freeAgents") return "freeAgents";
  return putOnWaiversYet ? "waivers" : "held";
}
