// What every screen says alike, in one place for Craig to change in the pull request. Its
// neighbours hold the rest by job: when things happen (when/words.ts), a match and its points
// (match/words.ts), and the controls' buttons, glyphs and heads (controls/words.ts).

import type { Availability, SidelineKind } from "../../convex/shared/playerAvailability";
import type { FlaggedStarter } from "../../convex/home/yourGameweek";
import { DRAFT_LIST_MOST } from "../../convex/draft/draftLimits";
import { AREA_PLAYER_WORDS, AREA_WORDS } from "../../convex/lineup/pitchWords";
import { POSITIONS, type LeaguePosition, type Position } from "../../convex/positions/positionTables";
import { LINE_NAMES, type Line } from "../../convex/shared/lineNames";
import type { TradedSide } from "../../convex/schema";
import { UNREAD_COUNTED } from "../../convex/mail/mailLimits";
import { andListWords, capitalised, LOCALE } from "../../convex/shared/moments";
import { countInWords, figureWords } from "../../convex/shared/numberWords";
import type { SquadWarning } from "../../convex/squads/squads";
import { FEWEST_TO_DRAW } from "../../convex/table/roundRobin";
import { gameweekShort, gameweekWords, seasonShortWords } from "./when/words";
import type { BookingLine } from "../../convex/shared/bookingLine";

/** A squad's row whose player the football sync doesn't hold, in place of his name: the Tactics
 *  tab has it from the server, which words it. */
export { unheldPlayerWords } from "../../convex/football/clubs/players";
/** Above a screen holding such a row (Craig, 31 Oct 2026, #323). */
export const unheldNoticeWords = "Some football data is missing, and the rows it affects say so. Tell the admin.";
/** News's and Transactions' note on the line for such a player (S15.22): he stays on his team. */
export const stillOnTeamWords = "Still on the team";
/** That line's kind, in News's and Transactions' Move column. */
export const lostKindWords = "Out of the data";
/** An undone draft pick's kind, in News's and Transactions' Move column, whoever undid it (S12.5). */
export const pickUndoneWords = "Pick undone";

/** The pitch's areas, as the rules screens name them: the server's refusals name them too. */
export { AREA_PLAYER_WORDS, AREA_WORDS };

/** In a starter's role's place while he stands out of position, on Tactics and the matchup (spec/05 `S05.104`). */
export const noRoleBonusWords = "No role bonus";

/** Each position by name, for a short code's hover (positionTables.ts has the codes). */
export const POSITION_NAMES: Record<Position, string> = {
  GK: "Goalkeeper",
  CB: "Centre-back",
  FB: "Full-back",
  WB: "Wing-back",
  CDM: "Defensive midfielder",
  CM: "Central midfielder",
  WM: "Wide midfielder",
  CAM: "Attacking midfielder",
  W: "Winger",
  SS: "Second striker",
  ST: "Striker",
};

/** A classic league's position by name, for its chip's hover (convex/shared/lineNames.ts has the codes). */
export const LINE_WORDS: Record<Line, string> = { GK: POSITION_NAMES.GK, DEF: "Defender", CM: "Midfielder", AM: POSITION_NAMES.CAM, FWD: "Forward" };

/** Every position a league shows by name: ours, and the classic ones we have no position for. */
export const LEAGUE_POSITION_NAMES: Record<LeaguePosition, string> = { ...LINE_WORDS, ...POSITION_NAMES };

/** The positions a league's players play, back to front, each by name: ours, or a classic league's (spec/22 `S22.22`). */
export const positionsPlayed = (classic: boolean): readonly { position: LeaguePosition; name: string }[] =>
  classic ? LINE_NAMES.map((position) => ({ position, name: LINE_WORDS[position] })) : POSITIONS.map((position) => ({ position, name: POSITION_NAMES[position] }));

/** What a role rewards and costs, in words, never figures (Craig, 2 Dec 2026): "Rewards tackles
 *  won and interceptions; costs dribbled past", on Tactics and in the Guide alike. */
