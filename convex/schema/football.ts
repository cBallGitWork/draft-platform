import { defineTable } from "convex/server";
import { v } from "convex/values";
import { AVAILABILITIES } from "../availability/availabilities";
import { SHIRT_PATTERNS } from "../football/clubColours";
import { SPORTMONKS_FEEDS } from "../shared/feedSchedule";

// The real Premier League, as the football layer hands it over (#21). Each row is keyed on a
// season-stable code, never FPL's per-season id, and names its clubs by their codes too, so a
// new season's ids change nothing. A round is keyed on its competition, season and number, as each
// competition numbers its own afresh each season, so last season's are kept beside this one's (#66).
// Times are epoch milliseconds.

export const clubRecord = v.object({
  code: v.number(),
  name: v.string(),
  /** Three letters, e.g. "ARS". */
  shortName: v.string(),
});

/** A club as its row holds it: with its home ground, the ground's capacity and its manager, from
 *  Sportmonks (spec/18 `S18.7`, #1938), each absent where the feed sends none, as FPL never does. */
export const clubRow = clubRecord.extend({
  stadium: v.optional(v.string()),
  capacity: v.optional(v.number()),
  manager: v.optional(v.string()),
});

/** A club shirt's pattern (spec/12, Club colours: "plain or stripes now, more as a club needs one"). */
export const shirtPattern = v.union(...SHIRT_PATTERNS.map((pattern) => v.literal(pattern)));

/** A club's two colours, `#rrggbb` (the shirt a fan would name first, and its trim), and its
 *  shirt's pattern: the admin's (spec/15, The admin), seeded from convex/football/clubColours.ts. */
export const clubColoursRecord = v.object({ primary: v.string(), secondary: v.string(), pattern: shirtPattern });

/** Whether a player can play, as the platform holds it (spec/06, Availability): the feed's, or the
 *  admin's over it (`convex/availability/`). The auto team reads only this (spec/09). */
export const availability = v.union(...AVAILABILITIES.map((name) => v.literal(name)));

export const playerRecord = v.object({
  code: v.number(),
  /** FPL's short display name, e.g. "Saka". */
  name: v.string(),
  fullName: v.string(),
  clubCode: v.number(),
  /** FPL's news on why he may miss the next match, "" with none (#381); absent on rows from before it. */
  news: v.optional(v.string()),
  /** FPL's chance he plays in the next round, in percent, null while it has no doubt about him
   *  (#381); absent on rows from before it. */
  chanceOfPlaying: v.optional(v.union(v.number(), v.null())),
  /** Whether the feed says he can play (spec/06, Availability); absent on rows from before it. */
  availability: v.optional(availability),
  /** His date of birth, "2001-09-05", where the feed sends one (#1421): what tells two men of one
   *  name at a club apart when Sportmonks' players are linked to FPL's. */
  birthDate: v.optional(v.string()),
  /** His photo's address, where Sportmonks has one (S12.7); FPL's rows never hold one. */
  photo: v.optional(v.string()),
  /** His shirt number at his club (S05.68, #13), where Sportmonks sends one. */
  clubNumber: v.optional(v.number()),
});

export const fixtureRecord = v.object({
  code: v.number(),
  /** Null while a postponed match waits for a new date. */
  gameweek: v.union(v.number(), v.null()),
  homeClubCode: v.number(),
  awayClubCode: v.number(),
  /** Null while a match has no kickoff time. */
  kickoff: v.union(v.number(), v.null()),
});

/** One round of a competition's season, under the feed's own number: FPL's event or Sportmonks'
 *  round, a gameweek of the season where the competition is the one a league plays. */
export const roundRecord = v.object({
  /** The year its season starts, 2026 for 2026/27 (`seasonStartYear`, shared/time.ts). */
  season: v.number(),
  number: v.number(),
  /** The feed's own: FPL's deadline, or a Sportmonks round's first kickoff, null while none of its
   *  matches has one. No league reads it: a league's deadline is its own rule (spec/03), worked out
   *  from the kickoffs. */
  deadline: v.union(v.number(), v.null()),
});

