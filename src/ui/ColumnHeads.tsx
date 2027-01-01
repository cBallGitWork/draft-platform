// The head row of every data table: each column has a short and a long word (Craig, 31 Oct 2026:
// "Colums should all have a long and short version"; plate.md, Colour roles: the head band).

import { ascendingGlyph, columnHeadName, descendingGlyph, sortByLabel } from "../shared/controls/words";
import { ShortFor } from "./ShortFor";

/** A column's cells left off a phone, which has no room for them (#424). */
export const DESK_ONLY_CELL = "hidden sm:table-cell";

/** A data table's cell classes: words on the left, figures on the right, the first and last in line
 *  with the plate's title over them (every approved picture), and the desk-only columns
 *  hidden on a phone. A head and the cells under it share them. */
export const cellClassOf = (left: boolean, deskOnly = false) =>
  `px-2 align-middle first:pl-3 last:pr-3 ${left ? "text-left" : "text-right"}${deskOnly ? ` ${DESK_ONLY_CELL}` : ""}`;

/** A column pinned at a side of a table that slides sideways on a phone, the rest sliding under it
 *  (#4520): its head on the head band, its cells on a solid ground (styles.css, `pinned-cell`). A
 *  row that is tinted names its tint in `--pinned-row` (`ROW_TINT`), so its pinned cell keeps it.
 *  Each takes its side's offset, such as `right-0`. */
export const PINNED = { head: "sticky z-1 bg-head", cell: "pinned-cell" } as const;

/** A row's tint as its pinned cell lays it over its solid ground: a lit row, a picked one lit, and a
 *  picked one in the picked tint, whose item is open beside the list. */
export const ROW_TINT = {
  lit: "[--pinned-row:var(--color-row-lit)]",
  current: "aria-current:[--pinned-row:var(--color-row-lit)]",
  picked: "aria-current:[--pinned-row:var(--color-row-picked)]",
} as const;

/** The column sorted by, picked out down the table (Scouting's approved pictures): its head a shade
 *  lighter, and its cells lit. */
export const SORTED = { head: "bg-soft", cell: "bg-row-lit" } as const;

/** A column's head words: the short one is shown, the long one is its tooltip, and both are its
 *  accessible name (columnHeadName). */
export type ColumnWords = { short: string; long: string };

/** How a sortable table is sorted: the column sorted by, which way, the columns a head press can
 *  sort by, and what a press does. */
type ColumnSort<Column extends string, Sortable extends Column> = {
  by: Column;
  descending: boolean;
  sortable: readonly Sortable[];
  sortBy: (column: Sortable) => void;
};

/** A data table's head row: one column head per shown column, in order, each showing its short word
 *  and named by both (columnHeadName). `shown` defaults to every column; `classOf` gives each head
 *  its cell classes, so a head lines up with the cells under it. An `unseen` column's head draws nothing,
 *  such as the stat column between two clubs, and a `clubs` column's is a club's code, which a tap
 *  names too (S12.113). With `sort`, a sortable column's head is a button,
 *  and the column sorted by says which way, as its mark does too where the table has one order
 *  only (`sortable` empty: the Draft tab's squads). */
export function ColumnHeads<Column extends string, Sortable extends Column = Column>({
  columns,
  shown = Object.keys(columns) as Column[],
  classOf,
  unseen = [],
  clubs = [],
  sort,
}: {
  columns: Record<Column, ColumnWords>;
  shown?: readonly Column[];
  classOf: (column: Column) => string;
  unseen?: readonly NoInfer<Column>[];
  clubs?: readonly NoInfer<Column>[];
  sort?: ColumnSort<Column, Sortable>;
}) {
  return (
    <thead className="bg-head text-ground">
      <tr className="lg:h-head">
        {shown.map((column) => {
          const words = columns[column];
          const { short, long } = words;
          const name = columnHeadName(words);
          const sortable = sort?.sortable.find((each) => each === column);
          const press = sort === undefined || sortable === undefined ? undefined : () => sort.sortBy(sortable);
          const sorted = sort !== undefined && sort.by === column;
          return (
            <th
              key={column}
              scope="col"
              title={long}
              aria-label={name}
              aria-sort={sorted ? (sort.descending ? "descending" : "ascending") : undefined}
              className={classOf(column)}
            >
              {unseen.includes(column) ? (
                <span className="sr-only">{short}</span>
              ) : press === undefined ? (
                <>
                  {clubs.includes(column) ? <ShortFor short={short} long={long} /> : short}
                  {sorted && <span aria-hidden="true"> {sort.descending ? descendingGlyph : ascendingGlyph}</span>}
                </>
              ) : (
                // The tap size wide, its word kept to its column's side over the figures (#817).
                <button type="button" aria-label={sortByLabel(name)} onClick={press} className={`min-h-tap min-w-tap font-bold text-align-inherit lg:min-h-head lg:min-w-0`}>
                  {short}
                  {sorted && <span aria-hidden="true"> {sort.descending ? descendingGlyph : ascendingGlyph}</span>}
                </button>
              )}
            </th>
          );
        })}
      </tr>
    </thead>
  );
}
