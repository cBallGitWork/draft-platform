import { defineTable } from "convex/server";
import { v } from "convex/values";
import { competition, failure, matchFailure, scoreWrites, syncTrigger } from "./football";

// Match stats (#27, spec/07 "Match stats"): one record per player per match, both feeds merged and
// keyed on FPL's player and fixture codes, or from Sportmonks' live read, keyed on Sportmonks' ids
// (S20.39, football/sportmonks/sportmonksPlayerStats.ts). Stats keep the feeds' own names (spec/14 names them
// later); a stat a whole record leaves out is 0.

/** Provisional until full time and every man who played has both feeds' records; complete then;
 *  locked when the correction window closes, after which a correction changes nothing. */
export const matchStatsState = v.union(v.literal("provisional"), v.literal("complete"), v.literal("locked"));

export const playerMatchRecord = v.object({
  playerCode: v.number(),
  fixtureCode: v.number(),
  started: v.boolean(),
  /** False for an unused substitute; null while no feed has sent a substitute's minutes. */
  played: v.union(v.boolean(), v.null()),
  /** Whether each feed has sent his record for this match. */
  arrived: v.object({ fpl: v.boolean(), pl: v.boolean() }),
  stats: v.record(v.string(), v.number()),
  /** The club he played this match for (#502): the feed's where it says, his club when his record
   *  was first written where it doesn't, kept through every later write, so a man who moves on
   *  still shows under it on the match's page. Absent on a record written before #502, or for a
   *  man the football sync didn't hold then. */
  clubCode: v.optional(v.number()),
  /** He played but the newest read had no stats for him, so these are his last read's, kept until a
   *  read fills them, the match provisional meanwhile (`S07.13`); absent once one has. */
  held: v.optional(v.literal(true)),
});

/** A player's season summed (playerSeasonPoints, pastSeasonPoints): `points` at each position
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
    /** Men a team sheet names whom FPL does not list: no record, since there is no code to key it on. */
    unmatched: v.array(v.object({ plPlayerId: v.number(), name: v.string(), opta: v.union(v.string(), v.null()) })),
    /** Sheets whose formation does not draw the men they start: those starters are stored unplaced
     *  (#2967). Absent when both sheets drew clean. */
    sheetFaults: v.optional(v.array(v.string())),
  }),
  matchFailure,
);

// One row per run of late stats for one competition (football/sportmonks/sportmonksLateStats.ts), so
// a failed read is on record, never silent. FPL's by-hand run (matchStatsSync.ts) names none.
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
      /** The due matches' scores; absent on runs before #49's scores, and on a run with none due. */
      scores: v.optional(scoreWrites),
    }),
    failure,
  ),
};

export const matchStatsTables = {
  playerMatchStats: defineTable(
    playerMatchRecord.extend({
      state: matchStatsState,
      competition,
    }),
  )
    .index("by_fixtureCode_and_playerCode", ["fixtureCode", "playerCode"])
    // A player's matches, for his card (#381), whichever clubs he played them for.
    .index("by_playerCode", ["playerCode"]),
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
  matchStatsSyncs: defineTable(matchStatsSyncFields).index("by_competition", ["competition"]),
  /** Each player's records added up for a season (#373, seasonStats.ts), so Scouting sorts every
   *  player by any stat without reading a season of records: one row a player and season, kept
   *  in step as each record is written. `season` is the year it starts (shared/time.ts's
   *  `seasonStartYear` of the match's kickoff). */
  playerSeasonStats: defineTable({ season: v.number(), playerCode: v.number(), stats: v.record(v.string(), v.number()) })
    .index("by_season_and_playerCode", ["season", "playerCode"])
    // His newest season's, for his Scouting row (scouting/scoutingPlayers.ts, #1559).
    .index("by_playerCode_and_season", ["playerCode", "season"]),
  /** Each player's base points this season (#525, seasonPoints.ts), so Scouting lists every
   *  player's season points without pricing a season of records: one row a player and season,
   *  set afresh from his records whenever one is written. `points` holds the season's sum at each
   *  position (positionTables.ts's POSITIONS), as basePoints prices him there, so a change to his
   *  positions needs no re-pricing. `season` as playerSeasonStats'. */
  playerSeasonPoints: defineTable({ season: v.number(), playerCode: v.number(), ...seasonSums }).index(
    "by_season_and_playerCode",
    ["season", "playerCode"],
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
   *  absent on a row marked before it was kept. Written only by convex/match/abandonedMatches.ts. */
  abandonedMatches: defineTable({ fixtureCode: v.number(), by: v.optional(v.string()), at: v.number(), teamSheet: v.optional(v.array(v.number())) }).index(
    "by_fixtureCode",
    ["fixtureCode"],
  ),
  /** When the admin last took a match's abandoned mark back (S05.46), so the feed, still calling it
   *  abandoned or awarded, doesn't mark it again and its stats are read as a match played; gone once
   *  it is marked again, or has a new date, when only its replay counts (S05.7). */
  abandonedMarksTakenBack: defineTable({ fixtureCode: v.number(), at: v.number() }).index("by_fixtureCode", ["fixtureCode"]),
};
