// What My team's header band says (spec/12, My team; the approved Tactics picture's header), in one
// place for Craig to change in the pull request.

import { figureWords, pointsShortWords } from "../../shared/words";
import { versusWords } from "../../shared/match/words";
import { gameweekShort, gameweekWords } from "../../shared/when/words";
import { byeWords, leagueAverageWords } from "../words";
import { BYE } from "../../../convex/table/teamGames";
import type { TeamGame } from "./teamStanding";

export { awardLong, awardsHead, awardWords, moreAwardsWords, noFigureWords, versusWords, whenWords } from "../words";
export { placeWords } from "../../shared/words";
export { countdownWords, gameweekShort } from "../../shared/when/words";

/** The band's heads over each reading. */
export const deadlineHead = (gameweek: number) => `${gameweekShort(gameweek)} deadline`;
/** The band's readings, for screen readers, as a list. */
export const meterListLabel = "Your team";

/** On the hover of the no-deadline dash: why there is none. */
export const noDeadlineWords = (gameweek: number) => `No deadline for ${gameweekWords(gameweek)} yet. None of its matches has a kick-off time.`;

/** Who a game is against, as the band names it. */
export const againstWords = (against: TeamGame["against"]) =>
  against.kind === "team" ? against.team : against.kind === BYE ? byeWords : leagueAverageWords;

/** Over the opponent in a gameweek of more than one game, which of them shows: "v, 1 of 2". */
export const opponentOfWords = (game: number, games: number) => `${versusWords}, ${game} of ${games}`;
export const pickOpponentLabel = (shown: string) => `${shown}. Pick the opponent to show`;

/** My team's Away mode reading, while it is on, and its switch on the Settings tab (spec/09, The auto team; docs/design/approved/auto-team/). */
export { awayModeWords as autoTeamHead, autoTeamWhatWords, awayModeHoverWords } from "../../shared/words";
export const autoTeamStateWords = ({ on, endsAfter }: { on: boolean; endsAfter: number | null }) =>
  !on ? "Off" : endsAfter === null ? "On" : `On, to ${gameweekShort(endsAfter)}`;
export const untilEndOfWords = "Until the end of";
export const endGameweekLabel = "Ends after gameweek";
export const untilSwitchedOffWords = "Until I switch it off";
export const switchOnWords = "Switch on";
export const switchOffWords = "Switch off";

/** Points, short as the band says them: "18 pts". */
export const pointsShort = (points: number) => `${figureWords(points)} ${pointsShortWords(points)}`;