export function roleStatsWords({ rewards, costs }: { rewards: readonly string[]; costs: readonly string[] }): string {
  const listed = (stats: readonly string[]) => andListWords(stats.map((stat) => stat.toLowerCase()));
  return `Rewards ${listed(rewards)}; costs ${listed(costs)}`;
}

/** What a screen says when a change or a read failed for any reason but the server's refusal (src/shared/refusal.ts):
 *  `outcome` is what that left, such as "nothing changed", in small letters as the preview says it mid-sentence. */
export const failedWords = (outcome: string) => `${outcome[0].toUpperCase()}${outcome.slice(1)}. Check your connection and try again.`;
/** When a change failed before the server could say why: the connection, or the server itself. */
export const changeFailedWords = failedWords("nothing changed");
/** Asking to be commissioner of a league with none, and the ask's vote once one runs (`AskToRun`; spec/01 S01.2, S01.3, S01.7). */
export const askToRunWords = "Ask to be commissioner";
export const askedToRunWords = "You asked to be commissioner. The league is voting.";
export const voteRunningWords = "A vote is running";

/** The bar a tab shows once a release is out that its code can't work with, and its button
 *  (spec/12, S12.13); a save the tab no longer sends, or that failed for it, says the same. */
export const newVersionWords = "A new version is out.";
export const reloadWords = "Reload";

/** What the live app shows when it was built with no Convex deployment to reach (liveApp.tsx). */
export const NO_CONVEX_URL = "VITE_CONVEX_URL isn't set, so the app can't reach Convex: `npm run setup` writes it to .env.local (docs/setup.md).";

/** How many men a lineup starts, said only while it is short of eleven: beside Tactics' Selection
 *  title and in Home's Your line-up (S12.76). Eleven is football's own. */
export const startingWords = (starting: number) => `${starting} starting`;
/** How many men an eleven is short, on Tactics and in Home's Your line-up alike (spec/05 `S05.99`,
 *  spec/12 `S12.81`): "A man short", "Two men short". */
export const menShortWords = (short: number) => (short === 1 ? "A man short" : `${capitalised(countInWords(short))} men short`);
/** A setting nobody has made yet. */
export const notSetWords = "Not set";
/** A limit's top end, on Player scoring's values and League settings' club limit. */
export const atMostWords = "At most";

/** The link from a player's panel to his card (Squad and Tactics). */
export const playerCardWords = "Player card";
/** A stat, as a column of stats or the choice of one is headed. */
export const STAT_WORD = "Stat";
/** The stats' column heads the draft list, My team's squad table and the match page share. */
export const statColumns = {
  appearances: { short: "MP", long: "Matches played" },
  goals: { short: "G", long: "Goals" },
  assists: { short: "A", long: "Assists" },
  cleanSheets: { short: "CS", long: "Clean sheets" },
  yellowCards: { short: "YC", long: "Yellow cards" },
  redCards: { short: "RC", long: "Red cards" },
} as const;
/** Stats' names Scouting, My team's squad and the match page's Player stats share. */
export const statNames = { minutes: "Minutes played", keyPasses: "Key passes", goalsConceded: "Goals conceded" } as const;
/** A squad table's name, as My team's and a trade's say it. */
export const squadTableLabel = (teamName: string) => `${teamName}'s squad`;
/** A count of players: "1 player", "12 players". */
export const playersCount = (count: number) => (count === 1 ? "1 player" : `${count} players`);
/** A stat per 90 minutes, at the head of its column. */
export const PER_NINETY_HEAD = "Per 90";
/** The players list, as Scouting and the draft room both title it and say it loading. */
export const PLAYERS_TITLE = "Players";
export const loadingPlayersWords = "Loading the players…";
/** The button that puts a player in the draft queue, in Scouting's shortlist and the draft room. */
export const addToQueueWords = "Add to queue";
/** What adding the whole shortlist to the draft queue did, as the queue's limit left it (Craig, 4 Nov 2026, on #1137). */
export function shortlistAddedWords(added: number, leftOut: number): string {
  const put = `${playersCount(added)} added to your queue.`;
  return leftOut === 0 ? put : `${put} ${leftOut} left out. A queue holds ${DRAFT_LIST_MOST} at most.`;
}
/** Last season's points' head, named by the season they are from; with none priced, "last season"
 *  (the draft list and Scouting). */
