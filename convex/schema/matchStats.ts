import { defineTable } from "convex/server";
import { v, type Infer } from "convex/values";
import { competition, failure, matchFailure, scoreWrites, syncTrigger } from "./footballData";
import { formationPlace } from "./live";

// Match stats (#27, spec/07 "Match stats"): one record per player per match,
// from Sportmonks and keyed on its ids (S20.39, football/feed/sportmonksPlayerStats.ts). Stats
// go by the catalogue's names (scoring/statCatalogueList.ts); a stat a whole record leaves out is 0.

/** What the feed calls a match that counts as never played (spec/05 S05.6, S05.70). */
export const feedCalled = v.union(v.literal("abandoned"), v.literal("awarded"));
export type FeedCalled = Infer<typeof feedCalled>;

/** The admin's hand on a match's stats (spec/07 S07.11, S07.17, S07.18; spec/24 S24.16): a man's
 *  figures set, or only cleared, a goal given to another man, made an own goal or given back, the
 *  winning goal ticked, or a dubious goal's assist settled. */
export const statEdit = v.union(
  v.literal("statSet"),
  v.literal("statCleared"),
  v.literal("goalMoved"),
  v.literal("ownGoalMade"),
  v.literal("goalGivenBack"),
  v.literal("winningGoalTicked"),
  v.literal("assistSettled"),
);
export type StatEdit = Infer<typeof statEdit>;

/** A league's events about a match whose points the admin or the feed changed, each filing its letter
 *  in each league fielding its men (schema/leagues.ts's leagueEvent). */
export const matchEvents = [
  /** The admin marked a Premier League match abandoned, or took the mark back (`abandoned` false;
   *  #904, spec/05 S05.46, S05.47), or the feed marked it, `called` what it called it (S05.6, S05.70)
   *  and `by` then the admin's, who didn't: `overridesRemoved` names each man whose override in it
   *  the mark deleted in this league, none on taking it back. */
  v.object({
    kind: v.literal("matchAbandoned"),
    fixtureCode: v.number(),
    matchName: v.string(),
    gameweek: v.number(),
    abandoned: v.boolean(),
    called: v.optional(feedCalled),
    overridesRemoved: v.array(v.string()),
  }),
  /** The admin moved a played match to another gameweek, or cleared his move (spec/07 S07.9), which
   *  changes points in this league: null for no gameweek. */
  v.object({
    kind: v.literal("matchMoved"),
    fixtureCode: v.number(),
    matchName: v.string(),
    from: v.union(v.number(), v.null()),
    to: v.union(v.number(), v.null()),
  }),
  /** The admin's `edit` of a match's stats moved the points of `players`, each fielded in this league
   *  in the gameweek, already begun (spec/15, The admin; #4445). */
  v.object({
    kind: v.literal("matchStatsEdited"),
    fixtureCode: v.number(),
    matchName: v.string(),
    gameweek: v.number(),
    edit: statEdit,
    players: v.array(v.string()),
  }),
] as const;

/** Provisional until full time and every man who played has his record; complete then;
 *  locked when the correction window closes, after which a correction changes nothing. */
export const matchStatsState = v.union(v.literal("provisional"), v.literal("complete"), v.literal("locked"));

export const playerMatchRecord = v.object({
  playerCode: v.number(),
  fixtureCode: v.number(),
  started: v.boolean(),
  /** False for an unused substitute; null while a substitute's part in it isn't known. */
  played: v.union(v.boolean(), v.null()),
  /** Whether his stats for this match have been sent (`S07.10`); until they have he shows "—". */
  arrived: v.boolean(),
  stats: v.record(v.string(), v.number()),
  /** The club he played this match for (#502): the feed's where it says, his club when his record
   *  was first written where it doesn't, kept through every later write, so a man who moves on
   *  still shows under it on the match's page. Absent on a record written before #502, or for a
   *  man the football sync didn't hold then. */
  clubCode: v.optional(v.number()),
  /** Where a starter lined up: his side's formation as its starters' places draw it, his line (0 the
   *  keeper) and his place along it, from either flank (sportmonksPlayerStats.ts). Kept so the
   *  balance lab counts a past start in the slot he played (spec/14 `S14.8`), as a match read after it was
   *  played has no team sheet. Absent for a substitute, and where Sportmonks didn't place him. */
  formationPlace: v.optional(formationPlace),
  /** He played but the newest read had no stats for him, so these are his last read's, kept until a
   *  read fills them, the match provisional meanwhile (`S07.13`); absent once one has. */
  held: v.optional(v.literal(true)),
  /** He played and full time came with none of his stats sent, so these stats were worked out from the
   *  match's goals, assists, cards and substitutions, and count (`S07.16`); `arrived` still says his own
   *  never came. Absent once Sportmonks' figures replace them. */
  workedOut: v.optional(v.array(v.string())),
});

