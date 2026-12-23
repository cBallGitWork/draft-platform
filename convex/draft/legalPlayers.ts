import { v, type Infer } from "convex/values";
import { AREAS, type Area } from "../lineup/pitch";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { areasShort } from "../squads/areaMinimums";

// Which players a team may draft (spec/04, The picks; #1088). A pick that would break the squad's
// rules is greyed out: a player whose club the team is already at the league's maximum for, and
// a player whose pick would leave too few picks to reach an area's minimum. So every finished
// squad is legal. A player who plays two areas fills one minimum, as areaMinimums.ts matches them.
// The players still undrafted count too: a player whose pick would leave no legal finish from them
// is greyed out, and if no legal finish exists at all, the squad-only checks apply (Craig, 5 Nov
// 2026, on #1088: "Yes, grey those out"). So do the other teams' minimums: a player whose pick would
// leave the teams, counted together, unable to meet them from who is left is greyed out, unless
// every pick would (Craig, 22 Dec 2026: "Stop Ann taking him"; S04.35). Pure: no I/O.

/** A player in a squad, or one who might be picked: his club's season-stable code and the areas
 *  he plays (../lineup/pitch.ts's `areasOf`). */
export interface DraftPlayer {
  clubCode: number;
  areas: readonly Area[];
}

type SquadRules = LeagueRules["squad"];

/** Players alike for the squad's rules, the same club and the same areas, and how many. */
interface Alike {
  player: DraftPlayer;
  count: number;
}

const alikeKey = ({ clubCode, areas }: DraftPlayer): string => `${clubCode}:${areas.join(",")}`;

/** The players grouped by club and areas. */
function alikeOf(players: readonly DraftPlayer[]): Map<string, Alike> {
  const groups = new Map<string, Alike>();
  for (const player of players) {
    const group = groups.get(alikeKey(player));
    if (group === undefined) groups.set(alikeKey(player), { player, count: 1 });
    else group.count += 1;
  }
  return groups;
}

/** How many more players the squad needs to fill every area's minimum: the places no one in it
 *  fills, each a player's to fill. */
function placesShort(squad: readonly DraftPlayer[], minimumByArea: SquadRules["minimumByArea"]): number {
  if (minimumByArea === null) return 0;
  return areasShort(
    squad.map(({ areas }) => areas),
    minimumByArea,
  ).reduce((total, { players, minimum }) => total + minimum - players, 0);
}

/** An edge of a flow: from, to, capacity. */
type Edge = [number, number, number];

/** The most that can flow from `source` to `sink` along `edges`, by shortest augmenting paths
 *  (Edmonds-Karp), and whether more could still flow from `source` to a node once it does. */
function maxFlow(nodes: number, edges: readonly Edge[], source: number, sink: number): { total: number; stillReaches: (node: number) => boolean } {
  const to: number[] = [];
  const room: number[] = [];
  const out: number[][] = Array.from({ length: nodes }, () => []);
  for (const [from, end, capacity] of edges) {
    out[from].push(to.length);
    to.push(end);
    room.push(capacity);
    out[end].push(to.length);
    to.push(from);
    room.push(0);
  }
  let total = 0;
  for (;;) {
    /** The edge each node was first reached by. */
    const reachedBy: (number | undefined)[] = new Array(nodes);
    const queue = [source];
    for (let at = 0; at < queue.length && reachedBy[sink] === undefined; at++) {
      for (const edge of out[queue[at]]) {
        const next = to[edge];
        if (room[edge] > 0 && next !== source && reachedBy[next] === undefined) {
          reachedBy[next] = edge;
          queue.push(next);
        }
      }
    }
    if (reachedBy[sink] === undefined) return { total, stillReaches: (node) => reachedBy[node] !== undefined };
    let most = Infinity;
    for (let node = sink; node !== source; node = to[reachedBy[node]! ^ 1]) most = Math.min(most, room[reachedBy[node]!]);
    for (let node = sink; node !== source; node = to[reachedBy[node]! ^ 1]) {
      room[reachedBy[node]!] -= most;
      room[reachedBy[node]! ^ 1] += most;
    }
    total += most;
  }
}

/** Whether `picks` more players from `left` can finish `squad` legally: within the club maximum,
 *  and with every area's minimum filled. The club maximum alone leaves enough to pick when the
 *  players left within it number `picks`; any fewer that fill the minimums can then be added to
 *  (the club maximum is a partition matroid). The fewest that fill them is a flow: picks to clubs,
 *  within the room each has, to the players left there, to the areas they play, joined by the
 *  squad's own players, to each area's minimum. */
