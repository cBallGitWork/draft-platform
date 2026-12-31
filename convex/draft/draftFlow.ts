import type { Area } from "../lineup/pitch";
import type { Position } from "../positions/positionTables";

// What the draft's legal-pick checks share (legalPlayers.ts, fieldsEleven.ts): a player as they
// see him, players alike grouped so each kind is worked out once, and the flow they count with.
// Pure: no I/O.

/** A player in a squad, or one who might be picked: his club's season-stable code, the areas
 *  whose minimums he fills (../squads/areaMinimums.ts's `minimumAreas`) and the positions he
 *  stands in the pitch's cells by (../lineup/pitch.ts's `playsCell`). */
export interface DraftPlayer {
  clubCode: number;
  areas: readonly Area[];
  positions: readonly Position[];
}

/** Players alike for a check, and how many. */
export interface Alike {
  player: DraftPlayer;
  count: number;
}

/** Players alike for the squad's rules: the same club and the same areas. */
export const alikeKey = ({ clubCode, areas }: DraftPlayer): string => `${clubCode}:${areas.join(",")}`;

/** Players alike for the eleven: the same areas and the same positions, whatever their club. */
export const playingKey = ({ areas, positions }: DraftPlayer): string => `${areas.join(",")}:${positions.join(",")}`;

/** Players alike for every check: the same club, areas and positions. */
export const wholeKey = (player: DraftPlayer): string => `${alikeKey(player)}:${playingKey(player)}`;

/** The players grouped by `keyOf`: club and areas unless it says otherwise. */
export function alikeOf(players: readonly DraftPlayer[], keyOf: (player: DraftPlayer) => string = alikeKey): Map<string, Alike> {
  const groups = new Map<string, Alike>();
  for (const player of players) {
    const group = groups.get(keyOf(player));
    if (group === undefined) groups.set(keyOf(player), { player, count: 1 });
    else group.count += 1;
  }
  return groups;
}

/** An edge of a flow: from, to, capacity. */
export type Edge = [number, number, number];

/** The most that can flow from `source` to `sink` along `edges`, by shortest augmenting paths
 *  (Edmonds-Karp), and whether more could still flow from `source` to a node once it does. */
export function maxFlow(nodes: number, edges: readonly Edge[], source: number, sink: number): { total: number; stillReaches: (node: number) => boolean } {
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
