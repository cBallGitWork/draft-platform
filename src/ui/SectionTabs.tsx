import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

/** A section's tabs, butted like the menu's (plate.md, Shape): the frame's, the admin's
 *  dashboard's, Scoring's and League settings'. The active one is the one marked
 *  `data-status="active"`, as a Link marks itself. Tighter on the phone, so My team's five stay on
 *  one row. */
const sectionTabClasses =
  "flex min-h-tap items-center border-l border-panel-rule px-3 font-semibold text-soft no-underline first:border-l-0 hover:text-fact lg:min-h-subtab lg:px-4 " +
  "data-[status=active]:text-fact data-[status=active]:shadow-subtab-active";

/** A panel's own tabs, one button each, the chosen one pressed (the admin's gameweeks). */
export const subTabClasses =
  "min-h-tap border-l border-panel-rule px-4 font-semibold text-soft first:border-l-0 hover:text-fact lg:min-h-subtab " +
  "aria-pressed:text-fact aria-pressed:shadow-subtab-active";

/** The row they sit in, under a page's title plate. */
export const SECTION_TABS = "flex flex-wrap bg-panel shadow-panel-top";

/** One section tab that is a route, active on its own address alone. */
export function SectionTab({ path, label, children }: { path: string; label?: string; children: ReactNode }) {
  return (
    <Link to={path} activeOptions={{ exact: true, includeSearch: false }} className={sectionTabClasses} aria-label={label}>
      {children}
    </Link>
  );
}

/** Section tabs that switch what the page shows, its address staying put: a row of buttons, the
 *  chosen one pressed; `asides` says more after a tab's name, such as the version it holds, and
 *  `aside` sits at the row's far end. */
export function SectionTabButtons<Tab extends string>({
  label,
  tabs,
  words,
  asides = {},
  aside,
  chosen,
  choose,
}: {
  label: string;
  tabs: readonly Tab[];
  words: Record<Tab, string>;
  asides?: Partial<Record<Tab, string>>;
  aside?: ReactNode;
  chosen: Tab;
  choose: (tab: Tab) => void;
}) {
  return (
    <div role="group" aria-label={label} className={SECTION_TABS}>
      {tabs.map((tab) => (
        <button key={tab} type="button" aria-pressed={chosen === tab} data-status={chosen === tab ? "active" : undefined} onClick={() => choose(tab)} className={sectionTabClasses}>
          {words[tab]}
          {asides[tab] !== undefined && <span className="ml-2 font-normal text-muted"> {asides[tab]}</span>}
        </button>
      ))}
      {aside}
    </div>
  );
}

/** A count after a tab's name, such as unread mail or pending claims, in the event colour
 *  (Colour roles: event); the tab's own label says it for screen readers. The space before it, which
 *  the tab's flex row doesn't draw, keeps "Mail 3" two words for whatever reads the text, so the
 *  label holds them (WCAG 2.5.3; S12.14). */
export function CountBadge({ children }: { children: ReactNode }) {
  return (
    <>
      {" "}
      <span aria-hidden="true" className="ml-1 bg-event px-1 font-bold text-ground">
        {children}
      </span>
    </>
  );
}
