import type { ReactNode } from "react";
import { useReadOnly } from "./readOnly";

/** A panel's rows of rules, ruled apart, with no body padding of their own (each row has it). */
export const SETTING_ROWS = "flex flex-col";

/**
 * One rule to a row, FM's competition rules (docs/design/approved/settings/): its label on the
 * left, its control in a column from x≈244 on the desk, its `hint` under the control, a rule under
 * each row. The label is for sight alone unless `labelId` names it for a control's `aria-labelledby`,
 * or the settings are only read (readOnly.ts), with no control to say it;
 * a placeholder for a rule not held yet (`muted`) draws it muted. `tight` is My team's Settings tab's
 * (approved/team/1440-settings.png): a narrower label and less room in each row on the desk.
 */
export function SettingRow({ label, labelId, muted = false, tight = false, hint, children }: { label: string; labelId?: string; muted?: boolean; tight?: boolean; hint?: ReactNode; children: ReactNode }) {
  const readOnly = useReadOnly();
  return (
    <div className={`grid items-center gap-x-3 gap-y-1 border-b border-panel-rule px-3 py-3 ${tight ? "lg:grid-cols-setting-row-tight lg:py-2" : "lg:grid-cols-setting-row"}`}>
      <span id={labelId} aria-hidden={(labelId === undefined && !readOnly) || undefined} className={muted ? "text-muted" : "text-soft"}>
        {label}
      </span>
      <div className="flex flex-col items-start gap-1">{children}</div>
      {hint !== undefined && <div className="text-soft lg:col-start-2">{hint}</div>}
    </div>
  );
}

/** A row's controls side by side, such as a number's box and its unit. */
export const SETTING_LINE = "flex flex-wrap items-center gap-x-3 gap-y-1";

/** The empty box of a rule not held yet, a placeholder in its place and size (plate.md, Marks). */
export const PLACEHOLDER_BOX = "number-box disabled:border-muted disabled:bg-transparent";

/** A control's label shown short, as a line's first words ("After" a box of timeouts), and read
 *  out whole (`children`) for screen readers; where settings are only read, the line says it all. */
export function ShownAs({ shown, children }: { shown: string; children: string }) {
  if (useReadOnly()) return <>{shown}</>;
  return (
    <>
      <span aria-hidden>{shown}</span>
      <span className="sr-only">{children}</span>
    </>
  );
}
