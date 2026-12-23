import type { FeedState } from "../../../convex/admin/feedState";
import type { FeedsReport } from "../seam";

/** The states that need the admin, the worst first. */
const NEEDS_YOU: readonly FeedState[] = ["failing", "late"];
/** A feed late or failing needs the admin: the tab counts them, and the list puts them first. */
export const needsYou = (state: FeedState) => NEEDS_YOU.includes(state);

const rank = ({ state }: FeedsReport["feeds"][number]) => (needsYou(state) ? NEEDS_YOU.indexOf(state) : NEEDS_YOU.length);
/** The feeds, failing then late then the rest, each group in the server's order. */
export const needingYouFirst = (feeds: FeedsReport["feeds"]) => feeds.toSorted((a, b) => rank(a) - rank(b));