export const lastSeasonPointsColumn = (season: number | null) =>
  season === null ? { short: "Pts last season", long: "Points last season" } : pointsInSeasonColumn(season);
/** A season's points' head, named by the season: "Pts 26/27" (the draft list names this season's and
 *  last season's alike, `S04.58`). */
export const pointsInSeasonColumn = (season: number) => ({
  short: `Pts ${seasonShortWords(season)}`,
  long: `Points in ${seasonShortWords(season)}`,
});
/** A player's points, split as the Glossary names them on screen (Craig, 18 Nov 2026): what he
 *  earned for what he did, what his role added or took, and the two together in a match. */
export const STAT_POINTS_WORDS = "Stat points";
export const ROLE_POINTS_WORDS = "Role points";
export const TOTAL_WORDS = "Total";
export const SEASON_POINTS_WORDS = "Season points";
/** Why a player's season points are "—": none of his matches is priced, or, before the first
 *  match, he wasn't in last season's data. */
export const noPointsWords = "No points yet.";
/** While a club's squad, or a team's, is on its way. */
export const loadingSquadWords = "Loading the squad…";
/** A player's season points as a column, on My team's squad table and a trade's new offer. */
export const seasonPointsHead = { short: "Pts", long: "Points this season" };
/** A breakdown's role line, on the player card and the matchup: "Role points, Attacking full-back". */
export const roleLineLabel = (name: string) => `${ROLE_POINTS_WORDS}, ${name}`;
export const notLastSeasonWords = "No points. He isn't in last season's data.";
/** Why a player's season points are "—": none priced yet, or not in last season's data. */
export const noSeasonPointsWords = (pointsSeason: number | null) => (pointsSeason === null ? noPointsWords : notLastSeasonWords);
/** The stat box's groups (src/ui/StatBox.tsx; spec/19, `S19.5`): first the stats the site's set
 *  scores, then any own stat it doesn't (spec/14, Own stats; #910), then the feeds' others by kind
 *  (src/ui/statKinds.ts), in this order. */
export const scoredGroupWords = "Scored";
export const ownStatsGroupWords = "The site's own stats";
export const statKindWords = {
  attacking: "Attacking",
  passing: "Passing",
  defending: "Defending",
  goalkeeping: "Goalkeeping",
  discipline: "Discipline",
  other: "Other",
};

/** Every number a screen shows, with the one minus sign: "−3", and signed, "+4". */
export { figureWords, signedWords } from "../../convex/shared/numberWords";

/** A count with its thousands marked: "3,012". */
export const thousandsWords = (count: number) => count.toLocaleString(LOCALE);

/** A figure not there yet, such as points before a match's record has arrived. */
export const noFigureWords = "–";
/** In a figure's place while it is on its way, which is never the dash (spec/12 `S12.112`). */
export const figureLoadingWords = "…";
/** A figure, or the dash while there is none. */
export const figureOrNone = (points: number | null) => (points === null ? noFigureWords : figureWords(points));
/** What a screen reader and the hover say of data not held yet (Craig, 18 Nov 2026). */
export const notYetWords = "not yet available";
/** A placeholder's name, for screen readers and the hover: "News notes: not yet available". */
export const notHeldLabel = (what: string) => `${what}: ${notYetWords}`;
/** A player no team in the league owns. */
export const freeAgentWords = "Free agent";
/** One up for bids, where only his state shows, not when the bids settle. */
export const waiversWords = "Released";
/** Where his Suits stars would be, on Scouting and his card, until he is yours or your scout has
 *  reported on him (spec/19, Role stars). */
