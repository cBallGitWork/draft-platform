// The seam for the admin's dashboard (#87): what it reads and asks of players' positions, and the
// feeds page's report (#35), and the site's own settings (#1555). Convex fills it in live
// (liveAdmin.ts); the preview and the tests hand the screen their own.

import type { CompetitionBookingLimits } from "../../convex/admin/bookingLimits";
import type { BookingLimit } from "../../convex/admin/bookingLimitDefaults";
import type { FeedsReport } from "../../convex/admin/feeds";
import type { PlatformSettings } from "../../convex/admin/platformSettings";
import type { AvailabilityRow } from "../../convex/availability/availability";
import type { Availability, SidelineKind } from "../../convex/shared/playerAvailability";
import type { Colours } from "../../convex/football/clubs/clubColours";
import type { ClubPoints } from "../../convex/football/competitionTable/standings";
import type { GameweekMatch, MatchMoveLogRow } from "../../convex/gameweeks/matchMoves";
import type { Area } from "../../convex/lineup/pitch";
import type { FoundPlayerPositions, PlayerForAdmin, PositionsQueue } from "../../convex/positions/playerPositions";
import type { ChangeThresholds } from "../../convex/positions/positionChanges";
import type { ApproveMode } from "../../convex/positions/positions";
import type { Position } from "../../convex/positions/positionTables";
import type { SeasonGameweeks } from "../shared/openingGameweek";
import type { Change } from "../shared/refusal";
import type { Id } from "../../convex/_generated/dataModel";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { PlayerToRank } from "../../convex/draft/rankingFile";
import type { DubiousGoalsSeam } from "./dubiousGoalsTab/seam";

/** The admin's hand setting on a player's name, whole or cut (wholeNames.ts). */
export type NameByHand = NonNullable<PlayerForAdmin["wholeName"]["byHand"]>;
import type { TestLeagueSeam } from "./testLeague/seam";
import type { TestGameweekSeam } from "./testGameweek/seam";

export type { AvailabilityRow, BookingLimit, ClubPoints, CompetitionBookingLimits, FeedsReport, FoundPlayerPositions, GameweekMatch, MatchMoveLogRow, PlatformSettings, PlayerForAdmin, PositionsQueue };

