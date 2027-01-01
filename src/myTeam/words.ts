// What My team's tabs say, in one place for Craig to change in the pull request.

import { LOCALE } from "../../convex/shared/moments";
import { countInWords } from "../../convex/shared/numberWords";
import { monthStart, monthWords } from "../../convex/table/awardWords";
import { NEXT_MATCHES_SHOWN } from "../../convex/squads/squadLimits";
import { NOT_PLAYING_GAMEWEEKS } from "../../convex/scouting/periods";
import { lineupRefusals } from "../../convex/lineup/lineupWords";
import { playerLeftLeagueWords } from "../../convex/mail/tradeLetterWords";
import { fewestTeamsWords, lostKindWords, menuWords, pickUndoneWords, stillOnTeamWords, withTeamWords } from "../shared/words";
import { versusWords } from "../shared/match/words";
import { gameweekColumn, gameweekShort } from "../shared/when/words";
import type { TeamTransactions } from "./seam";
import { TEAM_NAME_MAX } from "../../convex/leagues/leagueLimits";
import type { TeamColour } from "../../convex/shared/teamColours";

export { figureOrNone, figureWords, noFigureWords, placeWords, statusLineWords, tradedPickWords } from "../shared/words";
export { shortThenLongName } from "../shared/controls/words";
export { liveWords, versusWords } from "../shared/match/words";
export { dateWords, whenWords } from "../shared/when/words";

// A team's awards, on its page and My team's header band (spec/09, Awards, S09.8).

/** The reading's head over a team's awards. */
export const awardsHead = "Awards";
const awardMonthFormat = new Intl.DateTimeFormat(LOCALE, { timeZone: "UTC", month: "short" });
/** An award, as the spec says it: "Manager of the Month, Oct", from its month kept as "2026-10". */
export const awardWords = (month: string) => `Manager of the Month, ${awardMonthFormat.format(monthStart(month))}`;
/** Its hover, with the year: "Manager of the Month, October 2026". */
export const awardLong = (month: string) => `Manager of the Month, ${monthWords(month)}`;
/** Under the newest awards, once there are more than the reading lists, opening the rest (S09.8): "and 4 more". */
export const moreAwardsWords = (count: number) => `and ${count} more`;

// What the Squad and Tactics tabs' tables and panels both say (#1042).

export { difficultyNotRatedWords, nextFixtureShort, noMatchThisWeekWords as blankWeekWords } from "../shared/match/words";
/** A match's hover: "Chelsea, at home, Sat 5 Sep, 3pm". */
export const nextFixtureLong = (opponent: string, home: boolean, kickoff: string) => `${opponent}, ${home ? "at home" : "away"}, ${kickoff}`;
export const noNextFixtureWords = "No match with a kick-off time yet.";
/** The last gameweek's points column, where the head can't name the gameweek. */
export const lastPointsLong = "Points last gameweek";
/** A points column's hover, naming the gameweek. */
export const lastGameweekLong = (gameweek: number) => `Points in gameweek ${gameweek}`;
/** A match whose kickoff time FPL hasn't set yet, in its hover. */
export const noKickoffWords = "kick-off time not set";
/** A points cell with no figure: none of his matches is priced yet. */
export { noPointsWords } from "../shared/words";
/** A player panel's Last GW block (S12.44): its bar, then his last gameweek's lines, or why there
 *  are none. */
export const LAST_GAMEWEEK_HEAD = "Last GW";
export const lastGameweekLoadingWords = "Loading his last gameweek…";
export const notInLineupWords = (gameweek: number) => `Not in your line-up for ${gameweekShort(gameweek)}.`;
export const lastGameweekUnscoredWords = (reason: string) => `His points can't be worked out (${reason}).`;
export { noMatchBreakdownWords } from "../shared/match/words";
/** A bench place's short name, first sub S1. */
export const benchShort = (place: number) => `S${place}`;
/** A squad row's next matches, as a head says it: "Next 3", and in full. */
export const nextMatchesShort = `Next ${NEXT_MATCHES_SHOWN}`;
export const nextMatchesLong = `Next ${countInWords(NEXT_MATCHES_SHOWN)} matches`;

