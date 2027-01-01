import { SETTING_VALUE, useReadOnly } from "./readOnly";

/** One of a few options, butted keys with the chosen one pressed in (plate.md, Controls); where
 *  settings are only read (readOnly.ts), the chosen one's words alone.
 *  `name` groups its radio inputs; `words` says each option, by a table or a function. */
export function Choice<Option extends string>({
  label,
  name,
  options,
  words,
  chosen,
  onChoose,
  labelShown = true,
  disabled = false,
  onPlate = false,
  inToolbar = false,
}: {
  label: string;
  name: string;
  options: readonly Option[];
  words: Record<Option, string> | ((option: Option) => string);
  /** Null where none of them is, such as a formation the eleven stand in that is no preset. */
  chosen: Option | null;
  onChoose: (option: Option) => void;
  /** False where what sits beside the keys already says it, such as a panel's title (the Squad
   *  tab's views): the label is then for screen readers only. */
  labelShown?: boolean;
  /** True where it can't change now, such as while a change is on its way, or a team with no
   *  manager, locked on the auto team. */
  disabled?: boolean;
  /** True where the keys sit on a panel's title plate (the approved Squad and History pictures): on
   *  the desk they are the plate's height, so it stays as tall as the panel's beside it. */
  onPlate?: boolean;
  /** True where the keys stand in a toolbar (Tactics) or a panel's own row (Home's Mail): on the
   *  desk they are the 32px its picture draws. */
  inToolbar?: boolean;
}) {
  const labelId = `${name}-label`;
  const wordsOf = (option: Option) => (typeof words === "function" ? words(option) : words[option]);
  if (useReadOnly()) return <span className={SETTING_VALUE}>{chosen === null ? null : wordsOf(chosen)}</span>;
  return (
    <div role="radiogroup" aria-labelledby={labelId} className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span id={labelId} className={labelShown ? "text-soft" : "sr-only"}>
        {label}
      </span>
      <span className="flex flex-wrap">
        {options.map((option) => (
          <label key={option} className={onPlate ? "key lg:min-h-row" : inToolbar ? "key lg:min-h-filter" : "key"}>
            <input type="radio" name={name} className="sr-only" checked={chosen === option} disabled={disabled} onChange={() => onChoose(option)} />
            {wordsOf(option)}
          </label>
        ))}
      </span>
    </div>
  );
}
