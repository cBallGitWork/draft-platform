import type { ReactNode } from "react";

const TAB = "text-soft hover:text-fact disabled:text-muted aria-pressed:text-fact aria-pressed:shadow-tab-active lg:min-h-subtab";

/** The tabs under a match's scoreboard and in a club's title plate, as their approved pictures draw
 *  them: butted on a panel's ground, or `onPlate` on the title plate's, the chosen one with the cyan
 *  underline. `greyed` holds, by its tab, what a tab not built yet will show, on its hover.
 *  `children` sits at the row's right end. */
export function CompetitionTabs<Tab extends string>({
  label,
  tabs,
  words,
  chosen,
  choose,
  greyed = {},
  onPlate = false,
  children,
}: {
  label: string;
  tabs: readonly Tab[];
  words: Record<Tab, string>;
  chosen: Tab;
  choose: (tab: Tab) => void;
  greyed?: Partial<Record<Tab, string>>;
  onPlate?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`flex flex-wrap items-stretch ${onPlate ? "border-t border-plate-rule text-lead" : "bg-panel shadow-panel-top"}`}>
      <span role="group" aria-label={label} className="flex flex-wrap">
        {tabs.map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={chosen === tab}
            disabled={greyed[tab] !== undefined}
            title={greyed[tab]}
            onClick={() => choose(tab)}
            className={`min-h-tap border-r font-semibold ${onPlate ? "border-plate-rule px-5" : "border-panel-rule px-4"} ${TAB}`}
          >
            {words[tab]}
          </button>
        ))}
      </span>
      {children}
    </div>
  );
}
