// What My team's Squad tab says (#364; its approved picture, docs/design/approved/team-squad), in
// one place for Craig to change in the pull request.

import { LANE_WORDS } from "../../../convex/lineup/pitchWords";
import type { Lane } from "../../../convex/lineup/pitch";
import { shownPosition } from "../../../convex/positions/positionTables";
import { failedWords, menuWords, notHeldLabel, playersCount, ROLE_POINTS_WORDS, seasonPointsHead, statColumns, statNames } from "../../shared/words";
import { gameweekShort, gameweekWords } from "../../shared/when/words";
import { benchShort, lastPointsLong, nextMatchesLong, nextMatchesShort, seasonOverWords } from "../words";

export { figureOrNone, figureWords, signedWords, playerCardWords } from "../../shared/words";
export { gameweekShort, gameweekWords } from "../../shared/when/words";
export { leftLeagueWords as goneWords } from "../../shared/words";
export { benchShort, noPointsWords } from "../words";

export const SQUAD_TITLE = menuWords.squad;
export const squadLoadingWords = "Loading your squad…";
export const noSquadWords = "Your squad is empty.";
/** Another team's squad, read-only (#1027). */
export const otherSquadLoadingWords = "Loading their squad…";
export const otherSquadEmptyWords = "Their squad is empty.";

/** The table's plate: its views (the README's view picker), and how full the squad is. */
export const squadViews = ["stats", "schedule", "rules"] as const;
export type SquadView = (typeof squadViews)[number];
export const squadViewWords: Record<SquadView, string> = { stats: "Stats", schedule: "Schedule", rules: "Rules" };
export const squadViewLabel = "View";
/** "20 of 20"; with no maximum, how many he holds. */
export function squadCountWords(players: number, maximum: number | null): string {
  return maximum === null ? playersCount(players) : `${players} of ${maximum}`;
}

/** The Schedule view (#1006): his club's matches in each of the next six gameweeks. */
export const scheduleTableLabel = (teamName: string) => `${teamName}'s schedule`;
/** A gameweek's head: "GW10", named in full in its tooltip. */
export const scheduleGameweekWords = (gameweek: number) => ({ short: gameweekShort(gameweek), long: gameweekWords(gameweek) });
/** A blank week's cell: his club has no match in it. */
export { blankWeekWords } from "../words";
export const noScheduleWords = "No matches left. The season is over.";

/** The Rules view (#1006): one row per limit, each naming the players it counts. */
export const rulesTableLabel = (teamName: string) => `${teamName}'s squad limits`;
export const rulesColumns = {
  limit: { short: "Rule", long: "Rule" },
  held: { short: "You have", long: "You have" },
  allowed: { short: "League's limit", long: "League's limit" },
  status: { short: "Over or short", long: "Over or short" },
  players: { short: "Players", long: "Players" },
} as const;
export const squadSizeWords = "Squad size";
export const clubLimitWords = (club: string) => `From ${club}`;
export const betweenWords = (minimum: number, maximum: number) => `${minimum} to ${maximum}`;
export const atLeastWords = (minimum: number) => `at least ${minimum}`;
export const atMostWords = (maximum: number) => `at most ${maximum}`;
/** How far outside a limit the squad is: "1 over", "2 short". */
export const overWords = (by: number) => `${by} over`;
export const shortWords = (by: number) => `${by} short`;
/** Players the football sync no longer holds: counted, with no name to show. */
export const unnamedWords = (count: number) => `and ${count} missing`;
export const noLimitsWords = "The league sets no squad limits.";

export { squadTableLabel } from "../../shared/words";
/** His season total is the one his card and Scouting show, so it leaves out what his roles earned (S12.52). */
export const withoutRolePointsWords = "without role points";
export const squadColumns = {
  number: { short: "No", long: "Squad number" },
  positions: { short: "Pos", long: "Positions, main first" },
  player: { short: "Player", long: "Player" },
  season: { short: seasonPointsHead.short, long: `${seasonPointsHead.long}, ${withoutRolePointsWords}` },
  last: { short: "Last", long: lastPointsLong },
  appearances: statColumns.appearances,
  minutes: { short: "Mins", long: statNames.minutes },
  goals: statColumns.goals,
  assists: statColumns.assists,
  cleanSheets: statColumns.cleanSheets,
  saves: { short: "Sv", long: "Saves" },
  yellowCards: statColumns.yellowCards,
  redCards: statColumns.redCards,
  next: { short: nextMatchesShort, long: nextMatchesLong },
} as const;
export { lastGameweekLong } from "../words";
/** A row's button, which opens his season panel. */
export const openPanelLabel = (name: string) => `${name}'s season`;
/** A bench player's row says so to screen readers, as his muted name says it on screen. */
export const benchWords = "on the bench";

/** A stat cell while no season's stats are held. */
export const noStatsWords = "No stats yet.";

/** His season panel (the README's interaction notes). */
export const closePanelLabel = (name: string) => `Close ${name}'s season`;
export const panelPlateWords = (club: string, number: number | null) => (number === null ? club : `${club}, No ${number}`);
export { THIS_SEASON } from "../../shared/when/words";
export const panelRows = {
  number: "Squad number",
  points: "Points",
  form: "Form",
  started: "Started",
  rolePoints: ROLE_POINTS_WORDS,
  plays: "Plays",
  bestRole: "Best role",
  next: nextMatchesShort,
} as const;
export const seasonWords = "Season";
/** By his season total in the panel (S12.52). */
export const seasonNoteWords = `(${withoutRolePointsWords})`;
export const lastWords = "Last";
export const formLabel = (gameweeks: number) => `Points in the league's last ${gameweeks} gameweeks, oldest first`;
/** The panel's placeholders: each names what will show there. */
export const bestRoleNotRatedLabel = notHeldLabel("Best role");
/** The panel's link to Tactics, with him selected there (#1008). */
export const setRoleWords = "Set his role";
/** The panel's link to Scouting, open on his position with him named as the man who goes (spec/08 `S08.45`). */
export const replaceWords = "Replace him";
/** Where he stands in the gameweek being set, under its gameweekShort: "Starting, W right"; "Bench, S3". */
export const startingInWords = (slot: string, lane: Lane) => `Starting, ${shownPosition(slot)} ${LANE_WORDS[lane]}`;
/** The same in a classic league, which has no slots. */
export const startingWords = "Starting";
export const benchedInWords = (place: number) => `Bench, ${benchShort(place)}`;

/** The squad number box's name, for one player (#13). */
export const numberLabel = (name: string) => `${name}'s squad number`;
/** Said after numberRefusedWords names him and that his number wasn't changed. */
export const numberFailedWords = failedWords("it didn't reach us");
/** Why his number wasn't changed, naming him, as it may be said after his panel has closed (#4169). */
export const numberRefusedWords = (name: string, problem: string) => `${name}'s number wasn't changed. ${problem}`;

/** Your XI: the lineup being set, with each player's season points. */
export const YOUR_ELEVEN_TITLE = "Your XI";
export const elevenAsideWords = "season pts";
export const elevenPitchLabel = "Your XI on the pitch, attack at the top, with season points";
export const elevenPlayerLabel = (name: string, points: string) => `${name}, ${points} points this season`;
export { BENCH_TITLE as elevenBenchLabel } from "../../shared/words";
export const noLineupWords = seasonOverWords;
export { setLineupLink as setLineupWords } from "../../shared/words";

/** The Mail widget: the newest letters, each opened in Mail. */
export const MAIL_WIDGET_TITLE = "Mail and news";
export const allMailWords = "All mail";
export const noMailWords = "No mail yet.";
export const mailLoadingWords = "Loading your mail…";
