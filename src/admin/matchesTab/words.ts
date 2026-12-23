import { gameweekShort } from "../../shared/when/words";

// The Matches tab's words (#1417; spec/07 S07.9; docs/design/approved/admin/1440-matches.png).

export const fixturesTitle = "Fixtures";
export const gameweekTabsLabel = "Gameweek";
export const fixtureColumns = {
  kickoff: { short: "Kick-off", long: "Kick-off" },
  match: { short: "Match", long: "Match" },
} as const;
export const noGameweekMatchesWords = "No matches this gameweek.";
export const noKickoffWords = "No time yet";
/** A match's row button, its name first as it shows it (WCAG 2.5.3; S12.14). */
export const pickMatchLabel = (match: string) => `${match}: move it`;

const gameweekOrNoneWords = (gameweek: number | null) => (gameweek === null ? "no gameweek" : gameweekShort(gameweek));
/** A match he moved in, and where it would be without him. */
export const movedFromWords = (unmoved: number | null) => `Moved from ${gameweekOrNoneWords(unmoved)}`;
export const moveToLabel = "Move to gameweek";
export const moveWords = "Move it";
export const undoMoveWords = "Undo move";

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
/** Past the newest the log shows, said as the late corrections say it. */
export { moreCorrectionsWords as moreMovesWords } from "../words";
