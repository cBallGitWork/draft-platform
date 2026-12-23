// The stats the site's starting values name (firstScoring.ts, draftedRoleAdjustments.ts,
// draftedInstructionScoring.ts) and the back line reprices (teamScoring.ts), each typed once (#1574).
// A catalogue key is the name the feed fills (statCatalogueList.ts); a key starting
// OWN_STAT_PREFIX is one of the roles' own stats (FIRST_ROLE_OWN_STATS). A rule's stat is data:
// these only name the ones the code starts from.

/** What every own stat's key starts with (#136). `own_` couldn't be it: the feed sends `own_goals`.
 *  Kept here, not in statCatalogue.ts, so the catalogue's list can name its keys from this file. */
export const OWN_STAT_PREFIX = "league:";

// The stats both feeds send are named where the record is merged.
export {
  ASSISTS,
  CLEAN_SHEETS,
  GOALS,
  GOALS_CONCEDED,
  MINUTES_STAT,
  OWN_GOALS,
  PENALTIES_MISSED,
  PENALTIES_SAVED,
  RED_CARDS,
  SAVES,
  YELLOW_CARDS,
} from "../stats/matchRecords";

/** FPL's 60 minutes: playing them is worth 2, and a clean sheet counts only for a player on that
 *  long, in base scoring and in Park the bus alike. */
export const CLEAN_SHEET_MINUTES = 60;

/** The site's two half-time stats, worked out from the match's half-time score, as no feed
 *  sends either per player: whether his club had let none in at half-time (1 or 0), and how many it had.
 *  Only a starter gets them (Craig, 9 Nov 2026, on #990: Keep it tight early "goes by his club's
 *  half-time score for anyone who started; a bench player who comes on scores nothing from it"). */
export const HALF_TIME_STATS = { cleanSheet: "clean_sheet_half_time", goalsConceded: "goals_conceded_half_time" } as const;

/** Sendings-off for a second yellow, which cost what a straight red does (spec/14 `S14.27`). */
export const SECOND_YELLOWS = "second_yellow";
export const SHOTS = "total_scoring_att";
export const SHOTS_ON_TARGET = "ontarget_scoring_att";
export const SHOTS_BLOCKED = "blocked_scoring_att";
export const HIT_WOODWORK = "hit_woodwork";
export const BIG_CHANCES_MISSED = "big_chance_missed";
export const BIG_CHANCES_CREATED = "big_chance_created";
export const KEY_PASSES = "total_att_assist";
export const THROUGH_BALLS = "accurate_through_ball";
export const PASSES = "total_pass";
export const ACCURATE_PASSES = "accurate_pass";
export const ACCURATE_LONG_BALLS = "accurate_long_balls";
export const LONG_BALLS = "total_long_balls";
export const ACCURATE_CROSSES = "accurate_cross";
export const CROSSES = "total_cross";
export const LAUNCHES = "total_launches";
export const ACCURATE_LAUNCHES = "accurate_launches";
export const DRIBBLES_WON = "won_contest";
export const FOULS_DRAWN = "was_fouled";
export const DUELS_WON = "duel_won";
export const AERIALS_WON = "aerial_won";
export const AERIALS_LOST = "aerial_lost";
export const TACKLES = "total_tackle";
export const TACKLES_WON = "won_tackle";
export const LAST_MAN_TACKLES = "last_man_tackle";
export const INTERCEPTIONS = "interception";
export const RECOVERIES = "ball_recovery";
export const CLEARANCES = "total_clearance";
export const BLOCKS = "outfielder_block";
export const SAVES_INSIDE_THE_BOX = "saved_ibox";
export const HIGH_CLAIMS = "good_high_claim";
export const PUNCHES = "punches";
export const OFFSIDES = "total_offside";
export const FOULS = "fouls";
export const DISPOSSESSED = "dispossessed";
export const POSSESSION_LOST = "poss_lost_all";
export const DRIBBLED_PAST = "challenge_lost";
export const SHOTS_OFF_TARGET = "shot_off_target";
export const ERRORS_TO_A_SHOT = "error_lead_to_shot";
export const ERRORS_TO_A_GOAL = "error_lead_to_goal";

// The roles' own stats.
export const FAILED_LONG_BALLS = `${OWN_STAT_PREFIX}failed_long_balls` as const;
export const FAILED_CROSSES = `${OWN_STAT_PREFIX}failed_crosses` as const;
export const MISPLACED_PASSES = `${OWN_STAT_PREFIX}misplaced_passes` as const;
export const FAILED_LAUNCHES = `${OWN_STAT_PREFIX}failed_launches` as const;
export const GROUND_DUELS_WON = `${OWN_STAT_PREFIX}ground_duels_won` as const;
