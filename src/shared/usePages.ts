import { useState } from "react";

/** One page of a list held whole in the browser: its rows, which of them it shows (from 1), and how
 *  many the pages either side hold. */
export type Paged<Row> = {
  rows: readonly Row[];
  page: number;
  first: number;
  last: number;
  total: number;
  /** How many rows the page before holds, and the page after: 0 with none. */
  before: number;
  after: number;
  turnTo: (page: number) => void;
};

/** `rows` a page of `size` at a time, asking the server nothing as a page turns. `key` says which
 *  list this is (its filters and sort): a new one opens on its first page, while rows that change
 *  under the same key keep the page, or the last there is once it has gone. It opens on `opening`,
 *  the page it was left at when the manager comes Back to it (keptView.tsx). */
export function usePages<Row>(rows: readonly Row[], size: number, key: string, opening = 0): Paged<Row> {
  const [turned, setTurned] = useState({ key, page: opening });
  const lastPage = Math.max(0, Math.ceil(rows.length / size) - 1);
  const page = turned.key === key ? Math.min(turned.page, lastPage) : 0;
  const start = page * size;
  const shown = rows.slice(start, start + size);
  const end = start + shown.length;
  return {
    rows: shown,
    page,
    first: rows.length === 0 ? 0 : start + 1,
    last: end,
    total: rows.length,
    before: Math.min(size, start),
    after: Math.min(size, rows.length - end),
    turnTo: (to) => setTurned({ key, page: to }),
  };
}