function canFinish(squad: readonly DraftPlayer[], picks: number, left: readonly Alike[], { minimumByArea, maxPerClub }: SquadRules): boolean {
  const held = new Map<number, number>();
  for (const { clubCode } of squad) held.set(clubCode, (held.get(clubCode) ?? 0) + 1);
  const roomAt = (clubCode: number) => (maxPerClub === null ? Infinity : Math.max(0, maxPerClub - (held.get(clubCode) ?? 0)));
  const leftAt = new Map<number, number>();
  for (const { player, count } of left) leftAt.set(player.clubCode, (leftAt.get(player.clubCode) ?? 0) + count);
  const pickable = [...leftAt].reduce((total, [clubCode, count]) => total + Math.min(count, roomAt(clubCode)), 0);
  if (pickable < picks) return false;
  if (minimumByArea === null) return true;

  const clubs = [...leftAt.keys()];
  const squadAlike = [...alikeOf(squad).values()];
  // Nodes: the source, the picks, each club, each kind of player left, each kind in the squad, each
  // area, the sink.
  const [source, picksNode] = [0, 1];
  const clubNode = (index: number) => 2 + index;
  const leftNode = (index: number) => 2 + clubs.length + index;
  const squadNode = (index: number) => 2 + clubs.length + left.length + index;
  const areaNode = (area: Area) => 2 + clubs.length + left.length + squadAlike.length + AREAS.indexOf(area);
  const sink = 2 + clubs.length + left.length + squadAlike.length + AREAS.length;
  const edges: Edge[] = [
    [source, picksNode, picks],
    ...clubs.map((clubCode, index): Edge => [picksNode, clubNode(index), roomAt(clubCode)]),
    ...left.flatMap(({ player, count }, index): Edge[] => [
      [clubNode(clubs.indexOf(player.clubCode)), leftNode(index), count],
      ...player.areas.map((area): Edge => [leftNode(index), areaNode(area), Infinity]),
    ]),
    ...squadAlike.flatMap(({ player, count }, index): Edge[] => [
      [source, squadNode(index), count],
      ...player.areas.map((area): Edge => [squadNode(index), areaNode(area), Infinity]),
    ]),
    ...AREAS.map((area): Edge => [areaNode(area), sink, minimumByArea[area]]),
  ];
  return maxFlow(sink + 1, edges, source, sink).total === placesIn(minimumByArea);
}

/** How many places a squad's area minimums hold. */
const placesIn = (minimumByArea: Record<Area, number>): number => AREAS.reduce((total, area) => total + minimumByArea[area], 0);

/** The kinds of player in `left`, by their key, that can lose one and still leave enough to fill
 *  every one of `squads`' area minimums together, once the first of them has picked a player of
 *  `pickedAreas`; none when what is left can't fill them anyway. A flow: the players left to the
 *  teams, within the room each team has at their club, to the areas they play, joined by each team's
 *  own players, to its minimums. A kind can lose one when the flow doesn't use them all, or can go
 *  round it. A team's room is counted for each kind alone, so one needing two kinds from a club it
 *  has one place at still looks able to finish. */
function spareKinds(
  squads: readonly (readonly DraftPlayer[])[],
  pickedAreas: readonly Area[],
  left: ReadonlyMap<string, Alike>,
  minimumByArea: Record<Area, number>,
  maxPerClub: number | null,
): Set<string> {
  const [source, sink] = [0, 1];
  const nodes = new Map<string, number>();
  const nodeOf = (name: string): number => {
    const node = nodes.get(name) ?? nodes.size + 2;
    nodes.set(name, node);
    return node;
  };
  const edges: Edge[] = [...left].map(([kind, { count }]) => [source, nodeOf(kind), count]);
  for (const [team, squad] of squads.entries()) {
    // The team's players who play the same areas are one node, its own and those it could pick.
    const playing = new Map<string, number>();
    const playingNode = (areas: readonly Area[]): number => {
      const key = areas.join(",");
      const node = playing.get(key) ?? nodeOf(`${team} playing ${key}`);
      if (!playing.has(key)) for (const area of areas) edges.push([node, nodeOf(`${team} at ${area}`), Infinity]);
      playing.set(key, node);
      return node;
    };
    if (team === 0) edges.push([source, playingNode(pickedAreas), 1]);
    const held = new Map<number, number>();
    for (const { player, count } of alikeOf(squad).values()) {
      edges.push([source, playingNode(player.areas), count]);
      held.set(player.clubCode, (held.get(player.clubCode) ?? 0) + count);
    }
    for (const [kind, { player }] of left) {
      const room = maxPerClub === null ? Infinity : maxPerClub - (held.get(player.clubCode) ?? 0);
      if (room > 0) edges.push([nodeOf(kind), playingNode(player.areas), room]);
    }
    for (const area of AREAS) edges.push([nodeOf(`${team} at ${area}`), sink, minimumByArea[area]]);
  }
  const { total, stillReaches } = maxFlow(nodes.size + 2, edges, source, sink);
  if (total < squads.length * placesIn(minimumByArea)) return new Set();
  return new Set([...left.keys()].filter((kind) => stillReaches(nodeOf(kind))));
}