export const suitsHiddenWords = "Shows once you scout him";
/** The bids, the waiver order and the runs, as My team, League settings and the league's home say them, who bids first under reverse table
 *  order, by the player card's bid and on Scouting's Released line, and "bid" or "bids" after a count (Glossary: bid order; spec/08). */
export const BIDS_TITLE = "Bids";
export const BID_ORDER_TITLE = "Bid order";
export const BIDS_SETTLE_TITLE = "Bids settle";
export const bottomBidsFirstWords = "Bottom of the table bids first.";
/** After a points figure, short: "18 pts", "1 pt". */
export const pointsShortWords = (points: number) => (points === 1 ? "pt" : "pts");
export const bidsWord = (bids: number) => (bids === 1 ? "bid" : "bids");
/** The drop box's first choice, on a waiting bid and the player card's bid alike: the player comes in and nobody goes. */
export const dropNobodyWords = "Nobody";
/** Its first choice once the squad is full, until he names who goes (`S08.19`). */
export const chooseDropWords = "Choose who to drop";
/** Between the items of a short list in a line: a player's positions, "DM, CM". */
export const listSeparator = ", ";
/** How a list of moves runs, on the league's News tab and My team's history alike. */
export const newestFirstWords = "Newest first";
/** The choice that shows every team's, on the News tab's filter and the commissioner's bids alike. */
export const everyTeamWords = "Every team";
/** The reader's own squad, on the draft's pick panel and the trades alike. */
export const YOUR_SQUAD_TITLE = "Your squad";
/** The bench's title, on Tactics and under a matchup's lineup alike. */
export const BENCH_TITLE = "Bench";

/** The fewest teams a league's fixtures are drawn for, as a sentence says it: "two teams". */
export const fewestTeamsWords = `${countInWords(FEWEST_TO_DRAW)} teams`;
/** Why a league playing total points has no head-to-heads, on the matchup and league home alike. */
export const noHeadToHeadsTotalPointsWords = "The league plays total points, so it has no head-to-heads.";

const ordinals = new Intl.PluralRules(LOCALE, { type: "ordinal" });
const ORDINAL_ENDS: Record<Intl.LDMLPluralRule, string> = { zero: "th", one: "st", two: "nd", few: "rd", many: "th", other: "th" };
/** A place in a table or an order: "1st", "22nd", "13th" (My team, league home, the draft). */
export const placeWords = (place: number) => `${place}${ORDINAL_ENDS[ordinals.select(place)]}`;

/** A draft pick's slot, as the board writes it: round 4's 3rd pick is "4.03" (the draft room and
 *  the Table's Draft tab). */
export const slotWords = (round: number, pickInRound: number) => `${round}.${String(pickInRound).padStart(2, "0")}`;
/** A pick the draft made for a team, which the whole league sees (Craig, 5 Nov 2026, on #1100). */
export const autoWords = "auto";

/** Said to someone who runs no team in the league, such as a commissioner who doesn't play, on
 *  My team's tabs, the trade pages and the matchup alike. */
export const noTeamWords = "You don't run a team in this league.";

/** Where a team has no manager, on the squads page and the commissioner's teams panel alike. */
export const noManagerWords = "No manager";

/** The "Find a player" panel, on the admin's dashboard and the squads page alike; each says its own hint. */
export const findTitle = "Find a player";
export const findLabel = "Name";
export const searchingWords = "Searching…";
/** A player no feed, label or start has given a position. */
export const noPositionWords = "No position yet";
export const noneFoundWords = "No player of that name in the Premier League.";
export const foundListLabel = "Players found";

/** The auto team on screen is "Away mode" (Glossary, Craig, 18 Nov 2026: testers read "Auto team"
 *  as the draft's auto-pick): the switch's name on My team and Squads. */
