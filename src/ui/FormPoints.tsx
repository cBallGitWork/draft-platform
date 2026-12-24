import { figureOrNone } from "../shared/words";

/** A player's points in his last few gameweeks, oldest first, a small plate each and "—" for one he
 *  didn't score in; `label` says which gameweeks to a screen reader. */
export function FormPoints({ form, label }: { form: readonly (number | null)[]; label: string }) {
  return (
    <span role="list" aria-label={label} className="flex gap-1">
      {form.map((points, index) => (
        <span role="listitem" key={index} className={`min-w-6 bg-name-plate px-1 text-center ${points === null ? "text-muted" : "font-bold text-figure"}`}>
          {figureOrNone(points)}
        </span>
      ))}
    </span>
  );
}
