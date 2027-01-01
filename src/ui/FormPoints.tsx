import { LoadingMark } from "./LoadingMark";
import { figureOrNone } from "../shared/words";

/** The room five plates take, kept while the form loads and when it holds fewer (spec/12 `S12.112`),
 *  so no column moves as it lands early in a season. */
const ROOM = "min-w-34";

/** A player's points in his last few gameweeks, oldest first, a small plate each and "—" for one he
 *  didn't score in; the loading mark while it is undefined, and no list, only its room, when it is
 *  empty. `label` says which gameweeks to a screen reader. */
export function FormPoints({ form, label }: { form: readonly (number | null)[] | undefined; label: string }) {
  if (form === undefined) return <LoadingMark className={`inline-block ${ROOM}`} />;
  if (form.length === 0) return <span className={`inline-block ${ROOM}`} />;
  return (
    <span role="list" aria-label={label} className={`flex gap-1 ${ROOM}`}>
      {form.map((points, index) => (
        <span role="listitem" key={index} className={`min-w-6 bg-name-plate px-1 text-center ${points === null ? "text-muted" : "font-bold text-figure"}`}>
          {figureOrNone(points)}
        </span>
      ))}
    </span>
  );
}
