// The one "can these fill those" matcher (#1575): the first lineup's shapes (lineup/firstLineup.ts),
// the squad's area minimums (squads/areaMinimums.ts) and the Tactics screen's best fit and Quick
// Pick (src/myTeam/tactics/reshape.ts, quickPick.ts), which weighs its pairs too (`mostValue`). No
// imports: the browser loads it too.

/** How a left looks through its candidates. `inOrder` (Kuhn's): each candidate in turn, taken if
 *  open or if its holder can move elsewhere. `openFirst`: the first open candidate if any, and only
 *  then each held one in turn, so a left placed earlier moves only when it must. `fewestMoves`:
 *  as `openFirst`, but where it must move others it moves the fewest (the shortest chain, found
 *  breadth first, each left's candidates in its order), so no one moves who needn't (#4204). */
export type TieBreak = "inOrder" | "openFirst" | "fewestMoves";

/** Each left matched to one of its candidates, no candidate twice, as many matched as can be
 *  (augmenting paths). Lefts are placed in the order given and one placed earlier may move to
 *  another of its candidates, never out of the match, so the earlier in `lefts`, the surer of a
 *  place. `candidatesOf` lists a left's candidates, the one it would rather first; `keyOf` tells
 *  two candidates apart. A left with none is left out of the map. */
export function matched<Left, Right, Key>(
  lefts: readonly Left[],
  candidatesOf: (left: Left) => readonly Right[],
  keyOf: (right: Right) => Key,
  tieBreak: TieBreak = "inOrder",
): Map<Left, Right> {
  const holder = new Map<Key, Left>();
  const matchOf = new Map<Left, Right>();
  const take = (left: Left, right: Right) => {
    holder.set(keyOf(right), left);
    matchOf.set(left, right);
  };
  const place = (left: Left, seen: Set<Key>): boolean => {
    const candidates = candidatesOf(left);
    if (tieBreak === "openFirst") {
      const open = candidates.find((right) => !holder.has(keyOf(right)));
      if (open !== undefined) {
        take(left, open);
        return true;
      }
    }
    return candidates.some((right) => {
      const key = keyOf(right);
      if (seen.has(key)) return false;
      seen.add(key);
      const held = holder.get(key);
      if (held !== undefined && !place(held, seen)) return false;
      take(left, right);
      return true;
    });
  };
  /** The left placed by the shortest chain of moves to an open candidate, if there is one. */
  type Move = { mover: Left; from?: Key };
  const placeByFewest = (left: Left): void => {
    const reached = new Map<Key, Move & { right: Right }>();
    for (let movers: Move[] = [{ mover: left }]; movers.length > 0; ) {
      const next: Move[] = [];
      for (const { mover, from } of movers) {
        for (const right of candidatesOf(mover)) {
          const key = keyOf(right);
          if (reached.has(key)) continue;
          reached.set(key, { right, mover, from });
          const held = holder.get(key);
          if (held !== undefined) {
            next.push({ mover: held, from: key });
            continue;
          }
          // Each mover along the chain takes the candidate reached through him.
          for (let step: Key | undefined = key; step !== undefined; ) {
            const link: Move & { right: Right } = reached.get(step)!;
            take(link.mover, link.right);
            step = link.from;
          }
          return;
        }
      }
      movers = next;
    }
  };
  for (const left of lefts) {
    if (tieBreak === "fewestMoves") placeByFewest(left);
    else place(left, new Set());
  }
  return matchOf;
}

/** The most the pairs of one matching can be worth together, no left or right in two of them.
 *  `valueOf` is a pair's worth, over 0, or null where the two can't pair. Each round adds the
 *  pair, moving those already made where it must, that gains the most, until none gains. */
export function mostValue<Left, Right>(lefts: readonly Left[], rights: readonly Right[], valueOf: (left: Left, right: Right) => number | null): number {
  return mostValuePairs(lefts, rights, valueOf).total;
}

/** `mostValue`'s matching itself: its worth, and each left with the right it took (the draft
 *  report's best eleven, draft/draftReport.ts, needs who stands where). */
export function mostValuePairs<Left, Right>(
  lefts: readonly Left[],
  rights: readonly Right[],
  valueOf: (left: Left, right: Right) => number | null,
): { total: number; pairs: [Left, Right][] } {
  const values = lefts.map((left) => rights.map((right) => valueOf(left, right)));
  const rightOf: (number | undefined)[] = lefts.map(() => undefined);
  const leftOf: (number | undefined)[] = rights.map(() => undefined);
  let total = 0;
  for (;;) {
    // What each left is worth to a chain that reaches it, and each right with the left it came from.
    const leftGain = lefts.map((_, left) => (rightOf[left] === undefined ? 0 : -Infinity));
    const rightGain = rights.map(() => -Infinity);
    const cameFrom = rights.map(() => -1);
    for (let changed = true; changed; ) {
      changed = false;
      values.forEach((row, left) =>
        row.forEach((value, right) => {
          if (value === null || rightOf[left] === right || leftGain[left] + value <= rightGain[right]) return;
          rightGain[right] = leftGain[left] + value;
          cameFrom[right] = left;
          const holder = leftOf[right];
          if (holder !== undefined) leftGain[holder] = rightGain[right] - values[holder][right]!;
          changed = true;
        }),
      );
    }
    const gains = rightGain.map((gain, right) => (leftOf[right] === undefined ? gain : -Infinity));
    const most = Math.max(0, ...gains);
    if (most === 0) {
      const pairs = lefts.flatMap((left, index): [Left, Right][] => (rightOf[index] === undefined ? [] : [[left, rights[rightOf[index]]]]));
      return { total, pairs };
    }
    total += most;
    for (let right: number | undefined = gains.indexOf(most); right !== undefined; ) {
      const left: number = cameFrom[right];
      const before: number | undefined = rightOf[left];
      rightOf[left] = right;
      leftOf[right] = left;
      right = before;
    }
  }
}
