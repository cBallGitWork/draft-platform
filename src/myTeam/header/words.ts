// What My team's header band says (spec/12, My team; the approved Tactics picture's header), in one
// place for Craig to change in the pull request.

import { figureWords, pointsShortWords } from "../../shared/words";
import { scoreWords, versusWords } from "../../shared/match/words";
import { gameweekShort, gameweekWords } from "../../shared/when/words";
import { byeWords, leagueAverageWords } from "../words";
import { resultOf, type Result, type Winner } from "../../../convex/table/standings";
import { BYE } from "../../../convex/table/teamGames";
import type { TeamGame } from "./teamStanding";

export { awardLong, awardsHead, awardWords, moreAwardsWords, liveWords, noFigureWords, versusWords, whenWords } from "../words";
export { placeWords } from "../../shared/words";
export { formHead, tableHead } from "../../shared/match/words";
export { countdownWords, gameweekShort } from "../../shared/when/words";

/** The band's heads over each reading. */
export const deadlineHead = (gameweek: number) => `${gameweekShort(gameweek)} deadline`;
/** The band's readings, for screen readers, as a list. */
export const meterListLabel = "Your team";

/** On the hover of the no-deadline dash: why there is none. */
export const noDeadlineWords = (gameweek: number) => `No deadline for ${gameweekWords(gameweek)} yet. None of its matches has a kick-off time.`;

/** The last game's result, as a line says it. */
const LAST_RESULT_WORDS: Record<Result, string> = { won: "Won", drawn: "Drew", lost: "Lost" };

/** Who a game is against, as the band names it. */
export const againstWords = (against: TeamGame["against"]) =>
  against.kind === "team" ? against.team : against.kind === BYE ? byeWords : leagueAverageWords;

/** Over the opponent in a gameweek of more than one game, which of them shows: "v, 1 of 2". */
export const opponentOfWords = (game: number, games: number) => `${versusWords}, ${game} of ${games}`;
export const pickOpponentLabel = (shown: string) => `${shown}. Pick the opponent to show`;

/** The last game: "Won 54–41 v Rovers XI", or its score alone while live. */
export const lastGameWords = ({ against, score }: TeamGame & { score: NonNullable<TeamGame["score"]> }, mode: Winner) => {
  const line = `${scoreWords(score.team, score.opponent)} v ${againstWords(against)}`;
  return score.provisional ? line : `${LAST_RESULT_WORDS[resultOf(mode, score.team, score.opponent)]} ${line}`;
};

/** The band's Away mode reading and its panel (spec/09, The auto team; docs/design/approved/auto-team/). */
export { awayModeWords as autoTeamHead, autoTeamWhatWords, awayModeHoverWords } from "../../shared/words";
export const autoTeamStateWords = ({ on, endsAfter }: { on: boolean; endsAfter: number | null }) =>
  !on ? "Off" : endsAfter === null ? "On" : `On, to ${gameweekShort(endsAfter)}`;
export const untilEndOfWords = "Until the end of";
export const endGameweekLabel = "Ends after gameweek";
export const untilSwitchedOffWords = "Until I switch it off";
export const switchOnWords = "Switch on";
export const switchOffWords = "Switch off";
export { cancelWords } from "../../shared/controls/words";

/** Points, short as the band says them: "18 pts". */
export const pointsShort = (points: number) => `${figureWords(points)} ${pointsShortWords(points)}`;
