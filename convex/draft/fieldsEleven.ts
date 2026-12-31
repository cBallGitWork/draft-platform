import { AREAS, cellKey, playsCell, type Area, type Cell } from "../lineup/pitch";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { alikeOf, maxFlow, playingKey, type Alike, type DraftPlayer, type Edge } from "./draftFlow";

// Every finished squad can also field eleven men in one of the league's formations (spec/04, The
// picks; Craig, 31 Dec 2026: "Yes, save and build"; S04.74). A pick that would leave too few picks
// to reach both that and the area minimums, together, fails here; legalPlayers.ts greys him out
// unless every pick would. Who plays a cell is ../lineup/pitch.ts's `playsCell`. Pure: no I/O.

type MinimumByArea = LeagueRules["squad"]["minimumByArea"];

/** How many more players the squad's `kinds` need to field eleven in the formation's `cells` and
 *  fill every area's minimum, together: a second keeper fills a minimum but no place in the
 *  eleven. A flow: each cell to a kind who plays it, and each kind to an area whose minimum it
 *  fills, so one player counts for both; each cell and minimum place left takes a new player, or
 *  one does a cell and a place where `pairs` says a player still undrafted can. How many are
 *  undrafted, and at which clubs, isn't counted here: legalPlayers.ts's `canFinish` counts that for
 *  the minimums. */
function shortOfEleven(kinds: readonly Alike[], cells: readonly Cell[], minimumByArea: MinimumByArea, pairs: (cell: Cell, area: Area) => boolean): number {
  const minimumOf = (area: Area) => minimumByArea?.[area] ?? 0;
  // Nodes: the source, the sink, each cell, each kind standing in a cell, each kind filling a
  // minimum, each area.
  const [source, sink] = [0, 1];
  const cellNode = (index: number) => 2 + index;
  const standsNode = (index: number) => 2 + cells.length + index;
  const fillsNode = (index: number) => 2 + cells.length + kinds.length + index;
  const areaNode = (area: Area) => 2 + cells.length + 2 * kinds.length + AREAS.indexOf(area);
  const edges: Edge[] = [
    ...cells.flatMap((cell, index): Edge[] => [
      [source, cellNode(index), 1],
      ...kinds.flatMap(({ player }, kind): Edge[] => (playsCell(player.positions, cell) ? [[cellNode(index), standsNode(kind), 1]] : [])),
      ...AREAS.flatMap((area): Edge[] => (minimumOf(area) > 0 && pairs(cell, area) ? [[cellNode(index), areaNode(area), 1]] : [])),
    ]),
    ...kinds.flatMap(({ player, count }, kind): Edge[] => [
      [standsNode(kind), sink, count],
      [source, fillsNode(kind), count],
      ...player.areas.map((area): Edge => [fillsNode(kind), areaNode(area), Infinity]),
    ]),
    ...AREAS.map((area): Edge => [areaNode(area), sink, minimumOf(area)]),
  ];
  const places = AREAS.reduce((total, area) => total + minimumOf(area), 0);
  return cells.length + places - maxFlow(2 + cells.length + 2 * kinds.length + AREAS.length, edges, source, sink).total;
}

/** Whether `squad`, picking a player, still has enough of its `picksAfter` him to field eleven in
 *  one of `formations` and fill `minimumByArea` together; always, with no formations (a classic
 *  league). Players with the same areas and positions are worked out once. */
export function fieldsEleven(
  squad: readonly DraftPlayer[],
  picksAfter: number,
  minimumByArea: MinimumByArea,
  undrafted: readonly DraftPlayer[],
  formations: readonly (readonly Cell[])[],
): (player: DraftPlayer) => boolean {
  const playing = [...alikeOf(undrafted, playingKey).values()];
  const pairing = new Map<string, boolean>();
  /** Whether a player still undrafted can stand in the cell and fill the area's minimum. */
  const pairs = (cell: Cell, area: Area): boolean => {
    const key = `${cellKey(cell)}:${area}`;
    let can = pairing.get(key);
    if (can === undefined) {
      can = playing.some(({ player }) => player.areas.includes(area) && playsCell(player.positions, cell));
      pairing.set(key, can);
    }
    return can;
  };
  /** The fewest more players these need for an eleven and the minimums, in their best formation. */
  const shortWith = (players: readonly DraftPlayer[]): number => {
    const kinds = [...alikeOf(players, playingKey).values()];
    return Math.min(...formations.map((cells) => shortOfEleven(kinds, cells, minimumByArea, pairs)));
  };
  if (formations.length === 0) return () => true;
  // A pick stands in one cell and fills one minimum place at most, so he cuts what the squad is
  // short by two at most: most picks are settled without a flow of their own.
  const shortNow = shortWith(squad);
  if (shortNow <= picksAfter) return () => true;
  if (shortNow - 2 > picksAfter) return () => false;
  const fields = new Map<string, boolean>();
  return (player) => {
    const key = playingKey(player);
    let can = fields.get(key);
    if (can === undefined) {
      can = shortWith([...squad, player]) <= picksAfter;
      fields.set(key, can);
    }
    return can;
  };
}
