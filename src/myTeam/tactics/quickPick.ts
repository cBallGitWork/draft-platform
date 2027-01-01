// Quick Pick (spec/05, Moving players; #849): the current shape filled with the best eleven by stars.
// Pure, beside ./lineupEdits.ts, whose moves it makes; the save judges it as any other move.
// Craig's answers of 6 Nov 2026 on #849: an out player is never picked while a fit one can stand in
// that slot, and a doubtful one is picked on his stars; "?" and "—" rank below any starred player;
// a tie keeps whoever is already starting, then goes by bench order. One with no recent minutes is
// picked as an out one is (Craig, 24 Dec 2026, on #3794). A man's own position comes before stars
// (Craig, 27 Dec 2026: "Yes, own position").

import { byPitchOrder, isOutOfPosition, mayStand, playsCell, playsOwnPosition, type Cell } from "../../../convex/lineup/pitch";
import { rolesFor } from "../../../convex/lineup/roles";
import { bestRoleIn, droppedStarter, starsIn } from "../../../convex/shared/bestRole";
import { isOut, onStandingCells, standingIn, startersInOrder, type EditedLineup, type SquadMember, type Starter } from "./lineupEdits";
import { mostValue } from "../../../convex/shared/matching";

/** What Quick Pick reads of each squad player. */
export type PickedFrom = Pick<SquadMember, "playerCode" | "positions" | "stars" | "availability" | "unheld" | "gone" | "notPlaying">;

/** Below any star. */
const NO_STARS = -1;

/** His stars in the cell, on the role he has the most for there; "?" and "—" below any star, as is a
 *  man out of position, who has no role there. */
function starsThere(member: PickedFrom, cell: Cell, shape: readonly Cell[]): number {
  if (isOutOfPosition(member.positions, cell)) return NO_STARS;
  const stars = starsIn(cell, bestRoleIn(cell, rolesFor(cell, shape, member.positions), member.stars).key, member.stars);
  return typeof stars === "number" ? stars : NO_STARS;
}

/** What a man in a cell is worth to the eleven, each step outweighing all below it over a whole
 *  side: a slot filled, then by a man who plays it, so nobody stands out of position but in a slot
 *  otherwise empty (`S05.103`), then one who is fit, then one in his own position (`S05.89`). */
const FILLED = 1_000_000;
const PLAYS_IT = 10_000;
const FIT = 100;
const OWN_POSITION = 1;

/** His worth in the cell before stars are weighed; null where he can't stand. */
const worthIn = (cell: Cell, member: PickedFrom): number | null =>
  mayStand(member.positions, cell)
    ? FILLED + (playsCell(member.positions, cell) ? PLAYS_IT : 0) + (isOut(member) ? 0 : FIT) + (playsOwnPosition(member.positions, cell) ? OWN_POSITION : 0)
    : null;

/** The lineup with the shape's cells filled by the best eleven by stars (spec/05): the best player
 *  and slot first, each pick only where the whole side still fills as many slots, with as many men
 *  who play theirs, as many fit and as many in their own positions, as it can, each landing on his best-star role there. A starter kept in his own cell keeps his role. Starters left out go to the
 *  front of the bench, back to front, then the bench as it was; a cell nobody can fill stays empty.
 *  The classic formation and instructions stay, as the shape does. */
export function quickPick(draft: EditedLineup, shape: readonly Cell[], squad: readonly PickedFrom[]): EditedLineup {
  const benchIndex = (playerCode: number) => draft.bench.indexOf(playerCode);
  const starting = new Set(draft.starters.map(({ playerCode }) => playerCode));
  // A tie keeps whoever is already starting, his own cell first, then goes by bench order.
  const keeps = (member: PickedFrom, cell: Cell) =>
    standingIn(draft, cell)?.playerCode === member.playerCode ? -1 : starting.has(member.playerCode) ? 0 : 1 + benchIndex(member.playerCode);
  const named = squad.filter(({ playerCode }) => starting.has(playerCode) || benchIndex(playerCode) !== -1);

  let cells = shape.toSorted(byPitchOrder);
  let players = named;
  const picked: Starter[] = [];
  let worthLeft = mostValue(cells, players, worthIn);
  while (worthLeft > 0) {
    const pairs = cells
      .flatMap((cell) => players.filter((member) => mayStand(member.positions, cell)).map((member) => ({ cell, member })))
      .toSorted(
        (one, other) =>
          Number(isOut(one.member)) - Number(isOut(other.member)) ||
          starsThere(other.member, other.cell, shape) - starsThere(one.member, one.cell, shape) ||
          keeps(one.member, one.cell) - keeps(other.member, other.cell) ||
          byPitchOrder(one.cell, other.cell),
      );
    const { cell, member } = pairs.find(({ cell, member }) =>
      mostValue(cells.filter((each) => each !== cell), players.filter((each) => each !== member), worthIn) === worthLeft - worthIn(cell, member)!,
    )!;
    const held = standingIn(draft, cell);
    picked.push(held?.playerCode === member.playerCode ? held : droppedStarter(member.playerCode, cell, shape, member.stars, member.positions));
    cells = cells.filter((each) => each !== cell);
    players = players.filter((each) => each !== member);
    worthLeft -= worthIn(cell, member)!;
  }
  const inEleven = new Set(picked.map(({ playerCode }) => playerCode));
  const leftOut = startersInOrder(draft).map(({ playerCode }) => playerCode).filter((code) => !inEleven.has(code));
  const memberOf = (playerCode: number) => named.find((member) => member.playerCode === playerCode);
  const starters = onStandingCells(picked, (code) => memberOf(code)?.stars ?? [], (code) => memberOf(code)?.positions ?? []);
  return { ...draft, starters, vacated: cells.length > 0 ? cells : undefined, bench: [...leftOut, ...draft.bench.filter((code) => !inEleven.has(code))] };
}

/** Who starts in `after` and not in `before`, who the other way round, and whether anyone starting
 *  in both stands in another cell, for the line Best XI leaves (spec/05 `S05.77`). */
export function changesIn(before: EditedLineup, after: EditedLineup) {
  const codesIn = (lineup: EditedLineup) => startersInOrder(lineup).map(({ playerCode }) => playerCode);
  const [were, are] = [codesIn(before), codesIn(after)];
  return {
    cameIn: are.filter((code) => !were.includes(code)),
    droppedOut: were.filter((code) => !are.includes(code)),
    moved: after.starters.some((starter) => were.includes(starter.playerCode) && standingIn(before, starter)?.playerCode !== starter.playerCode),
  };
}
