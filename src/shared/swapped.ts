/** A copy of `items` with the two places swapped: an item moved up or down a place, each change
 *  saved as the whole order. */
export function swapped<Item>(items: readonly Item[], from: number, to: number): Item[] {
  const moved = [...items];
  [moved[from], moved[to]] = [moved[to], moved[from]];
  return moved;
}
