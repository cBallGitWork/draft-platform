// Where the Table page is, and which of its tabs its address opens on (spec/12 S12.19), so a link
// anywhere can open the Scoring tab.

import { TABLE_PATH } from "../frame/menu";
import { TABLE_TABS, type TableTab } from "./words";

/** The tab the page opens on when its address names none. */
export const FIRST_TAB: TableTab = "league";

/** The address's search: the tab open, left out for the first. */
export type TableSearch = { tab?: TableTab };

/** A link's `to` and `search` for one of the page's tabs. */
export const tableTabLink = (tab: TableTab) => ({ to: TABLE_PATH, search: (tab === FIRST_TAB ? {} : { tab }) satisfies TableSearch });

/** The search as the address holds it: a tab the page doesn't have is dropped. */
export const tableSearchOf = ({ tab }: Record<string, unknown>): TableSearch => ({ tab: TABLE_TABS.find((known) => known === tab) });
