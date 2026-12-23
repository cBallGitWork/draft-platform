import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

const TAB_SHAPE = "min-h-tap border-l border-plate-rule px-4 font-semibold text-soft first:border-l-0 hover:text-fact lg:min-h-bar-control";
const TAB = `${TAB_SHAPE} aria-pressed:text-fact aria-pressed:shadow-tab-active`;
const LINK_TAB = `${TAB_SHAPE} inline-flex items-center no-underline data-[status=active]:text-fact data-[status=active]:shadow-tab-active`;

/** Where a page's tabs sit on its title plate, after the title. */
const AFTER_TITLE = "flex grow flex-wrap self-stretch ml-6";

/** A page's tabs that are routes, each with its own address (the admin's dashboard), on its title
 *  plate as PlateTabs' are; the caller gives each as a PlateTabLink. */
export function PlateTabLinks({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className={AFTER_TITLE}>
      {children}
    </nav>
  );
}

/** One such tab, active on its own address alone. */
export function PlateTabLink({ path, label, children }: { path: string; label?: string; children: ReactNode }) {
  return (
    <Link to={path} activeOptions={{ exact: true, includeSearch: false }} className={LINK_TAB} aria-label={label}>
      {children}
    </Link>
  );
}

/** A page's tabs, butted on its title plate after the title (the approved Table and Scouting
 *  pictures): one button each, the chosen one pressed. Tabs too many for the phone's width wrap
 *  onto the plate's next line rather than push the page sideways (League settings' six; #1034).
 *  `alone` butts them on a plate with no title (the approved Football picture). A `greyed` tab is
 *  a placeholder for one not built yet: greyed, not pressable, its hover saying what will show. */
export function PlateTabs<Tab extends string>({
  label,
  tabs,
  words,
  chosen,
  choose,
  alone = false,
  greyed = {},
}: {
  label: string;
  tabs: readonly Tab[];
  words: Record<Tab, string>;
  chosen: Tab;
  choose: (tab: Tab) => void;
  alone?: boolean;
  greyed?: Partial<Record<Tab, string>>;
}) {
  return (
    <span role="group" aria-label={label} className={alone ? "flex grow flex-wrap self-stretch" : AFTER_TITLE}>
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          aria-pressed={chosen === tab}
          onClick={() => choose(tab)}
          disabled={greyed[tab] !== undefined}
          title={greyed[tab]}
          className={`${TAB} disabled:text-muted`}
        >
          {words[tab]}
        </button>
      ))}
    </span>
  );
}
