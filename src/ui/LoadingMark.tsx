import { figureLoadingWords } from "../shared/words";

/** The muted "…" in a table's cell while its figure loads (spec/12 `S12.112`), never the dash, which
 *  says there is none. Hidden from screen readers, which would hear it once a cell; `className`
 *  gives it the room the figure will take, so nothing moves when that lands. */
export function LoadingMark({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden="true" className={`text-muted ${className}`}>
      {figureLoadingWords}
    </span>
  );
}
