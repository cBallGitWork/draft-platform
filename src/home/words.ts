// What league home says, in one place for Craig to change in the pull request.

import { TOP_ROWS } from "../../convex/home/glance";
import type { FlaggedStarter } from "../../convex/home/yourGameweek";
import { YOUR_LINEUP } from "../../convex/lineup/instructionsWords";
import { andListWords, LOCALE } from "../../convex/shared/moments";
import { leftLeagueWords, wonBidWords } from "../../convex/mail/waiverLetterWords";
import { BIDS_SETTLE_TITLE, DRAFT_TITLE, fewestTeamsWords, lostKindWords, noHeadToHeadsTotalPointsWords, notSetWords, pickUndoneWords, TABLE_TITLE, tradedNames } from "../shared/words";
import { dateWords, gameweekShort, lastSeenWords, weekdayTimeWords, whenWords } from "../shared/when/words";
import { columns as tableColumns } from "../table/words";
import type { LeagueHome, NewsMove, RunLeagueJobs } from "./seam";

export { draftOrderWords, figureWords, joinRequestsWords, nothingNeedsYouWords, stateWords as draftStateWords, tradedNames } from "../shared/words";
export { foldedGlyph, openGlyph } from "../shared/controls/words";
export { scoreWords } from "../shared/match/words";
export { dateWords, gameweekShort, whenWords } from "../shared/when/words";
export { leagueAverageWords, noResultsWords, TABLE_TITLE } from "../shared/words";

export const loadingWords = "Loading league home…";

/** What a placeholder says until its data or its grill comes, written inside it (plate.md, Marks: A
 *  placeholder). */
export const toComeLabel = (what: string) => `${what}: still to come`;

/** The deadline strip's boxes, as the picture has them (Craig, 13 Nov 2026, on #1976). */
export const stripLabel = "This gameweek at a glance";
export const stripBoxes = (first: string) => [first, YOUR_LINEUP, BIDS_SETTLE_TITLE, TABLE_TITLE] as const;
/** The first box's label all season (S12.22): this gameweek's deadline. Before the draft starts,
 *  when it starts ("Draft Sat 19:00"). While it runs, how it stands ("Draft Live"). Once the
 *  season is over, "Season over". */
export const locksLabel = (gameweek: number) => `${gameweekShort(gameweek)} deadline`;
/** Your line-up's label where its gameweek isn't the one the first box counts down to (S12.22, #4533):
 *  "GW9 line-up" while gameweek 9's men are still to play beside "GW10 deadline". */
export const lineupBoxLabel = (gameweek: number) => `${gameweekShort(gameweek)} line-up`;
export const draftBoxLabel = "Draft";
/** The first box before the draft while the commissioner has set no start (S12.79). */
export const noDraftStartWords = "No date set";
export const seasonBoxLabel = "Season";
export const seasonOverWords = "Over";
/** Your line-up's box: its first flagged starter, out or doubtful, and how many more are flagged; or
 *  whether it is set at all. */
export const lineupSetWords = "Set";
export const lineupNotSetWords = notSetWords;
export const flaggedStarterWords = ({ name, availability }: FlaggedStarter) => `${name} ${availability}`;
export const moreFlaggedWords = (more: number) => ` and ${more} more`;
/** The Table box: "2nd, 18 pts", then the gap: "1 behind 1st", or "3 ahead of 2nd" on top. */
export const gapWords = (gap: number, onTop: boolean) => (onTop ? `${gap} ahead of 2nd` : `${gap} behind 1st`);
export { bidsWord, listSeparator, noFigureWords, placeWords, pointsShortWords } from "../shared/words";
export { notFinalInLineWords, versusWords } from "../shared/match/words";
export { countdownWords, firstRunShort, weekdayTimeWords } from "../shared/when/words";

/** The Mail panel and Mail's All | Needs you | Unread switch (S16.3), open on Needs you (S12.15). */
export { MAIL_TITLE } from "../shared/words";
export const mailViewLabel = "Show";

