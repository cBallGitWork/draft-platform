import type { ReactNode } from "react";
import { Problem } from "../ui/Panel";
import type { PositionsQueue } from "./seam";

// The dashboard's form fields, each a label over its one control or beside it (#1714).

/** A label over its one control. */
export function LabelledField({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <span className="flex flex-col gap-1">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      {children}
    </span>
  );
}

/** The dashboard's list and the picked item's panel beside it, two thirds to one (the approved admin
 *  pictures). */
export const LIST_AND_PANEL = "grid items-start gap-2 lg:grid-cols-3";

/** The id of the line saying why field `id` was refused, for the field to point to. */
export const refusalIdOf = (id: string) => `${id}-refusal`;

/** Why a field was refused, said under it (S15.14); nothing while it wasn't. */
export function FieldRefusal({ id, refusal }: { id: string; refusal: string | null }) {
  return <Problem id={refusalIdOf(id)} problem={refusal} />;
}

/** One field on a line: its label on the left, its control at the far end, and under them why it
 *  was refused. The label names the control `htmlFor`, or without one is for sight alone, its
 *  control naming itself. */
export function FieldRow({ label, htmlFor, refusal = null, children }: { label: string; htmlFor?: string; refusal?: string | null; children: ReactNode }) {
  return (
    <span className="flex flex-col gap-1">
      <span className="flex items-center justify-between gap-3">
        {htmlFor === undefined ? (
          <span aria-hidden="true" className="text-soft">
            {label}
          </span>
        ) : (
          <label htmlFor={htmlFor} className="text-soft">
            {label}
          </label>
        )}
        <span className="flex items-center gap-2">{children}</span>
      </span>
      {htmlFor !== undefined && <FieldRefusal id={htmlFor} refusal={refusal} />}
    </span>
  );
}

/** A whole number the admin types, the server saying why it is refused. */
export function NumberField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (typed: string) => void }) {
  return (
    <LabelledField id={id} label={label}>
      <input id={id} type="number" required value={value} onChange={(event) => onChange(event.target.value)} className="text-box w-wide-number-box" />
    </LabelledField>
  );
}

/** A pick among the queue's clubs, by code. */
export function ClubSelect({
  id,
  label,
  clubs,
  value,
  choose,
}: {
  id: string;
  label: string;
  clubs: PositionsQueue["clubs"];
  value: number | undefined;
  choose: (code: number) => void;
}) {
  return (
    <LabelledField id={id} label={label}>
      <select id={id} value={value} onChange={(event) => choose(Number(event.target.value))} className="text-box">
        {clubs.map((club) => (
          <option key={club.code} value={club.code}>
            {club.name}
          </option>
        ))}
      </select>
    </LabelledField>
  );
}
