import { defineTable } from "convex/server";
import { v } from "convex/values";
import { AVAILABILITIES, SIDELINE_KINDS } from "../availability/availabilities";
import { SHIRT_PATTERNS } from "../football/clubs/clubColours";
import { ASSIST_RULE } from "../football/feed/sportmonksAssistRule";

// The football the site holds: its own tables first, then Sportmonks' reads beside them.
//
// The real Premier League, as the football layer hands it over (#21). Each row is keyed on a
// season-stable code, Sportmonks' id for it, and names its clubs by their codes too, so a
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
 *  Sportmonks (spec/18 `S18.7`, #1938), each absent where the feed sends none. */
export const clubRow = clubRecord.extend({
  stadium: v.optional(v.string()),
  capacity: v.optional(v.number()),
  manager: v.optional(v.string()),
});

/** A club shirt's pattern (spec/12, Club colours: "plain or stripes now, more as a club needs one"). */
export const shirtPattern = v.union(...SHIRT_PATTERNS.map((pattern) => v.literal(pattern)));

/** A club's two colours, `#rrggbb` (the shirt a fan would name first, and its trim), and its
 *  shirt's pattern: the admin's (spec/15, The admin), seeded from convex/football/clubs/clubColours.ts. */
export const clubColoursRecord = v.object({ primary: v.string(), secondary: v.string(), pattern: shirtPattern });

/** Whether a player can play, as the platform holds it (spec/06, Availability): the feed's, or the
 *  admin's over it (`convex/availability/`). The auto team reads only this (spec/09). */
export const availability = v.union(...AVAILABILITIES.map((name) => v.literal(name)));

/** What keeps a man out, an injury or a ban, as Sportmonks names it. */
export const sidelineKind = v.union(...SIDELINE_KINDS.map((name) => v.literal(name)));

export const playerRecord = v.object({
  code: v.number(),
  /** His short display name, e.g. "Saka". */
  name: v.string(),
  fullName: v.string(),
  clubCode: v.number(),
  /** Whether the feed says he can play (spec/06, Availability): with none sent, he can. */
  availability: v.optional(availability),
  /** Why the feed says he can't, and when he is due back where it says, "" for one who can (S12.8). */
  availabilityReason: v.optional(v.string()),
  /** Whether what the feed says keeps him out is an injury or a ban (S05.59), none for one it
   *  keeps in. */
  sidelineKind: v.optional(sidelineKind),
  /** His date of birth, "2001-09-05", where the feed sends one (#1421). */
  birthDate: v.optional(v.string()),
  /** His photo's address, where Sportmonks has one (S12.7). */
  photo: v.optional(v.string()),
  /** His shirt number at his club (S05.68, #13), where Sportmonks sends one. */
  clubNumber: v.optional(v.number()),
  /** He goes by his whole name, "Gabriel Jesus" (S04.64): Sportmonks' common name is it, never an
   *  initial and surname. Absent for one cut as any other, or with no common name sent. */
  wholeName: v.optional(v.literal(true)),
});

/** The admin's say over whether a man's name shows whole or cut on the board and the pitch (S04.64),
 *  over the feed's `wholeName`. The feed never sends it, so a load keeps it. */
export const nameByHand = v.union(v.literal("whole"), v.literal("cut"));

export const fixtureRecord = v.object({
  code: v.number(),
  /** Null while a postponed match waits for a new date. */
  gameweek: v.union(v.number(), v.null()),
  homeClubCode: v.number(),
  awayClubCode: v.number(),
  /** Null while a match has no kickoff time. */
  kickoff: v.union(v.number(), v.null()),
});

/** One round of a competition's season, under the feed's own number:
 *  Sportmonks' round, a gameweek of the season where the competition is the one a league plays. */
export const roundRecord = v.object({
  /** The year its season starts, 2026 for 2026/27 (`seasonStartYear`, shared/time.ts). */
  season: v.number(),
  number: v.number(),
  /** The round's first kickoff, null while none of its
   *  matches has one. No league reads it: a league's deadline is its own rule (spec/03), worked out
   *  from the kickoffs. */
  deadline: v.union(v.number(), v.null()),
});

/** A club's row in its competition's real table, as Sportmonks' standings give it (spec/18 `S18.2`):
 *  the feed's place and record, never worked out here. */
export const standingRecord = v.object({
  clubId: v.number(),
  position: v.number(),
  played: v.number(),
  won: v.number(),
  drawn: v.number(),
  lost: v.number(),
  goalsFor: v.number(),
  goalsAgainst: v.number(),
  goalDifference: v.number(),
  points: v.number(),
});

// Each match's score and clock (#49, #50), written by more than one read, so kept apart from
// `fixtures`, one read's record rewritten whole: football/matches/matchScores.ts.

/** Where a match stands. */
export const matchState = v.union(v.literal("upcoming"), v.literal("live"), v.literal("halfTime"), v.literal("fullTime"));

/** Which of Sportmonks' reads a score came from (S20.39): the six-hourly one, or a live one, late
 *  stats' too. Kept because neither may move a match back a state the other moved it on to. */
export const scoreReader = v.union(v.literal("sixHourly"), v.literal("live"));

/** One match's score as one read gives it. */
export const scoreRead = v.object({
  fixtureCode: v.number(),
  state: matchState,
  /** Null before kickoff, when there is no score yet (Sportmonks can send 0-0 then). */
  homeGoals: v.union(v.number(), v.null()),
  awayGoals: v.union(v.number(), v.null()),
  /** The minute on the match clock, null before kickoff: whole minutes, which restart at 45
   *  for the second half and run on in stoppage. */
  minutes: v.union(v.number(), v.null()),
  /** How many of `minutes` are the half's stoppage time, 2 for 45+2' and 90+2' alike (spec/10
   *  S10.21), told by which half Sportmonks says is being played. Absent with none, and on every row
   *  saved before 23 Dec 2026. */
  stoppage: v.optional(v.number()),
});

/** A match whose score a read could not give, and why: kept on the run row, never written. */
export const scoreProblem = v.object({ fixtureCode: v.number(), problem: v.string() });

/** One run's share of the scores: the matches read, how many rows changed, and the problems. */
export const scoreWrites = v.object({ received: v.number(), written: v.number(), problems: v.array(scoreProblem) });

// The schema is live: clubs, players and fixtures hold rows written before #64, so every field
// added since is optional, or the next push would refuse those rows. Renaming a field is a
// migration, never an edit here: ARCHITECTURE.md's Data, "Changing a saved shape", says how.

/** When the feed stopped sending a held row: the `ranAt` of the first sync without it. Absent
 *  while the row is sent. The row is kept, never deleted, and unmarked when sent again, found by
 *  its key as ever: a player by his `code` (#64). */
export const droppedAt = v.optional(v.number());

/** When the six-hourly read first left out a held man, or a match with a kickoff, not yet marked
 *  `droppedAt`: one short read never marks him gone, only the next read in a row that leaves him out
 *  too (#4730). Absent while the row is sent, and taken off when it is sent again. */
const unsentAt = v.optional(v.number());

/** The season, by the year it starts, in which a match's line-up named a man no squad had sent
 *  (S20.52): the six-hourly read leaves him at his club until that season ends. Absent on every man a
 *  squad has sent, and taken off one it sends later. */
const lineupSeason = v.optional(v.number());

/** When the sync first held a man at his club now: set whenever his club changes, and mid-season when
 *  he comes to the league or back to it (#4503, #4638). Absent on a man there since before the season,
 *  and on one stored before #4638 who signed or came back mid-season: nothing says when he did. */
const clubSince = v.optional(v.number());

/** When the sync last saw a man come to the league, or back to it, once the season had begun: his
 *  weeks before then are none of his club's (#4806). A change of club alone never sets it. Absent on
 *  a man there since before the season, and on one stored before #4806. */
const arrivedAt = v.optional(v.number());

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

export const footballTables = {
  clubs: defineTable(clubRow.extend({ droppedAt, competition }))
    .index("by_code", ["code"])
    .index("by_droppedAt", ["droppedAt"])
    .index("by_competition", ["competition"]),
  players: defineTable(playerRecord.extend({ droppedAt, unsentAt, competition, lineupSeason, clubSince, arrivedAt, nameByHand: v.optional(nameByHand) }))
    .index("by_code", ["code"])
    .index("by_clubCode_and_droppedAt", ["clubCode", "droppedAt"])
    .index("by_droppedAt", ["droppedAt"])
    // Only the men out or doubtful, for the marks on Scouting's list (scouting/besideList.ts).
    .index("by_droppedAt_and_availability", ["droppedAt", "availability"])
    .index("by_competition", ["competition"]),
  fixtures: defineTable(
    fixtureRecord.extend({
      droppedAt,
      unsentAt,
      competition,
      /** The feed's round for a Premier League match, kept while its kickoff or the admin puts it
       *  in another gameweek or none, so the game log keeps its row in that round (spec/12, The
       *  player card; #4164). Absent on a row no sync has written since, and where no feed gave one. */
      round: v.optional(v.number()),
    }),
  )
    .index("by_code", ["code"])
    .index("by_kickoff", ["kickoff"])
    .index("by_droppedAt_and_kickoff", ["droppedAt", "kickoff"])
    // A gameweek's matches, for the Premier League's fixtures and results (#49).
    .index("by_gameweek_and_droppedAt", ["gameweek", "droppedAt"])
    // A round's matches wherever they are now, for the game log's postponed rows (#4164).
    .index("by_round_and_droppedAt", ["round", "droppedAt"])
    .index("by_competition", ["competition"]),
  /** Every competition's rounds, each season's kept: two competitions both have a round 1 (S20.39).
   *  New with #3468, in place of `gameweeks` and `sportmonksRounds`, so no row was held before it
   *  and each names its competition and season. */
  rounds: defineTable(roundRecord.extend({ droppedAt, competition: v.number() })).index("by_competition_and_season_and_number", [
    "competition",
    "season",
    "number",
  ]),
  /** Each competition's table for its current season, a row a club, by Sportmonks' ids (spec/18
   *  `S18.2`, #3824), rewritten by each six-hourly read (feed/sportmonksStandings.ts). `season`
   *  is the year it starts. New with #3824, so every field it brought is set. The live tick rewrites
   *  it too while a match of the competition is being played (spec/18 `S18.4`, #3825): `provisional`
   *  while one of them still is, and `gameweekStart` the club's place and points as the live
   *  gameweek began, absent before any live read (its points absent on one stamped before #4357). */
  clubStandings: defineTable(
    standingRecord.extend({
      competition: v.number(),
      season: v.number(),
      provisional: v.optional(v.boolean()),
      gameweekStart: v.optional(v.object({ gameweek: v.number(), position: v.number(), points: v.optional(v.number()) })),
    }),
  ).index("by_competition_and_season_and_clubId", [
    "competition",
    "season",
    "clubId",
  ]),
  /** A club's total points in a season's Premier League table, set by the admin for a points
   *  deduction in place of what its results earn (spec/18, The table: "you hard override the total
   *  points", Craig, 1 Nov 2026; #898). `season` is the year it starts. No row: its results' total. */
  clubPointsOverrides: defineTable({ season: v.number(), clubCode: v.number(), points: v.number() }).index("by_season_and_clubCode", [
    "season",
    "clubCode",
  ]),
  /** Each club's colours and shirt pattern, by FPL's season-stable club `code` (#838): the admin
   *  sets them on his dashboard (spec/15). No row while none are set: the club's shirt and mark
   *  are white, and it waits in the dashboard's queue. */
  clubColours: defineTable(clubColoursRecord.extend({ code: v.number() })).index("by_code", ["code"]),
  /** Each match's newest score, in every competition read, which read gave it and when that was
   *  made. `fullTimeAt`: when it was first read at full time, kept while it stays there, so when a
   *  gameweek's last match ended can be told afterwards (#1470); none for a match not at full time,
   *  one already there before it was kept, or one first read long after it was played. */
  matchScores: defineTable(scoreRead.extend({ readBy: scoreReader, readAt: v.number(), fullTimeAt: v.optional(v.number()), competition })).index("by_fixtureCode", [
    "fixtureCode",
  ]),
};

// Sportmonks' reads (#1391) of each competition on the list that is on (#1414), beside its clubs,
// players, fixtures, rounds and scores, which go into the site's own tables above (#3467). Each row
// is keyed on Sportmonks' own ids. football/feed/sportmonksSync.ts writes them.

/** One man in a match's lineups, by Sportmonks' player id, with his stats so far. */
export const sportmonksLineupMan = v.object({
  playerId: v.number(),
  teamId: v.number(),
  /** His name and club number on the team sheet (`S24.29`); absent where it sends none, and on a row
   *  read before they were kept. */
  name: v.optional(v.string()),
  number: v.optional(v.number()),
  /** Named to start (Sportmonks' lineup type), or on the bench. */
  started: v.boolean(),
  /** Sportmonks' `formation_field`, row and column, e.g. "2:3"; null on the bench. */
  formationField: v.union(v.string(), v.null()),
  formationPosition: v.union(v.number(), v.null()),
  /** His running totals, by Sportmonks' statistic type id (`lineups.details`). */
  stats: v.array(v.object({ typeId: v.number(), value: v.number() })),
});

/** One line of a match's events timeline: a goal, a card, a substitution, a VAR call. */
export const sportmonksEvent = v.object({
  id: v.number(),
  /** Sportmonks' event type id. */
  typeId: v.number(),
  minute: v.union(v.number(), v.null()),
  extraMinute: v.union(v.number(), v.null()),
  teamId: v.union(v.number(), v.null()),
  playerId: v.union(v.number(), v.null()),
  /** The other man in it: the one assisting a goal, or coming off for a substitute. */
  relatedPlayerId: v.union(v.number(), v.null()),
  /** The score after a goal, e.g. "1-0". */
  result: v.union(v.string(), v.null()),
  info: v.union(v.string(), v.null()),
  addition: v.union(v.string(), v.null()),
});

/** What makes a goal the same goal from read to read. */
const goalAnswered = sportmonksEvent.pick("typeId", "playerId", "teamId");

/** One goal Sportmonks sent with no assister, ruled by the site's assist rules (spec/24, #2819). */
export const ruledAssist = v.object({
  /** The goal's Sportmonks event id. */
  eventId: v.number(),
  assisterId: v.union(v.number(), v.null()),
  rule: v.union(...Object.values(ASSIST_RULE).map((rule) => v.literal(rule))),
  /** Settled by the rules alone (`S24.13`), by the admin (`S24.16`) or by the lock (`S24.22`);
   *  otherwise a dubious goal waiting (`S24.14`). */
  settled: v.boolean(),
});

/** One line of Sportmonks' text commentary near a dubious goal, as the admin reads it (`S24.19`). */
export const saidLine = v.object({ minute: v.number(), extraMinute: v.union(v.number(), v.null()), text: v.string(), isGoal: v.boolean() });

/** One competition Sportmonks is read for (#1414): data, never a constant, so a league the plan
 *  starts covering is a row turned on. Seeded with the beta's two (football/feed/sportmonks.ts). */
export const sportmonksCompetition = v.object({
  name: v.string(),
  /** Sportmonks' id for the league, e.g. 501 for the Scottish Premiership. */
  competition: v.number(),
  /** Whether the six-hourly read and the live tick read it. */
  on: v.boolean(),
  /** On each competition whose lineups the positions read reads while it is on
   *  (sportmonksPositionsSync.ts): data, never a constant (#3450). */
  positionsRead: v.optional(v.literal(true)),
});

/** One run of the six-hourly read for one competition: what each table took, or why it failed. */
export const sportmonksSyncFields = {
  competition,
  trigger: syncTrigger,
  ranAt: v.number(),
  outcome: v.union(
    v.object({
      ok: v.literal(true),
      clubs: tableWrites,
      players: tableWrites,
      fixtures: tableWrites,
      rounds: tableWrites,
      /** True when Sportmonks sent no fixtures between seasons, so none were upserted or marked. */
      betweenSeasons: v.optional(v.literal(true)),
      scores: scoreWrites,
      /** The clubs of the table read (S18.2): absent between seasons, and on runs before #3824. */
      standings: v.optional(tableWrites),
    }),
    failure,
  ),
};

/** One run of the positions read (#1419) for one competition: what it filed, and what the tables
 *  don't know yet. */
export const sportmonksPositionsSyncFields = {
  /** Absent on a run from before the read took more than one competition (#1427). */
  competition,
  trigger: syncTrigger,
  ranAt: v.number(),
  outcome: v.union(
    v.object({
      ok: v.literal(true),
      /** Played matches whose lineups were read this run, and those left for the next. */
      matchesRead: v.number(),
      matchesLeft: v.number(),
      /** Matches whose lineups can't be read as sent, each with why: not filed, so read again next
       *  run. Absent on a run from before they were set aside (#1427). */
      matchesRefused: v.optional(v.array(v.string())),
      startsAdded: v.number(),
      labelsReceived: v.number(),
      labelsChanged: v.number(),
      /** What positions/positionTables.ts doesn't know: each needs a row before it places anyone. */
      unknownFormations: v.array(v.string()),
      unknownLabels: v.array(v.string()),
    }),
    failure,
  ),
};

export const sportmonksTables = {
  sportmonksCompetitions: defineTable(sportmonksCompetition).index("by_competition", ["competition"]),
  /** Each match's lineups and events as the newest live read gave them, replaced whole by each
   *  that changes them, `readAt` that read's (#2000). */
  sportmonksMatches: defineTable({
    fixtureCode: v.number(),
    men: v.array(sportmonksLineupMan),
    /** By minute, then extra minute, as Sportmonks orders them. */
    events: v.array(sportmonksEvent),
    /** Its goals sent with no assister, each ruled (spec/24); absent on a row read before the rules ran. */
    ruledAssists: v.optional(v.array(ruledAssist)),
    readAt: v.number(),
  }).index("by_fixtureCode", ["fixtureCode"]),
  /** Each dubious goal waiting for the admin (spec/24 `S24.14`), and each he has settled, once for
   *  every league (`S24.16`): his answer is kept apart from the match row, so every later read lays it
   *  over the rules' pick. A waiting one goes once it is settled some other way: named by Sportmonks,
   *  struck off, or its match locked. Written by stats/dubiousGoalRows.ts and stats/dubiousGoals.ts. */
  dubiousGoals: defineTable({
    fixtureCode: v.number(),
    competition: v.number(),
    /** The goal's Sportmonks event id. */
    eventId: v.number(),
    waiting: v.boolean(),
    /** The rules' own pick, which counts until he settles it (`S24.15`). */
    pick: ruledAssist.pick("assisterId", "rule"),
    /** Sportmonks' commentary around the goal, in its order. */
    said: v.array(saidLine),
    /** The admin's answer, null for no assist, and the goal he gave it for: one whose scorer, side or
     *  kind the feed then changes is another goal, and waits again. */
    settled: v.optional(v.object({ assisterId: v.union(v.number(), v.null()), at: v.number(), goal: goalAnswered })),
  })
    .index("by_fixtureCode", ["fixtureCode"])
    .index("by_waiting", ["waiting"]),
  sportmonksSyncs: defineTable(sportmonksSyncFields).index("by_competition", ["competition"]),
  /** Each played match whose lineups the positions read has filed, so none is filed twice. */
  sportmonksLineupsRead: defineTable({ fixtureCode: v.number() }).index("by_fixtureCode", ["fixtureCode"]),
  sportmonksPositionsSyncs: defineTable(sportmonksPositionsSyncFields).index("by_competition", ["competition"]),
};
