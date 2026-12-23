import type { ReactNode } from "react";
import { PANEL_FACT_ROW } from "../ui/Panel";

/** A widget's facts, a label and its value a row (the approved picture's This season and Waivers). */
export function Facts({ facts }: { facts: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl>
      {facts.map(([label, value]) => (
        <div key={label} className={PANEL_FACT_ROW}>
          <dt className="grow">{label}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