/** Your matchup: the reader's head-to-head this gameweek. */
export const MATCHUP_PANEL_TITLE = "Your matchup";
export const openMatchupLink = "Open the matchup";
export { leftLeagueWords, setLineupLink, statusLineWords } from "../shared/words";
/** When his matchup starts: the first kickoff with a player of either side. */
export const startsWords = (kickoff: number) => `starts ${weekdayTimeWords(kickoff)}`;

export const THIS_GAMEWEEK_TITLE = "This gameweek";

/** The News panel: the commissioner's latest letter pinned on top, then the latest moves. */
export const NEWS_PANEL_TITLE = "News";

/** The right-hand column: the Premier League's gameweek, with whose players are in each match. */
export const premierLeagueTitle = (gameweek: number) => `Premier League, ${gameweekShort(gameweek)}`;
export const matchListLabel = (gameweek: number) => `${premierLeagueTitle(gameweek)}, matches with your players or your opponent's`;
export const youWords = "You";
export const themWords = "Them";
export const noMatchesWords = "Neither your players nor your opponent's play this gameweek.";
export const allFixturesLink = "All fixtures";
/** Your squad news: each player out or doubtful, with the feed's reason (S12.8), then each with no
 *  game (S12.61), then each fit man one booking from a ban (S12.63). */
export const SQUAD_NEWS_TITLE = "Your squad news";
export const noSquadNewsWords = "No news on your squad.";
export const RUN_LEAGUE_TITLE = "Run the league";
/** Run the league's lines (S12.17), each with its figure after it. */
export const runLeagueJobsLabel = "What the league needs";
export const runLeagueLoadingWords = "Loading what the league needs…";
export const noLineupWords = "Teams with no line-up yet";
/** Trades you may block, or can still vote on (S08.47), named as Trades' To review group. */
export const tradesToReviewWords = "Trades to review";
export const joinRequestsFigure = ({ joinRequests, joinRequestsCut }: RunLeagueJobs) => `${joinRequests}${joinRequestsCut ? "+" : ""}`;
export const teamNoManagerWords = "Team with no manager";
export const teamsNoManagerWords = "Teams with no manager";
/** One team with no manager is named; more are counted. */
export const noManagerJob = (teams: readonly string[]) =>
  teams.length === 1 ? { label: teamNoManagerWords, figure: teams[0] } : { label: teamsNoManagerWords, figure: `${teams.length}` };
/** Before the draft (S12.80): what his team still has to do first, each line opening where it is
 *  done, in Run the league's style. */
export const BEFORE_DRAFT_TITLE = "Before the draft";
export const beforeDraftLabel = "What to do before the draft";
export const nameTeamWords = "Name your team";
export const queuePlayersWords = "Queue up players";
export const howDraftWorksWords = "How the draft works";
/** The recap's panel while there is none to read, by where it stands (S12.88): the gameweek still to
 *  finish, the recap being written, a try at it failed with more to come, given up on, or never started. */
export const recapToComeWords = {
  waiting: (gameweek: number) => `Ready once every ${gameweekShort(gameweek)} match is final.`,
  writing: () => "Being written now.",
  late: () => "Running late. We'll keep trying.",
  failed: () => "Sorry, this one couldn't be written.",
  none: (gameweek: number) => noRecapWords(gameweek),
} as const satisfies Record<NonNullable<LeagueHome["recapToCome"]>, (gameweek: number) => string>;
/** The ▾ on a right-hand panel: it folds the panel away, and opens it again. */
export const foldLabel = (title: string) => `Hide ${title}`;
export const unfoldLabel = (title: string) => `Open ${title}`;

export const headToHeadsLabel = (gameweekName: string) => `${gameweekName}'s head-to-heads`;
export const noHeadToHeadsWords = {
  totalPoints: noHeadToHeadsTotalPointsWords,
  headToHead: `Head-to-heads are drawn once the league has ${fewestTeamsWords}.`,
} as const satisfies Record<LeagueHome["format"], string>;
export const byeWords = (teamName: string) => `${teamName}: bye`;