/** Why a team may not pick a player: its squad has no picks left, it is at the league's maximum
 *  for his club, his pick would leave too few picks to reach an area's minimum, it would leave no
 *  legal finish from the players still undrafted, or it would leave another team unable to reach its
 *  minimums from them. The draft room's list says which. */
export const notLegal = v.union(v.literal("squadFull"), v.literal("clubFull"), v.literal("areasShort"), v.literal("noFinish"), v.literal("othersShort"));
export type NotLegal = Infer<typeof notLegal>;

/** Why the team holding `squad`, with `picksLeft` picks still to make counting this one, may not
 *  pick a player, under the league's squad rules, from the players still `undrafted` and with what
 *  the `others`, the other teams' squads, still need; null when it may. */
export function whyNotLegal(
  squad: readonly DraftPlayer[],
  picksLeft: number,
  rules: SquadRules,
  undrafted: readonly DraftPlayer[],
  others: readonly (readonly DraftPlayer[])[] = [],
): (player: DraftPlayer) => NotLegal | null {
  const { minimumByArea, maxPerClub } = rules;
  /** Why the checks on the team's squad alone refuse him, or null when they don't. */
  const whyBySquad = (player: DraftPlayer): NotLegal | null => {
    if (picksLeft < 1) return "squadFull";
    if (maxPerClub !== null && squad.filter(({ clubCode }) => clubCode === player.clubCode).length >= maxPerClub) return "clubFull";
    return placesShort([...squad, player], minimumByArea) <= picksLeft - 1 ? null : "areasShort";
  };
  const bySquad = (player: DraftPlayer) => whyBySquad(player) === null;

  const left = alikeOf(undrafted);
  const finishing = new Map<string, boolean>();
  /** Whether picking the player leaves a legal finish from the players undrafted after him. */
  const finishes = (player: DraftPlayer): boolean => {
    const key = alikeKey(player);
    let can = finishing.get(key);
    if (can === undefined) {
      const after = [...left.entries()].map(([groupKey, group]) => (groupKey === key ? { ...group, count: group.count - 1 } : group));
      can = canFinish([...squad, player], picksLeft - 1, after, rules);
      finishing.set(key, can);
    }
    return can;
  };
  const spare = new Map<string, Set<string>>();
  /** The kinds that can lose one once the team has a player of `areas` more, one flow for each. */
  const spareWith = (areas: readonly Area[], minimums: Record<Area, number>): Set<string> => {
    const kinds = spare.get(areas.join(",")) ?? spareKinds([squad, ...others], areas, left, minimums, maxPerClub);
    spare.set(areas.join(","), kinds);
    return kinds;
  };
  /** Whether picking the player leaves every team able to meet its minimums, counted together. */
  const leavesEnough = (player: DraftPlayer): boolean => {
    const kind = alikeKey(player);
    if (minimumByArea === null || others.length === 0 || !left.has(kind)) return true;
    // Most can be spared whatever he fills, so his own part is worked out only for the few who can't.
    // The room he takes at his club is `finishes`' to check.
    return spareWith([], minimumByArea).has(kind) || spareWith(player.areas, minimumByArea).has(kind);
  };
  let anyFinish: boolean | undefined;
  let anyLeavesEnough: boolean | undefined;

  return (player) => {
    const bySquadAlone = whyBySquad(player);
    if (bySquadAlone !== null) return bySquadAlone;
    if (!finishes(player)) {
      anyFinish ??= [...left.values()].some((group) => bySquad(group.player) && finishes(group.player));
      return anyFinish ? "noFinish" : null;
    }
    if (leavesEnough(player)) return null;
    anyLeavesEnough ??= [...left.values()].some((group) => bySquad(group.player) && finishes(group.player) && leavesEnough(group.player));
    return anyLeavesEnough ? "othersShort" : null;
  };
}
