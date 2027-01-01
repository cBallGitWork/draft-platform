import { AREAS, cellKey, playsCell, playsOwnPosition, positionOfSlot, SLOT_POSITIONS, type Area, type Cell, type SlotPosition } from "../lineup/pitch";
import type { Position } from "../positions/positionTables";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { mostValuePairs } from "../shared/matching";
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
 *  one does a cell and a place where `pairs` says players still undrafted can. Which clubs they are
 *  at isn't counted here: legalPlayers.ts's `canFinish` counts that for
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
 *  league). One player is counted on to do two jobs only while at least `teams` undrafted can, so the
 *  only man who plays both, soon another team's, never leaves a squad a man short. Players with the
 *  same areas and positions are worked out once. */
export function fieldsEleven(
  squad: readonly DraftPlayer[],
  picksAfter: number,
  minimumByArea: MinimumByArea,
  undrafted: readonly DraftPlayer[],
  formations: readonly (readonly Cell[])[],
  teams = 1,
): (player: DraftPlayer) => boolean {
  if (formations.length === 0) return () => true;
  const shortWith = shortOf(minimumByArea, undrafted, formations, teams);
  // A pick stands in one cell and fills one minimum place at most, so he cuts what the squad is
  // short by two at most: most picks are settled without a flow of their own.
  const shortNow = shortWith(squad);
  if (shortNow <= picksAfter) return () => true;
  if (shortNow - 2 > picksAfter) return () => false;
  return byPlaying((player) => shortWith([...squad, player]) <= picksAfter);
}

/** Whether a player fills a place `squad` is still short of (S04.75): with him it needs fewer more
 *  for an eleven in one of `formations` and `minimumByArea` together, or for the minimums alone
 *  with no formations (a classic league, with none either, has no place short). */
export function fillsShort(
  squad: readonly DraftPlayer[],
  minimumByArea: MinimumByArea,
  undrafted: readonly DraftPlayer[],
  formations: readonly (readonly Cell[])[],
): (player: DraftPlayer) => boolean {
  const shortWith = shortOf(minimumByArea, undrafted, formations);
  const shortNow = shortWith(squad);
  if (shortNow === 0) return () => false;
  return byPlaying((player) => shortWith([...squad, player]) < shortNow);
}

/** The positions `squad` lacks to field eleven, and how many of each, back to front, in the one of
 *  `formations` it is nearest to filling, the first on a tie (S04.76): the cells no one can stand
 *  in once as many as can are placed, and of those ways, the one with the most in their own
 *  position (S04.82, as the first line-up, S05.89), so a centre-back takes a centre-back's slot
 *  before a full-back's. None once it can field eleven, or with no formations (a classic league). */
export function positionsShort(squad: readonly { positions: readonly Position[] }[], formations: readonly (readonly Cell[])[]): { position: SlotPosition; count: number }[] {
  let open: readonly Cell[] = [];
  for (const [index, cells] of formations.entries()) {
    // Each pair placed is worth more than every own position together, so the most are placed first.
    const placedWorth = cells.length + 1;
    const worth = (player: { positions: readonly Position[] }, cell: Cell) =>
      playsCell(player.positions, cell) ? placedWorth + (playsOwnPosition(player.positions, cell) ? 1 : 0) : null;
    const placed = new Set(mostValuePairs(squad, cells, worth).pairs.map(([, cell]) => cellKey(cell)));
    const left = cells.filter((cell) => !placed.has(cellKey(cell)));
    if (index === 0 || left.length < open.length) open = left;
  }
  const short = open.map(positionOfSlot);
  return SLOT_POSITIONS.flatMap((position) => {
    const count = short.filter((each) => each === position).length;
    return count > 0 ? [{ position, count }] : [];
  });
}

/** The fewest more players a squad needs for an eleven and `minimumByArea` together, in its best
 *  of `formations`; for the minimums alone with none. Whether enough still undrafted, `atLeast`, can
 *  stand in a cell and fill an area's minimum is worked out once for each pair. */
function shortOf(minimumByArea: MinimumByArea, undrafted: readonly DraftPlayer[], formations: readonly (readonly Cell[])[], atLeast = 1): (players: readonly DraftPlayer[]) => number {
  const playing = [...alikeOf(undrafted, playingKey).values()];
  const pairing = new Map<string, boolean>();
  const pairs = (cell: Cell, area: Area): boolean => {
    const key = `${cellKey(cell)}:${area}`;
    let can = pairing.get(key);
    if (can === undefined) {
      const both = playing.filter(({ player }) => player.areas.includes(area) && playsCell(player.positions, cell));
      can = both.reduce((total, { count }) => total + count, 0) >= atLeast;
      pairing.set(key, can);
    }
    return can;
  };
  const shapes = formations.length === 0 ? [[]] : formations;
  return (players) => {
    const kinds = [...alikeOf(players, playingKey).values()];
    return Math.min(...shapes.map((cells) => shortOfEleven(kinds, cells, minimumByArea, pairs)));
  };
}

/** `check`, worked out once for players with the same areas and positions. */
function byPlaying(check: (player: DraftPlayer) => boolean): (player: DraftPlayer) => boolean {
  const known = new Map<string, boolean>();
  return (player) => {
    const key = playingKey(player);
    let can = known.get(key);
    if (can === undefined) {
      can = check(player);
      known.set(key, can);
    }
    return can;
  };
}