/** Under a table cut to its top rows: how many teams it has. */
export const partTableWords = (teams: number) => `Top ${TOP_ROWS} of ${teams}`;
/** The table screen's columns (form among them), with won, drawn and lost in one. */
export const columns = { ...tableColumns, record: { short: "W-D-L", long: "Won, drawn, lost" } } as const;
export const recordWords = ({ won, drawn, lost }: { won: number; drawn: number; lost: number }) => `${won}-${drawn}-${lost}`;
export { yourTeamWords } from "../shared/words";
export const wholeTableLink = "Whole table and fixtures";

/** The matchday's Vidiprinter, and its words before any line, the matchup's own. */
export { noCommentaryWords as noMatchdayLinesWords, VIDIPRINTER_TITLE } from "../shared/match/words";

/** The chip on the commissioner's latest letter, pinned on top of News. */
export const LETTER_TITLE = "From the commissioner";

/** The weekly recap (spec/12, League home): its panel, Read the recap's page, and the line under it
 *  once a score has changed since it was written (Craig, 6 Nov 2026). */
export const recapTitle = (gameweek: number) => `${gameweekShort(gameweek)} recap`;
export { readDraftReportLink, readRecapLink } from "../shared/words";
export const scoreChangedWords = "A score has changed since this recap was written.";
export const changedMatchupLink = "See the matchup";
export const loadingRecapWords = "Loading the recap…";
export const noRecapWords = (gameweek: number) => `No recap of Gameweek ${gameweek} yet.`;
/** Read the recap's page with no gameweek named (#1967): the latest recap, before it loads or with none. */
export const latestRecapTitle = "Latest recap";
/** The recap page's name in the browser tab, whichever gameweek it shows. */
export const RECAP_TAB_TITLE = "Recap";
export const noRecapYetWords = "No recap yet.";
export const backHomeLink = "Back to League home";

export const moreOnNewsLink = "More, on News";

/** League home's News tab (#1356): every team's moves, filtered, and the selected one's detail. */
export const NEWS_TITLE = "League news";
export { everyTeamWords, newestFirstWords } from "../shared/words";
export const newsLoadingWords = "Loading the moves…";
export const noNewsWords = "No moves yet.";
export const teamFilterLabel = "Team";
export const kindFilterLabel = "Move";
export const everyKindWords = "Every move";
export const olderMovesWords = "Older moves ›";
export const newsColumns = {
  when: { short: "When", long: "When" },
  kind: { short: "Move", long: "Move" },
  team: { short: "Team", long: "Team" },
  joined: { short: "In", long: "In" },
  left: { short: "Out", long: "Out" },
  note: { short: "", long: "Note" },
} as const;
export const newsTableLabel = "Every team's moves";
/** Each kind of move, in the Kind column and filter. */
export const newsKindWords = {
  playerDrafted: "Drafted",
  pickUndone: pickUndoneWords,
  playerAssigned: "Given by commissioner",
  playerMoved: "Moved",
  playerReleased: "Removed by commissioner",
  playerDropped: "Drop",
  playerClaimed: "Bid",
  playerPickedUp: "Signed",
  playerLostFromData: lostKindWords,
  tradeMade: "Trade",
} as const satisfies Record<NewsMove["kind"], string>;
/** When a move on Overview's News was made, after the gameweek it was for: "GW9, Sun 6.40pm". */
export const moveWhenWords = ({ at, gameweek }: Pick<LeagueHome["squadMoves"][number], "at" | "gameweek">, now: number) =>
  gameweek === null ? whenWords(at) : `${gameweekShort(gameweek)}, ${lastSeenWords(at, now)}`;