/** The Matchups tab (#365; Craig, 18 Nov 2026: its route and names in code keep "fixtures"). */
export const FIXTURES_TITLE = menuWords.fixtures;
export const fixturesLoadingWords = "Loading your matchups…";
export const fixturesTableLabel = (teamName: string) => `${teamName}'s matchups`;
export const resultsTableLabel = (teamName: string) => `${teamName}'s results`;
export const fixtureColumns = {
  gameweek: gameweekColumn,
  date: { short: "Date", long: "Deadline day" },
  opponent: { short: "Opponent", long: "Opponent" },
  now: { short: "Now", long: "Opponent's place in the table" },
  next: { short: "", long: "Next" },
  result: { short: "Result", long: "Your points v your opponent's" },
} as const;
/** The panels' titles and what their plates say beside them (the approved picture). */
export const RESULTS_TITLE = "Results";
export const toPlayWords = (count: number) => `${count} to play`;
export const nextGameWords = "Next";
export const nextGameTitle = (gameweek: number, opponent: string) => `${gameweekShort(gameweek)} ${versusWords} ${opponent}`;
export const deadlineWords = "Deadline";
export const theirFormWords = "Their form";
export const matchupMoreWords = "Matchup";
export const SEASON_TITLE = "Season";
export const tableMoreWords = "Table";
export const byeWords = "Bye";
export { leagueAverageWords, unscoredWords } from "../shared/words";
export const totalPointsWords = "This league plays total points, so there are no matchups.";
export const noFixturesWords = `No matchups yet. They're drawn once the league has ${fewestTeamsWords} and a gameweek to play.`;

/** The Transactions tab (#366). */
export const TRANSACTIONS_TITLE = menuWords.transactions;
export const transactionsLoadingWords = "Loading your signings…";
export const transactionsTableLabel = (teamName: string) => `${teamName}'s signings`;
/** History's columns (the team-transactions picture): what came in and what went out, and who. */
export const transactionColumns = {
  when: { short: "Date", long: "Date" },
  kind: { short: "Move", long: "Move" },
  in: { short: "In", long: "In" },
  out: { short: "Out", long: "Out" },
  by: { short: "By", long: "Who made it, or the other team in a trade" },
} as const;
type Transaction = TeamTransactions["transactions"][number];
/** The kinds History's Show keys pick between (#1031): a commissioner's assignments, moves and
 *  releases are all Assigned. */
export const historyShows = ["all", "claims", "freeAgents", "drops", "trades", "assigned"] as const;
export type HistoryShow = (typeof historyShows)[number];
export const historyShowWords: Record<HistoryShow, string> = { all: "All", claims: "Bids", freeAgents: "Free agents", drops: "Drops", trades: "Trades", assigned: "By commissioner" }; // one-home-ok: My team's own filter; a feature never imports another's words
export const historyShowLabel = "Show";
/** What a transaction is listed as: a Show key's kind, or a draft pick, an undone one or a player
 *  the football data has lost (S15.22), which have no key of their own and show under All. */
type ListedAs = Exclude<HistoryShow, "all"> | "drafted" | "undone" | "lostFromData";
/** What each kind is listed as. */
export const showOf: Record<Transaction["kind"], ListedAs> = {
  drafted: "drafted",
  undone: "undone",
  lostFromData: "lostFromData",
  claimed: "claims",
  pickedUp: "freeAgents",
  dropped: "drops",
  traded: "trades",
  assigned: "assigned",
  movedIn: "assigned",
  movedOut: "assigned",
  released: "assigned",
};
/** A transaction's Kind cell. */
export const transactionKindWords: Record<ListedAs, string> = {
  drafted: "Drafted",
  undone: pickUndoneWords,
  claims: "Bid",
  freeAgents: "Signed",
  drops: "Drop",
  trades: "Trade",
  assigned: "By commissioner",
  lostFromData: lostKindWords,
};
/** Who made a transaction, as By says it: "You", or whoever did, with where a commissioner's move
 *  took him ("Gareth, to Hull Hearts"; "Gareth, out for bids" for a release once the draft is
 *  over, S15.21; "Gareth. Kudus left the Premier League." for one who had left, S15.3, S12.75). A trade's By names the other team. */
