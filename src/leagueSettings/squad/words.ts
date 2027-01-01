// The Squad tab's words: the squad's size, each area's and position's limits, and the club limit.

import { MOST_IN_SQUAD } from "../../../convex/leagues/leagueLimits";
import type { Area } from "../../../convex/lineup/pitch";
import type { Line } from "../../../convex/shared/lineNames";
import { noNumberWords } from "../../rules/words";
import { AREA_WORDS, atMostWords } from "../../shared/words";

export const squadTitle = "Squad";
export const squadMaximumLabel = "Most players in a squad";
/** The same box's row, the approved picture's short label. */
export const squadMaximumRowLabel = "Most players";
export const squadMaximumHint = `Sets the draft's rounds. ${MOST_IN_SQUAD} at most.`;
/** Why the draft can't start without a squad size limit (Craig, 5 Nov 2026, on #1088: "Can't start
 *  without a max"). */
export const noSquadSizeWords = "The draft can't start without a squad size limit. It has one round for each squad place.";
export const blankSquadMaximumWords = noNumberWords(squadMaximumLabel);
/** Each area's limits, one table (the approved picture): the fewest in the squad (spec/03, Squad
 *  make-up), and the fewest and most on the pitch (S03.10). */
export const areaLimitsLabel = "Each area";
export const areaLimitsColumns = { squad: "In the squad", fewestStarting: "Fewest starting", mostStarting: "Most starting" } as const;
/** Each area's boxes, for screen readers: "Defence, fewest in the squad". */
export const areaMinimumLabel = (area: Area) => `${AREA_WORDS[area]}, fewest in the squad`;
export const fewestStartingLabel = (area: Area) => `${AREA_WORDS[area]}, fewest starting`;
export const mostStartingLabel = (area: Area) => `${AREA_WORDS[area]}, most starting`;
export const areaLimitsHint = "A player who plays two areas counts in one, whichever helps.";
/** S05.65: a most starting of 11 is no limit at all, said beside its box. */
export const noMaximumWords = "no max";
export const blankAreaMinimumWords = (area: Area) => noNumberWords(areaMinimumLabel(area), "put 0");
export const blankFewestStartingWords = (area: Area) => noNumberWords(fewestStartingLabel(area), "put 0");
export const blankMostStartingWords = (area: Area) => noNumberWords(mostStartingLabel(area));
/** The Rules' way to the Guide's entry on auto-subs (S03.19). */
export const autoSubsGuideWords = "Auto-subs in the Guide";
/** A classic league's limits, one position to a row (docs/design/approved/settings/1440-squad-classic.png). */
export const lineLimitsLabel = "Each position";
export const fewestLineLabel = (line: Line) => `${line}, fewest starting`;
export const mostLineLabel = (line: Line) => `${line}, most starting`;
export const blankFewestLineWords = (line: Line) => noNumberWords(fewestLineLabel(line), "put 0");
export const blankMostLineWords = (line: Line) => noNumberWords(mostLineLabel(line));
export const clubLimitLabel = "Players from one club";
/** The club limit's tick: "At most" on screen, read out whole. */
export const clubMaximumShown = atMostWords;
/** In the limit's place on the league's Rules while there is none (S03.18). */
export const noClubMaximumWords = "No limit";
export const clubMaximumWords = "A limit on players from one club";
/** spec/03's carry-over, which no rule holds yet: a placeholder in its place (the approved picture). */
export const carryOverLabel = "Carry-over";
export const clubMaximumLabel = "Most players from one club";
export const blankClubMaximumWords = noNumberWords(clubMaximumLabel, "turn the limit off");
