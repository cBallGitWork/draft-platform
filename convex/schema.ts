import { authTables } from "@convex-dev/auth/server";
import { defineSchema } from "convex/server";
import { feedFailureEmailTables, feedStatusTables, leagueJobEmailTables, skippedLeagueTables } from "./schema/feeds";
import { footballTables, sportmonksTables } from "./schema/footballData";
import { signInTables } from "./schema/signIn";
import { matchStatsTables } from "./schema/matchStats";
import { platformTables } from "./schema/platform";
import { positionsTables } from "./schema/positions";
import { liveStatsTables, sideRunTables, commentaryTables, thresholdStepTables, teamStatsTables, teamSheetTables, liveTickTables } from "./schema/live";
import { leagueTables } from "./schema/leagues";
import { joiningTables } from "./schema/joining";
import { squadTables, shortlistTables } from "./schema/squads";
import { mailTables } from "./schema/mail";
import { feedbackTables } from "./schema/feedback";
import { guideTables } from "./schema/guide";
import { outboundTables } from "./schema/outbound";
import { leagueRulesTables, squadMaximumTables } from "./schema/rules";
import { siteScoringTables } from "./schema/scoring";
import { gameweekTables } from "./schema/gameweeks";
import { tableTables } from "./schema/table";
import { lineupTables } from "./schema/lineup";
import { starsTables } from "./schema/stars";
import { draftRankingTables, draftTables } from "./schema/draft";
import { availabilityTables } from "./schema/availability";
import { waiverTables } from "./schema/waivers";
import { scoutTables } from "./schema/scouting";
import { tradeTables } from "./schema/trades";
import { recapTables } from "./schema/recaps";
import { oneOffTables } from "./schema/oneOffs";

// The database, one group of tables a feature, each in its own file in convex/schema/ with the
// shapes it is made of. Everything the features read from the schema is re-exported here.
export { availability, sidelineKind, clubRecord, clubRow, clubColoursRecord, shirtPattern, playerRecord, nameByHand, fixtureRecord, roundRecord, standingRecord, matchState, scoreReader, scoreRead, scoreProblem, scoreWrites, tableWrites, syncTrigger, sportmonksCompetition, sportmonksLineupMan, sportmonksEvent, ruledAssist, saidLine, sportmonksSyncFields, sportmonksPositionsSyncFields } from "./schema/footballData";
export { matchStatsState, playerMatchRecord, lateStatChange, matchSyncOutcome, matchStatsSyncFields } from "./schema/matchStats";
export { position, line, leaguePosition, startRecord, lineSoFar, approveMode, changeThresholds } from "./schema/positions";
export { sideMatchOutcome, sideRunFields, commentaryLine, ruledLine, sideTeamStats, teamSheetMan, formationPlace, liveTickFeed, sportmonksTickFields } from "./schema/live";
export { leagueDeletion } from "./schema/leagueDeletion";
export { shownLetter, leagueEvent } from "./schema/leagues";
export type { LeagueEvent } from "./schema/leagues";
export { feedCalled, statEdit } from "./schema/matchStats";
export type { FeedCalled, StatEdit } from "./schema/matchStats";
export { delivery } from "./schema/joining";
export { namedPlayer, tradedSide } from "./schema/squads";
export type { TradedSide } from "./schema/squads";
export { siteScoringKind } from "./schema/scoring";
export { placementShape, planSlotShape } from "./schema/lineup";
export { rankedPlayer, tradedPick } from "./schema/draft";
export { testGameweekHow, testGameweekState } from "./schema/gameweeks";
export { SWITCHABLE_EMAILS, switchableEmail } from "./schema/signIn";
export { bookingLimit, platformSettingName } from "./schema/platform";
export { recapTeamPoints } from "./schema/recaps";
export { scoutState } from "./schema/scouting";
export { tradePick, closedWhy } from "./schema/trades";

export default defineSchema({
  ...authTables,
  // Convex Auth's own table, with an index of ours to find a session's rows by when its person
  // deletes their account (signIn/deleteAccount.ts).
  authVerifiers: authTables.authVerifiers.index("sessionId", ["sessionId"]),
  ...signInTables,
  ...outboundTables,
  ...footballTables,
  ...positionsTables,
  ...squadTables,
  ...shortlistTables,
  ...matchStatsTables,
  ...platformTables,
  ...liveStatsTables,
  ...sideRunTables,
  ...commentaryTables,
  ...thresholdStepTables,
  ...teamStatsTables,
  ...teamSheetTables,
  ...feedFailureEmailTables,
  ...leagueJobEmailTables,
  ...feedStatusTables,
  ...skippedLeagueTables,
  ...leagueTables,
  ...joiningTables,
  ...mailTables,
  ...feedbackTables,
  ...guideTables,
  ...leagueRulesTables,
  ...siteScoringTables,
  ...squadMaximumTables,
  ...gameweekTables,
  ...tableTables,
  ...lineupTables,
  ...starsTables,
  ...draftRankingTables,
  ...draftTables,
  ...availabilityTables,
  ...waiverTables,
  ...scoutTables,
  ...tradeTables,
  ...recapTables,
  ...sportmonksTables,
  ...liveTickTables,
  ...oneOffTables,
});