export function transactionByWords(transaction: Transaction): string {
  if (transaction.kind === "traded") return withTeamWords(transaction.otherTeamName);
  // Nobody did it: the football data lost him, and he stays on the team (S15.22).
  if (transaction.kind === "lostFromData") return stillOnTeamWords;
  const by = transaction.yours ? "You" : transaction.by;
  switch (transaction.kind) {
    case "movedIn":
      return `${by}, from ${transaction.otherTeamName}`;
    case "movedOut":
      return `${by}, to ${transaction.otherTeamName}`;
    case "released":
      // Nobody can bid for a man who has left, so he isn't out for bids, whatever he was filed as (S15.3).
      // Beside the manager, the line names the player, or it reads as if the manager left (S12.75).
      if (transaction.gone === true) return `${by}. ${playerLeftLeagueWords(transaction.playerName)}`;
      return transaction.toWaivers === true ? `${by}, out for bids` : `${by}, to free agency`;
    default:
      return by;
  }
}
export const noTransactionsWords = "No moves yet."; // one-home-ok: My team's own empty line; a feature never imports another's words
/** History under a Show key holding none of the team's. */
export const noneShownWords = "None of this kind.";
/** Said when the league holds more squad moves than the tab reads (convex/squads/teamTransactions.ts). */
export const transactionsCutWords = "Showing the most recent moves.";

// The Settings tab (S12.32, S12.33; docs/design/approved/team/, README "Settings").

export const TEAM_SETTINGS_TITLE = "Team settings";
export const teamSettingsLoadingWords = "Loading the team's settings…";
/** The panel beside them: how the team will look. */
export const PREVIEW_TITLE = "Preview";
/** Over another team's settings, for the admin (the approved 1440-settings-admin.png). */
export const adminEditingWords = "Editing as the admin";
export const teamNameLabel = "Team name";
export const teamNameLimitWords = `Up to ${TEAM_NAME_MAX} characters`;
/** On the name's edge when another team in the league has it (spec/13, Teams). */
export const nameTakenWords = "That name's taken. Pick another.";
/** The three colour rows, first to third. */
export const colourSlotLabels = ["Main colour", "Second colour", "Third colour"] as const;
/** The Second and Third rows' empty choice. */
export const noColourWords = "None";
/** By the Third row while Second is on None. */
export const secondFirstWords = "Pick a second colour first";
/** By Save while the team's colours are still the random ones it started on (S12.33). */
export const randomColoursWords = "Random, not saved yet";
export const saveSettingsWords = "Save";
export const discardSettingsWords = "Discard";
/** Beside Save once the name or colours have saved, until the next change (S12.78). */
export { savedBesideWords as teamSettingsSavedWords } from "../shared/controls/words";
/** Each palette colour's name, beside its row. */
export const teamColourNames: Record<TeamColour, string> = {
  red: "Red",
  maroon: "Maroon",
  claret: "Claret",
  orange: "Orange",
  yellow: "Yellow",
  green: "Green",
  darkGreen: "Dark green",
  teal: "Teal",
  skyBlue: "Sky blue",
  royalBlue: "Royal blue",
  navy: "Navy",
  purple: "Purple",
  pink: "Pink",
  grey: "Grey",
  black: "Black",
  white: "White",
};

/** When every gameweek the league plays has begun: Squad's eleven and Tactics say it alike. */
export const seasonOverWords = lineupRefusals.seasonOver;
/** Tactics before the draft and during it, in place of the pitch (spec/05 `S05.106`). */
export const stillToDraftWords = lineupRefusals.stillToDraft;

/** The tag after the name of a man with no minutes in his club's last few finished gameweeks
 *  (spec/05 `S05.83`), and its hover. */
export const notPlayingWords = `No minutes in ${NOT_PLAYING_GAMEWEEKS}`;
export const notPlayingLabel = `No minutes in his club's last ${NOT_PLAYING_GAMEWEEKS} gameweeks`;

// A commissioner running no team in his league (S13.23).

/** The button that makes his team in one press. */
export const makeYourTeamWords = "Make your team";