export type AdminSeam = {
  /** The queue, the clubs and the approve mode, live (a hook): undefined while they load. */
  useQueue(): PositionsQueue | undefined;
  /** The players whose name matches `text`, with their positions, live (a hook): undefined while
   *  they load, and none for blank text. */
  useFoundPlayers(text: string): readonly FoundPlayerPositions[] | undefined;
  /** One player's positions and what they come from, live (a hook): undefined while they load. */
  usePlayer(code: number): PlayerForAdmin | undefined;
  /** The feeds page's report, judged at the start of the current minute and again at each new
   *  one, live (a hook): undefined while it loads. */
  useFeeds(): FeedsReport | undefined;
  /** Every player set by hand over the feed, by name, live (a hook): undefined while they load. */
  useSetByHand(): readonly AvailabilityRow[] | undefined;
  /** One player's availability, the feed's and the admin's, live (a hook): undefined while it
   *  loads, and for no player (null). */
  useAvailabilityOf(code: number | null): AvailabilityRow | undefined;
  approvePlayer(code: number): Change;
  approveClub(clubCode: number): Change;
  setPosition(code: number, position: Position): Change;
  removePosition(code: number, position: Position): Change;
  /** Sets the area a player with no positions counts towards the squad minimum of until a feed
   *  places him, or null for none (spec/06 `S06.1`). */
  setUnplacedArea(code: number, area: Area | null): Change;
  /** Sets by hand whether a player's name shows whole or cut on the board and the pitch, or null to
   *  go by Sportmonks again (spec/04 `S04.64`). */
  setNameByHand(code: number, byHand: NameByHand | null): Change;
  setApproveMode(approveMode: ApproveMode): Change;
  setChangeThresholds(thresholds: ChangeThresholds): Change;
  /** Sets a club's two colours and its shirt's pattern (spec/15, #838). */
  setClubColours(code: number, colours: Colours): Change;
  /** Each Premier League club's points, Sportmonks' and any total he set, live (a hook): undefined
   *  while they load (spec/18 S18.12, #3991). */
  useClubPoints(): readonly ClubPoints[] | undefined;
  /** Sets a club's total points, standing whatever its results, or null to go back to Sportmonks'
   *  (spec/18 S18.12). */
  setClubPoints(clubCode: number, points: number | null): Change;
  /** Sets a player's availability by hand over the feed's, or null to go back to the feed's
   *  (spec/06 Availability, #1209); out with what keeps him out, injured or suspended (S06.16). */
  setAvailability(code: number, availability: Availability | null, sidelineKind?: SidelineKind): Change;
  /** The site's own settings, live (a hook): undefined while they load (spec/15, #1555). */
  usePlatformSettings(): PlatformSettings | undefined;
  /** Saves every one of the site's settings together; one refused saves none. */
  savePlatformSettings(settings: PlatformSettings): Change;
  /** Each competition's booking limits, live (a hook): undefined while they load (S05.60). */
  useBookingLimits(): readonly CompetitionBookingLimits[] | undefined;
  /** Saves one competition's booking limits over its last; a refused set saves nothing. */
  saveBookingLimits(competition: number, limits: readonly BookingLimit[]): Change;
  /** The season's gameweeks and each one's first kick-off, live (a hook): undefined while they load. */
  useGameweeks(): SeasonGameweeks | undefined;
  /** The gameweek's matches with his moves of them, live (a hook): undefined while they load
   *  (#1417). */
  useGameweekMatches(gameweek: number): readonly GameweekMatch[] | undefined;
  /** His moves and clears, newest first, live (a hook): undefined while they load (spec/15). */
  useMatchMoveLog(): { rows: readonly MatchMoveLogRow[]; more: boolean } | undefined;
  /** The men with no stats and those where Sportmonks differs from his figure, for the tab and each
   *  match, live (a hook): undefined while they load (spec/07 S07.13, S07.17). */
  useMatchMarks(): MatchMarks | undefined;
  /** A match's goals and each side's men who played, live (a hook): undefined while it loads, and
   *  for no match (null). */
  useMatch(fixtureCode: number | null): PlayedMatch | undefined;
  /** One man's figures in a match, Sportmonks', worked out and his, live (a hook): undefined while
   *  they load (spec/07 S07.16, S07.17). */
  usePlayerMatchStats(fixtureCode: number, playerCode: number): PlayerMatchStats | undefined;
  /** Saves his figures for a man's stats in a match in one go, all of them or none: each stands over
   *  every later read, or, null, is cleared, so Sportmonks' or the worked-out one counts again (spec/07 S07.17). */
  saveMatchStats(fixtureCode: number, playerCode: number, figures: StatFigures): Change;
  /** Gives the goal to another man on its side who had been on by then (spec/07 S07.18). */
  moveGoal(fixtureCode: number, eventId: number, playerCode: number): Change;
  /** Makes the goal an own goal by a man on the other side who had been on by then (S07.18). */
  makeOwnGoal(fixtureCode: number, eventId: number, playerCode: number): Change;
  /** Gives the goal back to Sportmonks' scorer (S07.18). */
  giveGoalBack(fixtureCode: number, eventId: number): Change;
  /** Ticks the goal as the winning goal, off the goal that had it (S07.11, S07.20). */
  tickWinningGoal(fixtureCode: number, eventId: number): Change;
  /** Moves the match to `gameweek`, or with null clears his move (spec/07 `S07.9`): resolves with
   *  the warnings about the deadline it moved, or with the words saying why it was refused. */
  moveMatch(fixtureCode: number, gameweek: number | null): Promise<{ warnings: string[] } | string>;
  /** The leagues where that move would pass the deadline of the gameweek it goes to at once, asked
   *  before it is made (#4441), or the words saying why they can't be read. */
  moveLocks(fixtureCode: number, gameweek: number | null): Promise<{ leagues: string[] } | string>;
  /** Whether this deployment has test mode on, live (a hook): undefined while it loads (spec/20
   *  S20.25). */
  useTestModeOn(): boolean | undefined;
  /** Sets the gameweek's 15-minute deadline to `deadline`, moving its kickoffs (S20.26; #3081). */
  setDeadline(gameweek: number, deadline: number): Change;
  /** Brings the next gameweek not yet begun to its deadline now, so its lineups lock (S20.26;
   *  #3082): resolves with the gameweek moved, or with the words saying why it was refused. */
  nextDeadline(): Promise<number | string>;
  /** The leagues test mode's league pickers offer (a reset, the next waiver run), by name, and
   *  whether there were more than these, live (a hook): undefined while they load (S20.26; #3074). */
  useTestLeagues(): TestLeagues | undefined;
  /** Resets the league to before its draft: its managers and settings stay (S20.26; #3074). */
  resetLeague(leagueId: Id<"leagues">): Change;
  /** Runs the league's waivers as at its next run time (S20.26; #3083): resolves with that run
   *  time, null for a league with none, or with the words saying why it was refused. */
  nextWaiverRun(leagueId: Id<"leagues">): Promise<number | null | string>;
  /** The admin's draft ranking, how many it ranks and when it went up, live (a hook): undefined
   *  while it loads, null while none is uploaded (spec/04 S04.8). */
  useDraftRanking(): { ranked: number; uploadedAt: number } | null | undefined;
  /** Uploads a ranking file's text: resolves with what was stored or every bad line, or with the
   *  words saying why the whole file was refused (S04.8, S04.9). */
  uploadRanking(file: string): Promise<RankingUpload | string>;
  /** Every player to type a rank against, read once (S04.40): resolves with them, or with the words
   *  saying why not. */
  playersToRank(): Promise<PlayerToRank[] | string>;
  /** The goals the assist rules can't be sure of, and settling them (spec/24 S24.16 to S24.21). */
  dubiousGoals: DubiousGoalsSeam;
  /** Seeding a test league and signing in as its bots (S20.27, S20.28). */
  testLeague: TestLeagueSeam;
  /** Playing the next gameweek, and ending the one under way (S20.46 to S20.48, S20.50). */
  testGameweek: TestGameweekSeam;
};

type RankingUpload = FunctionReturnType<typeof api.draft.draftRanking.upload>;
export type TestLeagues = FunctionReturnType<typeof api.admin.testMode.leagues>;
export type MatchMarks = FunctionReturnType<typeof api.admin.matchStatReads.tabMarks>;
export type PlayedMatch = FunctionReturnType<typeof api.admin.matchStatReads.matchOf>;
export type { FigureSource } from "../../convex/admin/matchStatReads";
/** His figure for each stat he saves, null to clear it. */
type StatFigures = FunctionArgs<typeof api.admin.matchStatEdits.saveStats>["figures"];
export type PlayerMatchStats = FunctionReturnType<typeof api.admin.matchStatReads.playerStatsOf>;
