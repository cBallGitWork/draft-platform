import { ownGoalWords, scoreWords, versusWords } from "../../shared/match/words";
import { gameweekShort, timeOfDayWords } from "../../shared/when/words";
import { matchEventWords, figureOrNone, noFigureWords, STAT_WORD } from "../../shared/words";
import type { GameweekMatch } from "../seam";

// The Matches tab's words (#1417; spec/07 S07.9; docs/design/approved/admin/1440-matches.png), and its
// match's (#3880; S07.13, S07.17; docs/design/approved/admin-matches/1440.png).

export const fixturesTitle = "Fixtures";
export const gameweekTabsLabel = "Gameweek";
export const fixtureColumns = {
  kickoff: { short: "Kick-off", long: "Kick-off" },
  match: { short: "Match", long: "Match" },
} as const;
export const noGameweekMatchesWords = "No matches this gameweek.";
export const noKickoffWords = "No time yet";
/** A match's row button, its name first as it shows it (WCAG 2.5.3; S12.14). */
export const pickMatchLabel = (match: string) => `${match}: open it`;

const gameweekOrNoneWords = (gameweek: number | null) => (gameweek === null ? "no gameweek" : gameweekShort(gameweek));
/** A match he moved in, and where it would be without him. */
export const movedFromWords = (unmoved: number | null) => `Moved from ${gameweekOrNoneWords(unmoved)}`;
export const moveToLabel = "Move to gameweek";
export const moveWords = "Move it";
export const undoMoveWords = "Undo move";
/** Asked before a move that would pass a gameweek's deadline at once in `leagues` (#4441). */
export const moveLocksQuestion = (gameweek: number | null, leagues: readonly string[]) =>
  `That puts ${gameweekOrNoneWords(gameweek)}'s deadline in the past, so every lineup in ${leagues.join(", ")} locks now. Still move it?`;
export const moveLocksYes = "Move it and lock";
export const moveLocksNo = "Leave it";

export const moveLogTitle = "Matches you moved";
export const moveLogColumns = {
  when: { short: "When", long: "When" },
  match: { short: "Match", long: "Match" },
  moved: { short: "Moved", long: "Moved" },
} as const;
export const noMovesWords = "None moved.";
/** One row of his log: a move, or one undone, which sends the match back where it was. */
export const moveLogWords = ({ from, to }: { from: number | null; to: number | null }) =>
  to === null ? `${gameweekOrNoneWords(from)}, undone` : `${gameweekOrNoneWords(from)} to ${gameweekOrNoneWords(to)}`;
/** The men to look at in a match (S07.13, S07.17): those Sportmonks sent nothing for, and those
 *  where its figure differs from his. */
type Marks = { noStats: number; newer: number };
export const matchMarkWords = ({ noStats, newer }: Marks) =>
  [noStats > 0 && `${noStats} missing`, newer > 0 && `${newer} to check`].filter((words) => words !== false).join(", ");
export const manMarkWords = ({ noStats, newer }: { noStats: boolean; newer: boolean }) =>
  [noStats && "No stats", newer && "To check"].filter((words) => words !== false);

export const unplayedMatchTitle = (home: string, away: string) => `${home} ${versusWords} ${away}`;
export const playedMatchTitle = (home: string, homeGoals: number, awayGoals: number, away: string) => `${home} ${scoreWords(homeGoals, awayGoals)} ${away}`;
/** A fixture in the list: its score once it has kicked off, as the match beside it says it. */
export const fixtureWords = ({ match, score }: Pick<GameweekMatch, "match" | "score">) =>
  score === null ? match : playedMatchTitle(score.home, score.homeGoals, score.awayGoals, score.away);
export const notPlayedWords = "Not played yet.";
/** The match's stats, the picture's words: the admin's own state word, not the managers' "Not final",
 *  and when it locks once that is set (S07.16): "Provisional, locks 7.56pm", or "Locks 7.06pm" once
 *  every man's stats are in. */
export function matchStateWords(state: "provisional" | "complete" | "locked", locksAt: number | null): string {
  if (state === "locked") return "Locked";
  if (locksAt === null) return state === "provisional" ? "Provisional" : "";
  const at = timeOfDayWords(locksAt);
  return state === "provisional" ? `Provisional, locks ${at}` : `Locks ${at}`;
}
export const goalColumns = {
  minute: { short: "Goal", long: "Minute" },
  scorer: { short: "Scorer", long: "Scorer" },
  club: { short: "For", long: "Counts for" },
  winner: { short: "Winner", long: "Winning goal" },
} as const;

/** The picked goal (#3967; S07.11, S07.18, S07.20; docs/design/approved/admin-matches/1440-goal.png). */
export const goalTitle = (scorer: string, minute: string | null) => (minute === null ? `${scorer}'s goal` : `${scorer}'s goal, ${minute}`);
/** A goal's button in the match's goals, its scorer first as it shows him (WCAG 2.5.3; S12.14). */
export const pickGoalLabel = (scorer: string, minute: string | null) => `${goalTitle(scorer, minute)}: open it`;
export const whoScoredWords = "Who scored it";
export const sportmonksNote = "Sportmonks";
export const ownGoalChoiceWords = matchEventWords.ownGoal;
/** The own goal's picker, the other side named: "Chelsea player". */
export const ownGoalPickWords = (club: string) => `${club} player`;
export const winningGoalWords = goalColumns.winner.long;
export const giveBackWords = (scorer: string) => `Give it back to ${scorer}`;
export { saveWords } from "../words";
/** A goal's scorer, an own goal marked, or none where Sportmonks named nobody. */
export const scorerWords = ({ scorer, ownGoal }: { scorer: { name: string } | null; ownGoal: boolean }) =>
  scorer === null ? noFigureWords : ownGoal ? `${scorer.name} ${ownGoalWords}` : scorer.name;
export const clubTabsLabel = "Club";
export const manColumns = {
  position: { short: "Pos", long: "Position" },
  player: { short: "Player", long: "Player" },
  minutes: { short: "Mins", long: "Minutes" },
  goals: { short: "Goals", long: "Goals" },
  assists: { short: "Assists", long: "Assists" },
} as const;
export { figureOrNone, noFigureWords };

/** The picked man's stats (#3881; S07.16, S07.17; docs/design/approved/admin-matches/1440-newer.png):
 *  the figure column is full time's worked-out one where any is, Sportmonks' otherwise. */
export const statColumns = (workedOut: boolean) => ({
  stat: { short: STAT_WORD, long: STAT_WORD },
  figure: workedOut ? { short: "Worked out", long: "Worked out at full time" } : { short: "Sportmonks", long: "Sportmonks' figure" },
  take: { short: "Take", long: "Take Sportmonks' figure" },
  yours: { short: "Yours", long: "Your figure" },
});
export const takeWords = (figure: number) => `Take ${figure}`;
export const takeLabel = (figure: number, stat: string) => `Take ${figure}, Sportmonks' ${stat.toLowerCase()}`;
export const yoursLabel = (stat: string) => `Your ${stat.toLowerCase()}`;
export const anotherStatWords = "Another stat";
export const saveStatsWords = "Save his stats";

/** Past the newest the log shows, said as the late corrections say it. */
export { newestShownWords as moreMovesWords } from "../words";
