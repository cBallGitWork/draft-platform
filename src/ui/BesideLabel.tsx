import type { ReactNode } from "react";

/** A label beside its one control, as a filter has it; the admin's forms put theirs over it (`src/admin/fields.tsx`). */
export function BesideLabel({ id, label, className, children }: { id: string; label: string; className?: string; children: ReactNode }) {
  return (
    <span className={`${className === undefined ? "" : `${className} `}flex items-center gap-2`}>
      <label htmlFor={id} className="text-soft">
        {label}
      </label>
      {children}
    </span>
  );
}
