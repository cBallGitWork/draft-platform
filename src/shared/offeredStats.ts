import { HELD_STATS } from "../../convex/football/feed/sportmonksPlayerStats";
import { DOUBLED_STATS, STAT_CATALOGUE } from "../../convex/scoring/statCatalogueList";

/** The stats every pick list offers (`S14.43`): the catalogue's, in its order, that a match's
 *  record can hold, each once. */
export const OFFERED_STATS = STAT_CATALOGUE.filter(({ stat }) => HELD_STATS.has(stat) && !DOUBLED_STATS.has(stat));