export const awayModeWords = "Away mode";
/** A team in Away mode (spec/09, The auto team): its chip on the table and the matchup. */
export const autoTeamWords = "Away";
/** What Away mode does, in one line: the hover on its chip and on My team's reading (Craig, 18 Nov 2026). */
export const awayModeHoverWords = "Keeps your last line-up while you're away.";
/** What Away mode does (spec/09), in full, by the switch in My team's Settings. */
export const autoTeamWhatWords = "Keeps your last line-up. If anyone in your XI is out, the first bench player who fits comes in. It never signs or drops anyone, and you can't trade while it's on.";

/** A traded draft pick, named by the team whose pick it is: "Pickford Pirates' round 4 pick"
 *  (docs/design/approved/team-transactions/). */
export const tradedPickWords = (round: number, teamName: string) => `${possessive(teamName)} round ${round} pick`;
/** A team's name owning something: "Hull Hearts'", "Lions'", "Bob's" as it is, "Ann's XI's". */
export const possessive = (name: string) => (name.endsWith("'s") ? name : name.endsWith("s") ? `${name}'` : `${name}'s`);
/** One side of a trade that went through, each of its players and picks by name (#1491). */
export const tradedNames = ({ players, picks }: TradedSide): string[] => [
  ...players.map(({ playerName }) => playerName),
  ...picks.map(({ round, teamName }) => tradedPickWords(round, teamName)),
];
/** The other side of a trade: "With Hull Hearts". */
export const withTeamWords = (teamName: string) => `With ${teamName}`;
/** A traded pick made by the team it was traded to: "via Bale Out" (the draft and the trades). */
export const viaWords = (team: string) => `via ${team}`;

/** The top menu's sections and Home's, My team's and Trades' tabs (src/frame/menu.ts), and the
 *  titles of the pages other screens name: the table, Mail and the draft. */
export const menuWords = {
  home: "Home",
  overview: "Overview",
  news: "News",
  calendar: "Calendar",
  myTeam: "My team",
  tactics: "Tactics",
  squad: "Squad",
  /** My team's tab of its matchups (Craig, 18 Nov 2026); its key and route keep "fixtures". */
  fixtures: "Matchups",
  transactions: "Signings",
  /** My team's tab for its name and colours (S12.32). */
  settings: "Settings",
  matchup: "Matchup",
  table: "Table",
  scouting: "Scouting",
  trades: "Trades",
  offers: "Offers",
  newOffer: "New offer",
  football: "Football",
  mail: "Mail",
  draft: "Draft",
} as const;
/** The real competitions a league can play, by name. */
export { PREMIER_LEAGUE_NAME as PREMIER_LEAGUE_TITLE, SCOTTISH_PREMIERSHIP_NAME as SCOTTISH_PREMIERSHIP_TITLE } from "../../convex/football/competitionNames";
/** One of what a match's marks and a classic league's scoring count. */
export const matchEventWords = { goal: "Goal", assist: "Assist", yellowCard: "Yellow card", redCard: "Red card", ownGoal: "Own goal", cleanSheet: "Clean sheet" } as const;
export const TABLE_TITLE = menuWords.table;
export const MAIL_TITLE = menuWords.mail;
/** The way to a gameweek's recap, from League home's recap and a recap letter in Mail (S16.2). */
export const readRecapLink = "Read the recap";
/** The way to the draft report once the draft is over, from the "draft is over" letter, Home and
 *  the finished draft room (S04.84). */
export const readDraftReportLink = "Read the draft report";
export const DRAFT_TITLE = menuWords.draft;
/** While the draft loads, in the draft room and on the Table page's Draft tab. */
export const draftLoadingWords = "Loading the draft…";
/** How the draft stands, beside the draft room's title, and in Home's first box once it has started (S12.22). */
export const stateWords = { waiting: "Not started", live: "Live", paused: "Paused", ending: "Ending", over: "Over" } as const;

