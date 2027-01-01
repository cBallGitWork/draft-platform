import type { ReactNode } from "react";

/** A label beside its one control, as a filter has it, or for screen readers alone
 *  (`labelShown={false}`) where what the control holds says what it is ("Every club"); the admin's forms put theirs over it (`src/admin/fields.tsx`). */
export function BesideLabel({ id, label, labelShown = true, className, children }: { id: string; label: string; labelShown?: boolean; className?: string; children: ReactNode }) {
  return (
    <span className={`${className === undefined ? "" : `${className} `}flex items-center gap-2`}>
      <label htmlFor={id} className={labelShown ? "text-soft" : "sr-only"}>
        {label}
      </label>
      {children}
    </span>
  );
}
