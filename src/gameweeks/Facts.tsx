import type { ReactNode } from "react";

/** A widget's facts, a label and its value a row (the approved picture's This season and Waivers). */
export function Facts({ facts }: { facts: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl>
      {facts.map(([label, value]) => (
        <div key={label} className="flex items-baseline gap-3 border-t border-panel-rule px-3 py-1 first:border-t-0">
          <dt className="grow">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