/** A player's season summed (playerSeasonPoints): `points` at each position
 *  under the site's set, `lines` at each line under classic's own (spec/22 `S22.13`, `S22.19`),
 *  which a classic league reads. `lines` is absent from a row last set before it was kept, until
 *  the row is set afresh. */
export const seasonSums = { points: v.record(v.string(), v.number()), lines: v.optional(v.record(v.string(), v.number())) };

/** One match's place in the window. `fullTimeAt` is when a read first found it at full time;
 *  `completeAt` when every record it needs had arrived (absent while provisional). */
const matchStatsStatusFields = {
  fixtureCode: v.number(),
  /** So what counts only the Premier League's matches never meets another's (S20.39). */
  competition,
  state: matchStatsState,
  fullTimeAt: v.number(),
  completeAt: v.optional(v.number()),
  /** Complete only by a man's worked-out stats (`S07.16`): it locks when the dubious goals close
   *  (`S24.22`), not at the correction window's end. */
  workedOut: v.optional(v.literal(true)),
  lockedAt: v.optional(v.number()),
  lastReadAt: v.number(),
};

/** A stat a feed changed after the lock, for the feeds page (spec/15): the locked value and the sent one. */
export const lateStatChange = v.object({ stat: v.string(), locked: v.number(), sent: v.number() });

/** What one sync did with one match. */
export const matchSyncOutcome = v.union(
  v.object({
    fixtureCode: v.number(),
    ok: v.literal(true),
    state: matchStatsState,
    players: v.number(),
    inserted: v.number(),
    updated: v.number(),
    lateCorrections: v.number(),
    /** The men inserted or updated, whose points to recompute (#28). Absent on runs before it. */
    changed: v.optional(v.array(v.number())),
    /** Sheets whose formation does not draw the men they start: those starters are stored unplaced
     *  (#2967). Absent since the Premier League's sheets went (#3459). */
    sheetFaults: v.optional(v.array(v.string())),
  }),
  matchFailure,
);

// One row per run of late stats for one competition (football/feed/sportmonksLateStats.ts), so
// a failed read is on record, never silent.
export const matchStatsSyncFields = {
  competition,
  trigger: syncTrigger,
  ranAt: v.number(),
  outcome: v.union(
    v.object({
      ok: v.literal(true),
      matches: v.array(matchSyncOutcome),
      /** Matches due that the feed does not yet have at full time. */
      waiting: v.array(v.number()),
      /** The due matches' scores, on runs of the old feeds; Sportmonks' scores are written as read. */
      scores: v.optional(scoreWrites),
    }),
    failure,
  ),
};