// Each match's score and clock (#49, #50), written by more than one read, so kept apart from
// `fixtures`, one read's record rewritten whole: football/matchScores.ts.

/** Where a match stands. The Premier League's half-time is its own; FPL's feed has none. */
export const matchState = v.union(v.literal("upcoming"), v.literal("live"), v.literal("halfTime"), v.literal("fullTime"));

/** The read a score came from: Sportmonks' six-hourly one or its live tick, by the feed's name
 *  (S20.39), or, until #3452 drops them, FPL's or the Premier League's. */
export const scoreFeed = v.union(v.literal("fpl"), v.literal("pl"), ...SPORTMONKS_FEEDS.map((feed) => v.literal(feed)));

/** One match's score as one read gives it. */
export const scoreRead = v.object({
  fixtureCode: v.number(),
  state: matchState,
  /** Null before kickoff, when there is no score yet (the Premier League sends 0–0 then). */
  homeGoals: v.union(v.number(), v.null()),
  awayGoals: v.union(v.number(), v.null()),
  /** The minute on the match clock, null before kickoff: FPL's `minutes`, or the whole minutes of
   *  the Premier League's clock, which restarts at 45 for the second half and runs on in stoppage. */
  minutes: v.union(v.number(), v.null()),
  /** The Premier League's own clock label, e.g. "45+3'00"; null from FPL, which sends none. */
  clockLabel: v.union(v.string(), v.null()),
});

/** A match whose score a read could not give, and why: kept on the run row, never written. */
export const scoreProblem = v.object({ fixtureCode: v.number(), problem: v.string() });

/** One run's share of the scores: the matches read, how many rows changed, and the problems. */
export const scoreWrites = v.object({ received: v.number(), written: v.number(), problems: v.array(scoreProblem) });

// The schema is live: clubs, players, fixtures and footballSyncs hold rows written
// before #64, so every field added since is optional, or the next push would refuse those rows.
// Renaming a field is a migration, never an edit here: ARCHITECTURE.md's Data, "Changing a saved
// shape", says how.

/** When the feed stopped sending a held row: the `ranAt` of the first sync without it. Absent
 *  while the row is sent. The row is kept, never deleted, and unmarked when sent again, found by
 *  its key as ever: a player by his `code` (#64). */
export const droppedAt = v.optional(v.number());

/** The competition a row is for, by Sportmonks' league id: the Premier League's, 8, on every
 *  football row and league for now (spec/20 S20.39). Absent only on a row held from before it;
 *  the fresh start empties those (S20.39). */
export const competition = v.optional(v.number());

/** One table's share of a sync: the rows the feed sent, how many were new or had changed, and
 *  how many held rows it marked as no longer sent or unmarked as sent again (absent on runs before #64). */
export const tableWrites = v.object({
  received: v.number(),
  inserted: v.number(),
  updated: v.number(),
  marked: v.optional(v.number()),
  unmarked: v.optional(v.number()),
});

/** A run or read that failed, and why: what `outcomeOf` (convex/shared/errors.ts) gives back. */
export const failure = v.object({ ok: v.literal(false), error: v.string() });

/** A match a run or read failed on, and why. */
export const matchFailure = v.object({ fixtureCode: v.number(), ...failure.fields });

/** Who started a sync: someone by hand, or its cron. */
export const syncTrigger = v.union(v.literal("manual"), v.literal("cron"));

// One row per run of footballSync.run, so a failed fetch is on record, never silent.
export const footballSyncFields = {
  trigger: syncTrigger,
  ranAt: v.number(),
  outcome: v.union(
    v.object({
      ok: v.literal(true),
      /** Only on runs before #3467, when Sportmonks' sync took these three over. */
      clubs: v.optional(tableWrites),
      players: v.optional(tableWrites),
      fixtures: v.optional(tableWrites),
      gameweeks: tableWrites,
      /** True when FPL sent no fixtures between seasons (#66);
       *  absent otherwise. */
      betweenSeasons: v.optional(v.literal(true)),
      /** Absent on runs before #49's scores. */
      scores: v.optional(scoreWrites),
    }),
    failure,
  ),
};