/** The selected move's day and gameweek: "Sat 31 Oct, GW8". */
export const moveDayWords = ({ at, gameweek }: Pick<NewsMove, "at" | "gameweek">) => (gameweek === null ? dateWords(at) : `${dateWords(at)}, ${gameweekShort(gameweek)}`);
/** Between a trade's two teams on its one line of the News table. */
export const tradeTeamsAndWords = "and";
/** What a trade's first team got for what it gave. */
export const swapWords = ({ gets, gives }: Extract<NewsMove, { kind: "tradeMade" }>) => `${andListWords(tradedNames(gets))} for ${andListWords(tradedNames(gives))}`;
export const fromTeamWords = (teamName: string) => `From ${teamName}`;
/** The selected move's detail: who got whom, who left whom, and where he went. */
export const gotWords = (teamName: string) => `${teamName} got`;
export const letGoWords = (teamName: string) => `Left ${teamName}`;
/** One who had left the Premier League when he was dropped says so, as nobody can bid for or sign
 *  him (S15.3). */
export const leftToWords = (toWaivers: boolean, gone: boolean) => (gone ? leftLeagueWords : toWaivers ? "Released" : "Back to the free agents");
/** A squad player the football data has lost (S15.22): in the line, then his row's note and the
 *  detail, as he stays on the team. */
const lostFromDataWords = (playerName: string, teamName: string) => `${playerName} left the football data but stays on ${teamName}`;
export { stillOnTeamWords } from "../shared/words";
export const lostLabelWords = (teamName: string) => `Out of the football data, still on ${teamName}`;
export const lostNoteWords = "Scores nothing until he's dropped";

/** League home's Calendar tab (#2683; docs/design/approved/home/, The Calendar tab): a UK month,
 *  Monday first, each day's events in its cell. Days and months are named as UTC reads the UK day
 *  each stands for. */
export const calendarLoadingWords = "Loading the month…";
export const ukTimeWords = "UK time";
export const todayWords = "Today";
const monthFormat = new Intl.DateTimeFormat(LOCALE, { month: "long", year: "numeric", timeZone: "UTC" });
/** "November 2026": the month's plate, and the label of the arrow stepping to it. */
export const monthWords = (firstDay: number) => monthFormat.format(firstDay);
const weekdayFormat = new Intl.DateTimeFormat(LOCALE, { weekday: "short", timeZone: "UTC" });
/** A column's head: "Mon". */
export const weekdayHeadWords = (day: number) => weekdayFormat.format(day);
const dayNameFormat = new Intl.DateTimeFormat(LOCALE, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
/** A day's cell, to a screen reader: "Monday 26 October". */
export const dayNameWords = (day: number) => dayNameFormat.format(day);
/** Each event's words: a gameweek shows only as its deadline (Craig, 18 Nov 2026: "Deadlines only"). */
export const calendarEventWords = {
  deadline: (gameweek: number) => `${gameweekShort(gameweek)} deadline`,
  draft: DRAFT_TITLE,
  waiverRun: BIDS_SETTLE_TITLE,
} as const;

export const noMovesWords = noNewsWords;
type SquadMove = LeagueHome["squadMoves"][number];
/** A squad move in a line: "Saka joined Kroos Control", or a trade as one: "Lions traded Saka to
 *  Tigers for Palmer and Rice" (#1491). */
export function moveWords(move: SquadMove): string {
  if (move.kind === "tradeMade") {
    return `${move.fromTeamName} traded ${andListWords(tradedNames(move.gives))} to ${move.toTeamName} for ${andListWords(tradedNames(move.gets))}`;
  }
  const { kind, playerName, teamName, fromTeamName } = move;
  switch (kind) {
    case "playerAssigned":
      return `${playerName} joined ${teamName}`;
    case "playerDrafted":
      return `${teamName} drafted ${playerName}`;
    case "pickUndone":
      return `${teamName}'s pick of ${playerName} was undone`;
    case "playerMoved":
      return `${playerName} moved from ${fromTeamName} to ${teamName}`;
    case "playerReleased":
      return `${playerName} was removed from ${teamName}`;
    case "playerDropped":
      return `${teamName} dropped ${playerName}`;
    case "playerClaimed":
      return wonBidWords(teamName, playerName);
    case "playerPickedUp":
      return `${teamName} signed ${playerName}`;
    case "playerLostFromData":
      return lostFromDataWords(playerName, teamName);
  }
}