export const matchStatsTables = {
  playerMatchStats: defineTable(
    playerMatchRecord.extend({
      state: matchStatsState,
      competition: v.number(),
      /** The year the match's season starts (shared/time.ts's `seasonStartYear` of its kickoff). */
      season: v.number(),
    }),
  )
    .index("by_fixtureCode_and_playerCode", ["fixtureCode", "playerCode"])
    // One season's matches of a player in one competition, for his card (#381), totals, points and
    // stars, whichever clubs he played them for: his other seasons are never read (S20.42).
    .index("by_playerCode_and_competition_and_season", ["playerCode", "competition", "season"])
    // The past seasons' starts, which the rule balance lab tests a patch on (balanceLabRun.ts).
    .index("by_competition_and_started_and_season", ["competition", "started", "season"]),
  matchStatsStatus: defineTable(matchStatsStatusFields)
    .index("by_fixtureCode", ["fixtureCode"])
    // The feeds page's matches still provisional past their window (spec/15).
    .index("by_state_and_fullTimeAt", ["state", "fullTimeAt"])
    // The locked matches still watched for a late correction (matchStatsDue.due, #199).
    .index("by_state_and_lockedAt", ["state", "lockedAt"]),
  lateStatCorrections: defineTable({
    fixtureCode: v.number(),
    playerCode: v.number(),
    seenAt: v.number(),
    changes: v.array(lateStatChange),
  }).index("by_fixtureCode_and_playerCode", ["fixtureCode", "playerCode"]),
  /** A figure the admin set by hand for one man's stat in one match (`S07.13`, `S07.17`): it counts in
   *  every league and is laid over every read and every worked-out figure (stats/handSetStats.ts), so
   *  none replaces it, until he clears it. `feed` is the newest figure a read or full time's work-out
   *  gave, absent where it gave none, which clearing gives back and his screen shows beside his. `by`
   *  is his email. `minute` is the match clock when he set it during play, absent where he set it
   *  after full time or no clock was read: where a card's or an assist's line of his falls in the
   *  commentary (matchup/vidiprinter.ts, #4633). Written only by admin/matchStatEdits.ts and the reads' write. */
  matchStatEdits: defineTable({
    fixtureCode: v.number(),
    playerCode: v.number(),
    stat: v.string(),
    value: v.number(),
    feed: v.optional(v.number()),
    by: v.string(),
    at: v.number(),
    minute: v.optional(v.number()),
  }).index("by_fixtureCode_and_playerCode_and_stat", ["fixtureCode", "playerCode", "stat"]),
  /** A goal the admin gave to another man on its scorer's side (`S07.18`), kept to its event: each read
   *  replaces the match's stored events whole, so his answer lives here. `from` is Sportmonks' scorer
   *  when he first moved it, kept only as a record; `to` is the man he gave it. Every read's records
   *  move the goal off the man that read names and onto `to` (stats/handSetStats.ts), until he gives
   *  it back, which deletes the row (`S07.17`), or Sportmonks gives it to `to` too, when it counts no
   *  more (`S07.21`). `ownGoal` says he made it an own goal by `to`, a man on the other side. `by` is
   *  his email. Written only by admin/matchStatEdits.ts. */
  movedGoals: defineTable({
    fixtureCode: v.number(),
    eventId: v.number(),
    from: v.number(),
    to: v.number(),
    ownGoal: v.optional(v.boolean()),
    by: v.string(),
    at: v.number(),
  }).index("by_fixtureCode_and_eventId", ["fixtureCode", "eventId"]),
  /** The goal the admin ticked as a match's winning goal (`S07.11`), one a match: it counts over the one
   *  that put the winners in front for good while its side won and it isn't an own goal (`S07.20`). `by`
   *  is his email. Written only by admin/matchStatEdits.ts. */
  winningGoalTicks: defineTable({ fixtureCode: v.number(), eventId: v.number(), by: v.string(), at: v.number() }).index("by_fixtureCode", ["fixtureCode"]),
  matchStatsSyncs: defineTable(matchStatsSyncFields).index("by_competition", ["competition"]),
  /** Each player's records added up for a season (#373, seasonStats.ts), so Scouting sorts every
   *  player by any stat without reading a season of records: one row a player, competition and
   *  season (S20.42), kept in step as each record is written. `season` is the year it starts (shared/time.ts's
   *  `seasonStartYear` of the match's kickoff). */
  playerSeasonStats: defineTable({ competition: v.number(), season: v.number(), playerCode: v.number(), stats: v.record(v.string(), v.number()) })
    .index("by_competition_and_season_and_playerCode", ["competition", "season", "playerCode"])
    // His newest season's, for his Scouting row (scouting/scoutingPlayers.ts, #1559).
    .index("by_playerCode_and_competition_and_season", ["playerCode", "competition", "season"]),
  /** Each player's base points in a season (#525, seasonPoints.ts), so Scouting lists every
   *  player's season points without pricing a season of records: one row a player, competition and
   *  season (S20.42), set afresh from his records whenever one is written. `points` holds the season's sum at each
   *  position (positionTables.ts's POSITIONS), as basePoints prices him there, so a change to his
   *  positions needs no re-pricing. `season` as playerSeasonStats'. */
  playerSeasonPoints: defineTable({ competition: v.number(), season: v.number(), playerCode: v.number(), ...seasonSums }).index(
    "by_competition_and_season_and_playerCode",
    ["competition", "season", "playerCode"],
  ),
  /** What each team's counted players did in a final gameweek, added up (#800, spec/19 The stat
   *  race; teamSeasonStats.ts): its starters and the bench players who came on, as the gameweek
   *  scorer counted them. One row a league, gameweek and team, kept so a gameweek reopened or
   *  scored again takes away exactly what it added. `fixtureCodes` are the matches it was added
   *  up from: a match moved in or out since makes it stale. */
  teamGameweekStats: defineTable({
    leagueId: v.id("leagues"),
    gameweek: v.number(),
    teamId: v.id("teams"),
    fixtureCodes: v.array(v.number()),
    stats: v.record(v.string(), v.number()),
  }).index("by_leagueId_and_gameweek_and_teamId", ["leagueId", "gameweek", "teamId"]),
  /** Each team's season totals, its teamGameweekStats rows added up, so Scouting ranks the
   *  league's teams by any stat with one small row a team (#800). */
  teamSeasonStats: defineTable({ leagueId: v.id("leagues"), teamId: v.id("teams"), stats: v.record(v.string(), v.number()) }).index(
    "by_leagueId_and_teamId",
    ["leagueId", "teamId"],
  ),
  /** When a run last tried each match, read or not: one that never reads steps behind the rest. */
  matchStatsTries: defineTable({ fixtureCode: v.number(), triedAt: v.number() }).index("by_fixtureCode", ["fixtureCode"]),
  /** One row a competition: the kickoff from which matchStatsDue.due reads its fixtures for matches
   *  past full time with no status row yet (#199). Every current match of its kicked off before it
   *  has one; absent, its whole season is read. */
  matchStatsUnseenFrom: defineTable({ competition, kickoff: v.number() }).index("by_competition", ["competition"]),
  /** A match the admin, or the feed (#2164), marked abandoned (#904; spec/05 S05.6, S05.7, S05.46), or
   *  the feed called awarded (S05.70): it counts as never played, so its records are gone and the
   *  feeds' reads of it write none, until he takes the mark back, which deletes the row. `by` is his
   *  email, absent on the feed's. `teamSheet` is the codes of the men whose
   *  records the mark deleted, so taking it back writes to the leagues the mark wrote to (S05.56);
   *  absent on a row marked before it was kept. `beforeFullTime` says it went on before the match
   *  was read at full time, so its points lines are the live reads' alone and go when it is taken
   *  back (#4406); absent on one marked later, or before it was kept, whose lines stay. Written only by
   *  convex/match/abandonedMatches.ts. */
  abandonedMatches: defineTable({
    fixtureCode: v.number(),
    by: v.optional(v.string()),
    at: v.number(),
    teamSheet: v.optional(v.array(v.number())),
    beforeFullTime: v.optional(v.literal(true)),
  }).index(
    "by_fixtureCode",
    ["fixtureCode"],
  ),
  /** When the admin last took a match's abandoned mark back (S05.46), so the feed, still calling it
   *  abandoned or awarded, doesn't mark it again and its stats are read as a match played; gone once
   *  it is marked again, or has a new date, when only its replay counts (S05.7). */
  abandonedMarksTakenBack: defineTable({ fixtureCode: v.number(), at: v.number() }).index("by_fixtureCode", ["fixtureCode"]),
};
