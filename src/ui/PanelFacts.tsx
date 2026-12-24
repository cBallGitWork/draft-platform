import type { ReactNode } from "react";

/** A panel's facts about what is picked, each a soft label and its value at the row's far end (the
 *  approved Commissioner pictures). */
export function PanelFacts({ facts }: { facts: readonly (readonly [label: string, value: ReactNode])[] }) {
  return (
    <dl>
      {facts.map(([label, value]) => (
        <div key={label} className="flex min-h-row items-center justify-between gap-3 border-b border-panel-rule px-3">
          <dt className="shrink-0 text-soft">{label}</dt>
          <dd className="min-w-0 text-right wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