/** The menu's and the plate's unread count: past UNREAD_COUNTED, that number and a "+" (S16.6). */
export const unreadFigure = (unread: number) => (unread > UNREAD_COUNTED ? `${UNREAD_COUNTED}+` : `${unread}`);
/** The tabs on Mail's plate and Home's Mail panel, All | Needs you | Unread (S16.3), Needs you and
 *  Unread with their counts. */
export const MAIL_TABS = ["all", "needsYou", "unread"] as const;
export type MailTab = (typeof MAIL_TABS)[number];
export const allWords = "All";
export const needsYouWords = "Needs you";
/** A tab with how many it holds: "Needs you (2)", "Offers (4)". */
export const countedTabWords = (tab: string, count: number | string) => `${tab} (${count})`;
export const needsYouCountWords = (count: number) => countedTabWords(needsYouWords, count);
export const unreadCountWords = (unread: number) => countedTabWords("Unread", unreadFigure(unread));
export const mailTabWords = (unread: number, needsYou: number): Record<MailTab, string> => ({
  all: allWords,
  needsYou: needsYouCountWords(needsYou),
  unread: unreadCountWords(unread),
});
export const noUnreadWords = "No unread letters.";
export const nothingNeedsYouWords = "Nothing needs you.";
/** Over the draft's order, and the line that says it isn't set. */
export const draftOrderWords = "Draft order";
/** Over the join requests a league's runners answer, and the count of them. */
export const joinRequestsWords = "Join requests";
/** What a man's availability says of him (spec/06, Availability). */
export const AVAILABILITY_WORDS: Record<Availability, string> = { out: "Out", doubtful: "Doubtful", available: "Available" };
/** What a row says of whether he can play: null for one the football sync doesn't hold. */
export type HisFlag = {
  availability: Availability | null;
  availabilityReason: string | null;
  /** What keeps him out, injury or suspension (S06.16), null unless he is out; absent where a read
   *  doesn't send it, which shows the cross. */
  sidelineKind?: SidelineKind | null;
  /** His club has no match in the gameweek still to play, and he can play (S05.57); absent where a
   *  read sends only men out or doubtful. */
  noGame?: boolean;
  /** His booking line while he is one booking from a ban (S05.60), null otherwise; absent where a
   *  read doesn't send it. */
  oneBookingAway?: BookingLine | null;
};
/** Whether he can play, out or doubtful with the feed's reason where there is one, "Out: Hamstring
 *  Injury - Expected back 22 Nov" (S12.8); null for a man who is available, or whom the football sync
 *  doesn't hold. */
export const flagWords = ({ availability, availabilityReason }: HisFlag) =>
  availability === null || availability === "available" ? null : withReasonWords(AVAILABILITY_WORDS[availability], availabilityReason);
/** A man with no match in the gameweek still to play, on his grey chip's hover (S05.57). */
export const noGameWords = "No game";
/** What his status chip says on hover: his flag's words, else no game; null for no chip. */
export const chipWords = (flag: HisFlag) => flagWords(flag) ?? (flag.noGame === true ? noGameWords : null);
/** Whether he wears any status chip: his mark, or the yellow card one booking from a ban (S05.60). */
export const hasChips = (flag: HisFlag) => chipWords(flag) !== null || (flag.oneBookingAway ?? null) !== null;
/** His bookings this season against the next limit still to come (spec/05 S05.60), on his card and
 *  his yellow card chip's hover: "4 bookings, ban at 5 before GW19", "14 bookings, ban at 15" for
 *  one that runs all season, and the club's match while that match has no gameweek. */
export function bookingsWords({ bookings, banAt, byClubMatch, gameweek }: BookingLine): string {
  const count = `${bookings} ${bookings === 1 ? "booking" : "bookings"}, ban at ${banAt}`;
  if (byClubMatch === null) return count;
  return gameweek === null ? `${count} by his club's ${placeWords(byClubMatch)} match` : `${count} before ${gameweekShort(gameweek)}`;
}
/** The line beside his status chip: his mark's words, else his bookings where the yellow card is his only
 *  chip (S12.8, S12.61, S12.63, S05.60); null for one with no chip. */
