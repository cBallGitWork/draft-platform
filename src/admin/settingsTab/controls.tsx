import { useState, type FormEvent } from "react";
import { useChange } from "../../shared/useChange";
import type { Change } from "../../shared/refusal";
import { Problem, Status } from "../../ui/Panel";
import { refusalIdOf } from "../fields";
import { saveWords, settingsSavedWords } from "./words";

// The Settings tab's form pieces, which each of its panels saves with.

/** A panel's save, and whether the last one was made; `onSaved` runs once it is. */
export function useSave() {
  const change = useChange();
  const [saved, setSaved] = useState(false);
  return {
    ...change,
    saved,
    save(event: FormEvent<HTMLFormElement>, send: () => Change, onSaved?: () => void) {
      event.preventDefault();
      setSaved(false);
      void change.run(send).then((made) => {
        setSaved(made);
        if (made) onSaved?.();
      });
    },
  };
}

/** A panel's boxes, what he changed laid over the live values: a box he hasn't touched follows the
 *  live value, so a save never puts back one changed elsewhere since the panel opened (#4356).
 *  `forget` drops his changes once they are saved. */
export function useEdits<Values extends Record<string, unknown>>(live: Values) {
  const [edits, setEdits] = useState<Partial<Values>>({});
  return {
    values: { ...live, ...edits },
    edit: <Name extends keyof Values>(name: Name, value: Values[Name]) => setEdits((now) => ({ ...now, [name]: value })),
    forget: () => setEdits({}),
  };
}

/** A panel's Save, its answer beside it: saved, or `problem`, why not. `idle` greys it, with nothing to save. */
export function SaveLine({ saving, problem = saving.problem, idle = false }: { saving: ReturnType<typeof useSave>; problem?: string | null; idle?: boolean }) {
  return (
    <span className="flex flex-wrap items-center justify-end gap-3">
      <Problem problem={problem} />
      <Status words={saving.saved ? settingsSavedWords : null} className="text-soft" />
      <button type="submit" disabled={saving.busy || idle} className={idle ? "action-idle" : "action"}>
        {saveWords}
      </button>
    </span>
  );
}

/** A setting's number box; `refusal` ties the reason it was refused to it. One `optional` can be
 *  left empty, `placeholder` saying what that means; one in `parts` takes less than a whole one. */
export function NumberBox({
  id,
  label,
  value,
  onChange,
  refusal = null,
  optional = false,
  placeholder,
  parts = false,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (typed: string) => void;
  refusal?: string | null;
  optional?: boolean;
  placeholder?: string;
  parts?: boolean;
}) {
  return (
    <input
      id={id}
      type="number"
      step={parts ? "any" : undefined}
      required={!optional}
      placeholder={placeholder}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-invalid={refusal !== null || undefined}
      aria-describedby={refusal === null ? undefined : refusalIdOf(id)}
      className="text-box w-number-box text-right lg:min-h-0 lg:py-1"
    />
  );
}