export const footballTables = {
  clubs: defineTable(clubRow.extend({ droppedAt, competition }))
    .index("by_code", ["code"])
    .index("by_droppedAt", ["droppedAt"])
    .index("by_competition", ["competition"]),
  /** `fplCode`: FPL's code for him, once Sportmonks' man is linked to him (S14.16, #1421), kept as a
   *  note when players move to Sportmonks' ids (Craig, 12 Nov 2026, on #1423). Absent while unlinked.
   *  `left`: a man the players switch found no link for, keyed since on a stand-in; he keeps his
   *  name and scores nothing more (S20.37). */
  players: defineTable(playerRecord.extend({ droppedAt, competition, fplCode: v.optional(v.number()), left: v.optional(v.literal(true)) }))
    .index("by_code", ["code"])
    .index("by_clubCode_and_droppedAt", ["clubCode", "droppedAt"])
    .index("by_droppedAt", ["droppedAt"])
    .index("by_competition", ["competition"])
    .searchIndex("search_fullName", { searchField: "fullName", filterFields: ["droppedAt"] }),
  fixtures: defineTable(fixtureRecord.extend({ droppedAt, competition }))
    .index("by_code", ["code"])
    .index("by_kickoff", ["kickoff"])
    .index("by_droppedAt_and_kickoff", ["droppedAt", "kickoff"])
    // A gameweek's matches, for the Premier League's fixtures and results (#49).
    .index("by_gameweek_and_droppedAt", ["gameweek", "droppedAt"])
    .index("by_competition", ["competition"]),
  /** Every competition's rounds, each season's kept: two competitions both have a round 1 (S20.39).
   *  New with #3468, in place of `gameweeks` and `sportmonksRounds`, so no row was held before it
   *  and each names its competition and season. */
  rounds: defineTable(roundRecord.extend({ droppedAt, competition: v.number() })).index("by_competition_and_season_and_number", [
    "competition",
    "season",
    "number",
  ]),
  footballSyncs: defineTable(footballSyncFields),
  /** Each player's number at his club, by FPL's `code`, from the Premier League's squad lists, which
   *  the old positions sync writes (#13). No screen reads it since Sportmonks' numbers went on
   *  `players` (#1427); it goes with that sync (#3459). */
  clubNumbers: defineTable({ code: v.number(), number: v.number() }).index("by_code", ["code"]),
  /** A club's total points in a season's Premier League table, set by the admin for a points
   *  deduction in place of what its results earn (spec/18, The table: "you hard override the total
   *  points", Craig, 1 Nov 2026; #898). `season` is the year it starts. No row: its results' total. */
  plPointsOverrides: defineTable({ season: v.number(), clubCode: v.number(), points: v.number() }).index("by_season_and_clubCode", [
    "season",
    "clubCode",
  ]),
  /** Each club's colours and shirt pattern, by FPL's season-stable club `code` (#838): the admin
   *  sets them on his dashboard (spec/15). No row while none are set: the club's shirt and mark
   *  are white, and it waits in the dashboard's queue. */
  clubColours: defineTable(clubColoursRecord.extend({ code: v.number() })).index("by_code", ["code"]),
  /** Each match's newest score, in every competition read, which feed gave it and when that read was
   *  made. `fullTimeAt`: when it was first read at full time, kept while it stays there, so when a
   *  gameweek's last match ended can be told afterwards (#1470); none for a match not at full time,
   *  one already there before it was kept, or one first read long after it was played. */
  matchScores: defineTable(scoreRead.extend({ feed: scoreFeed, readAt: v.number(), fullTimeAt: v.optional(v.number()), competition })).index("by_fixtureCode", [
    "fixtureCode",
  ]),
};