export const statusLineWords = (flag: HisFlag) => chipWords(flag) ?? (flag.oneBookingAway ? bookingsWords(flag.oneBookingAway) : null);
/** A man out or doubtful in one word: a doubt's status chip where it has room, and the chip on Mail's
 *  letter about a flagged starter (S16.7), as their approved pictures say it. */
export const doubtKindWords = "Doubt";
/** What he is, with why where there is a reason. */
const withReasonWords = (what: string, reason: string | null) => (reason === null ? what : `${what}: ${reason}`);
/** A doubtful or out starter, a Needs you item opening Tactics (S16.7). */
export const starterNeedsYouWords = (name: string, availability: FlaggedStarter["availability"]) => `${name} is ${availability} and starts`;
/** The same on the top bar's Continue, which has room for a couple of words: "Saka doubtful". */
export const starterOnContinueWords = ({ name, availability }: FlaggedStarter) => `${name} ${availability}`;
/** The flagged starters Home's Mail panel and Mail list under Needs you (S16.7), each in its words. */
export const startersNeedingYou = (flagged: readonly FlaggedStarter[]) =>
  flagged.map(({ playerCode, name, availability }) => ({ playerCode, words: starterNeedsYouWords(name, availability) }));
export type StarterNeedingYou = ReturnType<typeof startersNeedingYou>[number];

/** The league's table, on the table screen, league home, My team and the matchup alike: said
 *  while every team has played nothing, the row of the viewer's team, and the league average. */
export const noResultsWords = "No results yet.";
export const yourTeamWords = "Your team";
/** The reader's own team among others: "Saka Potatoes (you)". */
export const youTagWords = " (you)";
export const teamAndYouWords = (name: string) => `${name}${youTagWords}`;
/** Two of the table's columns, which League settings' tie-breaks name too (spec/03, S03.2). */
export const pointsForWords = "Points for";
export const pointsAgainstWords = "Points against";
export const leagueAverageWords = "League average";
/** A gameweek that can't be scored (the table and My team). */
export const unscoredWords = (gameweek: number, reason: string) =>
  `${gameweekWords(gameweek)} doesn't count in the table. It couldn't be scored: ${reason}.`;


/** A trade review rule by name, as League settings offers it and a trade's Review fact says it. */
export const commissionerVetoWords = "Commissioner can stop trades";
export const leagueVoteWords = "League can stop trades";
/** Trades' Offers group of accepted trades under review, and League settings' widget of them. */
export const inReviewWords = "In review";

/** A player who has left the Premier League, one line on every screen and letter (S12.70). */
export { leftLeagueWords } from "../../convex/mail/waiverLetterWords";

/** Each squad limit the league's rules set that a squad breaks: they warn, never block (spec/15),
 *  on Squads and the trades alike. */
export function warningWords(warning: SquadWarning): string {
  switch (warning.kind) {
    case "overMaximum":
      return `${warning.players} players. The league allows ${warning.maximum} at most.`;
    case "underMinimum":
      return `${warning.players} players. The league needs at least ${warning.minimum}.`;
    case "overClubMaximum":
      return `${warning.players} from ${warning.clubShortName}. The league allows ${warning.maximum} from one club.`;
    case "underAreaMinimum":
      return `${AREA_WORDS[warning.area]}: ${warning.minimum - warning.players} short. The league needs at least ${warning.minimum}.`;
  }
}

/** The link to the Tactics tab to set a line-up: League home's matchup panel, the Squad tab's Your XI and the top bar's next job. */
export const setLineupLink = "Set line-up";

/** The way to the scoring changes page (src/patches/), from its banner and the scoring screens, and
 *  what they say before the first change. */
export const patchNotesLinkWords = "Scoring changes";
export const noVersionsWords = "No scoring changes yet.";

/** After a figure, the most there can be: "14 of 15" (Squads' players, the invites page's teams). */
export const ofMostWords = (most: number) => ` of ${most}`;
