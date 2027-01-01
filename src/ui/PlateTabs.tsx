import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

const TAB =
  "flex min-h-tap min-w-tap items-center justify-center border-l border-plate-rule px-2.5 font-semibold text-soft no-underline hover:text-fact lg:min-h-bar-control lg:min-w-0 lg:px-4 " +
  "aria-pressed:text-fact aria-pressed:shadow-tab-active data-[status=active]:text-fact data-[status=active]:shadow-tab-active " +
  // On a team's header in one ink (My team's, S12.25), its words and the line under the active one take that ink.
  "one-ink:text-inherit one-ink:hover:text-inherit one-ink:data-[status=active]:text-inherit one-ink:data-[status=active]:shadow-tab-ink";

/** The tabs' row on the plate, filling its height over its bevel, as the approved Table, Mail and
 *  Trades pictures draw them, closer in on a phone, so My team's five stay on one row; on a plate
 *  that shows no title (PageSection's `titleShown`, Home's) they start at its edge. */
export const PLATE_TABS =
  "flex grow flex-wrap self-stretch lg:ml-6 in-data-untitled:-ml-4 in-data-untitled:grow-0 in-data-untitled:*:first:border-l-0";
/** The same on a plate with no title and no padding (the approved Football picture). */
const PLATE_TABS_ALONE = "flex grow flex-wrap self-stretch *:first:border-l-0";

/** A page's tabs that are routes, each with its own address (the admin's dashboard), on its title
 *  plate as PlateTabs' are; the caller gives each as a PlateTabLink. */
export function PlateTabLinks({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className={PLATE_TABS}>
      {children}
    </nav>
  );
}

/** One tab on the plate that is a route, active on its own address alone: Trades', the
 *  Commissioner section's and the admin's. `label` names it in full for screen readers. */
export function PlateTabLink({ path, label, children }: { path: string; label?: string; children: ReactNode }) {
  return (
    <Link to={path} activeOptions={{ exact: true, includeSearch: false }} className={TAB} aria-label={label}>
      {children}
    </Link>
  );
}

/** A page's tabs, butted on its title plate after the title (the approved Table and Scouting
 *  pictures): one button each, the chosen one pressed. Tabs too many for the phone's width wrap
 *  onto the plate's next line rather than push the page sideways (League settings' six; #1034).
 *  `alone` butts them on a plate with no title (the approved Football picture). A `greyed` tab is
 *  a placeholder for one not built yet: greyed, not pressable, its hover saying what will show. A
 *  tab's `hovers` text is its hover help (S23.11). */
export function PlateTabs<Tab extends string>({
  label,
  tabs,
  words,
  chosen,
  choose,
  alone = false,
  greyed = {},
  hovers = {},
}: {
  label: string;
  tabs: readonly Tab[];
  words: Record<Tab, string>;
  chosen: Tab;
  choose: (tab: Tab) => void;
  alone?: boolean;
  greyed?: Partial<Record<Tab, string>>;
  hovers?: Partial<Record<Tab, string>>;
}) {
  return (
    <span role="group" aria-label={label} className={alone ? PLATE_TABS_ALONE : PLATE_TABS}>
      {tabs.map((tab) => (
        <button
          key={tab}
          type="button"
          aria-pressed={chosen === tab}
          onClick={() => choose(tab)}
          disabled={greyed[tab] !== undefined}
          title={greyed[tab] ?? hovers[tab]}
          className={`${TAB} disabled:text-muted`}
        >
          {words[tab]}
        </button>
      ))}
    </span>
  );
}
