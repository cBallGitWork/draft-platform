// Whom auto-pick takes (spec/04, Auto-pick and The queue and the ranking; #1094): the best player
// left in the team's queue; when the queue is out, the best in the admin's ranking; then every
// player the ranking leaves out, or every player while none is uploaded, by last season's points,
// high to low, players level on points A to Z by the name the site shows, and newcomers, not in
// last season's data, after them all, A to Z (Craig, 2 and 4 Nov 2026; 5 Nov 2026 in chat). It
// never takes from the do-not-draft list, unless every player it may legally take is on it: then
// it ignores the list for that pick only and takes the best of them by the same order (Craig,
// 5 Nov 2026 in chat). An injured man, the red cross, goes after every fit one unless he is in the
// queue (S04.46): the queue first, injured or not, then the fit, then the injured, so a team whose
// only legal picks are injured still gets one, and likewise inside the do-not-draft list. Pure: no
// I/O. Which players are free and legal is the caller's to check,
// walking this order (draftPicks.ts `autoPick`).

/** A player auto-pick may take: his id and the name the site shows. */
export interface AutoPickPlayer {
  playerId: number;
  name: string;
}

export interface AutoPickLists {
  /** The team's queue, by player id, first choice first. */
  queue: readonly number[];
  /** The team's do-not-draft list, by player id. */
  doNotDraft: readonly number[];
}

/** What the team's squad still needs (S04.75), by FPL code: those who `fill` a place it is short
 *  of, a striker or a centre-back it has none of among them (S04.78, draftLegal.ts), and the keepers
 *  who would be its `thirdKeepers`. */
export interface AutoPickNeeds {
  fill: ReadonlySet<number>;
  thirdKeepers: ReadonlySet<number>;
}

const NO_NEEDS: AutoPickNeeds = { fill: new Set(), thirdKeepers: new Set() };

/** `players` in the order auto-pick tries them for a team: everyone off its do-not-draft list,
 *  then everyone on it, each part queue first, then the admin's `rankedIds` (best first, or empty
 *  while none is uploaded), then by `points` last season and newcomers by name, with the `injured`
 *  outside the queue after the rest of their part, in that same order (S04.46). After the queue,
 *  those who fill a place the squad is short of go first in each part, and a third keeper outside
 *  the queue after everyone else, in that same order (S04.75). */
export function autoPickOrder(
  players: readonly AutoPickPlayer[],
  { queue, doNotDraft }: AutoPickLists,
  rankedIds: readonly number[],
  points: ReadonlyMap<number, number>,
  injured: readonly number[] = [],
  { fill, thirdKeepers }: AutoPickNeeds = NO_NEEDS,
): number[] {
  const byCode = new Map(players.map((player) => [player.playerId, player]));
  const ordered: number[] = [];
  const placed = new Set<number>();
  const place = (code: number) => {
    if (byCode.has(code) && !placed.has(code)) {
      placed.add(code);
      ordered.push(code);
    }
  };
  queue.forEach(place);
  rankedIds.forEach(place);
  fallbackRanking(players, points).forEach(place);
  const shunned = new Set(doNotDraft);
  const queued = new Set(queue);
  const passedOver = new Set(injured.filter((code) => !queued.has(code)));
  const lastOfAll = (code: number) => !queued.has(code) && thirdKeepers.has(code);
  /** The queue first, then those who fill a place short, then the rest. */
  const need = (code: number) => (queued.has(code) ? 0 : fill.has(code) ? 1 : 2);
  const part = (inList: boolean, hurt: boolean, last: boolean) =>
    ordered.filter((code) => shunned.has(code) === inList && passedOver.has(code) === hurt && lastOfAll(code) === last).sort((one, other) => need(one) - need(other));
  return [false, true].flatMap((last) => [...part(false, false, last), ...part(false, true, last), ...part(true, false, last), ...part(true, true, last)]);
}

/** The start of `autoPickOrder`'s order that last season's points can't change: its longest
 *  opening run of players in the queue or the admin's ranking. Points only order the players
 *  outside both, so this is the same for any `points`, and a pick found in it needs no points read
 *  (#4991). */
export function autoPickHead(players: readonly AutoPickPlayer[], lists: AutoPickLists, rankedIds: readonly number[], injured: readonly number[] = [], needs: AutoPickNeeds = NO_NEEDS): number[] {
  const listed = new Set([...lists.queue, ...rankedIds]);
  const order = autoPickOrder(players, lists, rankedIds, new Map(), injured, needs);
  const end = order.findIndex((code) => !listed.has(code));
  return end === -1 ? order : order.slice(0, end);
}

/** The ranking auto-pick falls back on, by player id: `players` by last season's points
 *  (stats/lastSeason.ts), high to low, level players A to Z by name, then newcomers, missing from
 *  `points`, A to Z. */
export function fallbackRanking(players: readonly AutoPickPlayer[], points: ReadonlyMap<number, number>): number[] {
  return [...players].sort((one, other) => byPoints(one, other, points)).map(({ playerId }) => playerId);
}

/** Last season's points high to low, level players A to Z by name, newcomers after all, A to Z. */
function byPoints(one: AutoPickPlayer, other: AutoPickPlayer, points: ReadonlyMap<number, number>): number {
  const [mine, theirs] = [points.get(one.playerId), points.get(other.playerId)];
  if (mine !== theirs) {
    if (mine === undefined) return 1;
    if (theirs === undefined) return -1;
    return theirs - mine;
  }
  return one.name.localeCompare(other.name);
}
