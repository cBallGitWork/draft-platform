import type { LeagueEvent } from "../schema";
import { scoringStartsInWords } from "./draftLetterWords";
import type { Words } from "./letterShape";

// What the letters say when the commissioner ticks or unticks a gameweek or sets the scoring start
// (spec/04 S04.12, S04.50; spec/15: nothing changes quietly), for letterWords.ts's `eventLetter`.

/** What a scoring start set or moved means for the league: scoring starts in `to`, not `from` (null
 *  while none was set, when every ticked gameweek scored), and the gameweeks before it score nothing. */
function startsInWords(to: number, from: number | null): string {
  const instead = from === null ? "" : `, not ${from}`;
  return `${scoringStartsInWords(to)}${instead}. Squads and line-ups count from its deadline, and earlier gameweeks score nothing.`;
}

/** The letter when a gameweek is ticked or unticked. Ticked back, it counts again, scoring starts in
 *  it again when its untick had moved the start on, and it scores nothing when it falls before a
 *  later start that stays (S04.50). */
export function gameweekUsedLetter(who: string, event: Extract<LeagueEvent, { kind: "gameweekUsed" }>): Words {
  const { gameweek, used, startMovedTo, startStaysAt } = event;
  if (!used)
    return {
      subject: `Gameweek ${gameweek} won't count`,
      body: `${who} took gameweek ${gameweek} out of the league's season.${startMovedTo === undefined ? "" : ` ${startsInWords(startMovedTo, gameweek)}`}`,
    };
  if (startStaysAt !== undefined)
    return {
      subject: `Gameweek ${gameweek} is back but won't score`,
      body: `${who} put gameweek ${gameweek} back in the league's season. Scoring still starts in gameweek ${startStaysAt}, so gameweek ${gameweek} scores nothing.`,
    };
  if (startMovedTo !== undefined)
    return {
      subject: `${scoringStartsInWords(startMovedTo)} again`,
      body: `${who} put gameweek ${startMovedTo} back in the league's season, and scoring starts in it again. Squads and line-ups count from its deadline.`,
    };
  return { subject: `Gameweek ${gameweek} counts again`, body: `${who} made gameweek ${gameweek} count for the league again.` };
}

/** The letter when the commissioner sets the scoring start by hand. */
export const scoringStartSetLetter = (who: string, { from, to }: Extract<LeagueEvent, { kind: "scoringStartSet" }>): Words => ({
  subject: scoringStartsInWords(to),
  body: `${who} changed when the league's scoring starts. ${startsInWords(to, from)}`,
});
