import { leaguePage } from "../leagues/paths";

/** Where every manager reads a league's rules, read-only (S03.12), as the router matches it, and for
 *  one league; the commissioner edits them on Commissioner > Settings. */
export const { route: RULES_ROUTE, path: rulesPath } = leaguePage("rules");
/** League settings' draft panel, where the draft room's "Change the start" opens it (#1476). */
export const SETTINGS_DRAFT_HASH = "draft";
