import { defineTable } from "convex/server";
import { v } from "convex/values";
import { competition, failure, matchFailure } from "./footballData";

/** The live tick that runs itself near matches (#1999, stats/liveTicks.ts). */
export const liveTickFeed = v.literal("sportmonksLive");

export const liveStatsTables = {
  /** The live tick's next run, one row a feed, so a sync arming it never starts a second chain. */
  liveTickChains: defineTable({ feed: liveTickFeed, scheduledId: v.id("_scheduled_functions") }).index("by_feed", ["feed"]),
  /** One compact row a match while it is live (#2006, stats/livePrints.ts): each man's record as a
   *  print, so a tick reads this one row, not his every record, to find who moved. Its being there
   *  says the match's records are not yet in anyone's season totals; full time counts them and
   *  deletes it. */
  liveMatchPrints: defineTable({
    fixtureId: v.number(),
    prints: v.array(v.object({ playerId: v.number(), print: v.number() })),
    /** When the last read written was read, so an older one never overwrites it (spec/10
     *  `S10.12`); absent on rows from before it. */
    readAt: v.optional(v.number()),
  }).index("by_fixtureId", ["fixtureId"]),
  /** A live match whose points stay as last read (spec/10 `S10.12`): a tick couldn't read it, or
   *  its read was cut off. Apart from `liveMatchPrints`, which moves every minute, so a scoreboard
   *  reading it runs again only when the delay starts or ends. Gone at the next full read. */
  livePointsDelays: defineTable({ fixtureId: v.number(), delayedFrom: v.number() }).index("by_fixtureId", ["fixtureId"]),
};

// The live tick's side reads, each its own feed (#522, admin/sideRuns.ts): one row per run with a
// match to work on, so a failure is on record, never only a line in the logs.

/** One match a side read worked on: done, or why not. `waiting` marks a failure that is only a goal
 *  sent without its score yet, which emails nobody at first (`S15.23`, admin/feedState.ts). */
export const sideMatchOutcome = v.union(
  v.object({ fixtureId: v.number(), ok: v.literal(true) }),
  v.object({ ...matchFailure.fields, waiting: v.optional(v.literal(true)) }),
);

export const sideRunFields = {
  ranAt: v.number(),
  outcome: v.union(
    v.object({ ok: v.literal(true), matches: v.array(sideMatchOutcome) }),
    failure,
  ),
};

/** One live tick's run for one competition with a match on. */
export const sportmonksTickFields = { competition, ...sideRunFields };

export const sideRunTables = {
  teamSheetsRuns: defineTable(sideRunFields),
  teamStatsRuns: defineTable(sideRunFields),
  thresholdStepsRuns: defineTable(sideRunFields),
};

export const liveTickTables = {
  /** One row a live tick for each competition it found a match on in, each match read or why not. */
  sportmonksLiveTicks: defineTable(sportmonksTickFields).index("by_competition", ["competition"]),
};

// Each match's commentary as written from Sportmonks' read (#43, #1426, spec/10): one row a
// match for its delay and its lines in chunks, each read writing only the chunks it changes, and
// kept after the gameweek as written (football/matches/matchCommentary.ts, football/matches/commentaryChunks.ts).

/** How a ruled assist stands on its goal's line: under review, or settled for the reason given. */
export const ruledLine = v.object({ underReview: v.boolean(), reason: v.union(v.string(), v.null()) });

/** One of our lines, with the feed line it was written from, and that line's minute, type and men
 *  as the site's ids (null for a man it doesn't know), which the matchup sorts and prices by (#44).
 *  Those are absent on lines stored before they were kept; a match's next read writes them. */
export const commentaryLine = v.object({
  sourceId: v.number(),
  text: v.string(),
  minute: v.optional(v.union(v.number(), v.null())),
  addedMinute: v.optional(v.union(v.number(), v.null())),
  type: v.optional(v.string()),
  playerIds: v.optional(v.array(v.union(v.number(), v.null()))),
  /** On a goal sent with no assister, how its ruled assist stands (spec/24 `S24.18`). Absent on lines stored before it was kept. */
  ruled: v.optional(ruledLine),
  /** On a goal, its match and the score it made, "ARS 2–1 CHE" (`S10.37`). Absent on any other line, on
   *  a goal sent with no score yet, and on lines stored before it was kept. */
  score: v.optional(v.string()),
});

/** Why a match's commentary is delayed, and since when: a read that failed, a stream behind the
 *  match clock, or a line it could not word. */
const commentaryDelay = v.object({ reason: v.string(), since: v.number() });

export const commentaryTables = {
  matchCommentary: defineTable({
    fixtureId: v.number(),
    /** Null while the stream keeps up. */
    delayed: v.union(commentaryDelay, v.null()),
  }).index("by_fixtureId", ["fixtureId"]),
  /** A match's lines, COMMENTARY_LINES_A_CHUNK a row counted from its oldest (#2004), so a read
   *  that adds a line rewrites only the newest chunk, not every line the match has had. */
  commentaryChunks: defineTable({
    fixtureId: v.number(),
    /** 0 for the match's oldest lines. */
    chunk: v.number(),
    /** Newest first, as the feed's. */
    lines: v.array(commentaryLine),
  }).index("by_fixtureId_and_chunk", ["fixtureId", "chunk"]),
};

// The threshold lines' moments (#44, #835, spec/10): each read until the lock that showed a stat move a man's
// points, up or down, under some slot's pricing, with the clock then (matchup/thresholdSteps.ts).

/** One man's stat as a read showed it move his points. */
export const thresholdStep = v.object({
  playerId: v.number(),
  /** The rule's stat, a catalogue stat or an own stat, and his total before and after the read. */
  stat: v.string(),
  from: v.number(),
  to: v.number(),
  /** His minutes then, which a rule's minimum is judged by. */
  minutes: v.number(),
  /** His minutes before the read, which his total before is priced at (#4829); none on a step
   *  stored before they were kept. */
  minutesBefore: v.optional(v.number()),
});

export const thresholdStepTables = {
  /** A read's steps, at most THRESHOLD_STEPS_A_ROW a row (#871): a match's rows stay about as
   *  few as its reads, so a set whose roles adjust every pass fits in one query. */
  thresholdStepReads: defineTable({
    fixtureId: v.number(),
    /** The match clock then, null where the read gave none, or the read was from full time on. */
    minute: v.union(v.number(), v.null()),
    /** A read from full time until the lock (#4141): its steps fall at the end of the match. */
    fullTime: v.optional(v.literal(true)),
    steps: v.array(thresholdStep),
  }).index("by_fixtureId", ["fixtureId"]),
};

// Each match's five team stats (#45, spec/10, The match page): one row a match, replaced by each
// read that changes them, and kept after full time as last read (football/matches/matchTeamStats.ts).

/** A team stat; null while it hasn't been sent, which is never a nought. */
const teamStat = v.union(v.number(), v.null());

/** One side's five, as `football/feed/sportmonksTeamStats.ts` maps them (#1426). */
export const sideTeamStats = v.object({
  shots: teamStat,
  shotsOnTarget: teamStat,
  /** A share out of 100. */
  possession: teamStat,
  corners: teamStat,
  yellowCards: teamStat,
  redCards: teamStat,
});

export const teamStatsTables = {
  matchTeamStats: defineTable({
    fixtureId: v.number(),
    home: sideTeamStats,
    away: sideTeamStats,
  }).index("by_fixtureId", ["fixtureId"]),
};

// Each match's team sheets before kickoff (#45, spec/10, The match page: "From the lineups, about
// an hour before kickoff"): one row a match, replaced by each read that changes them, so a change
// made in the warm-up shows. From kickoff the match's records, written from the same sheets, are
// what the page shows (football/matches/matchTeamSheets.ts).

/** A starter's place in his side's formation, as Sportmonks draws it
 *  (football/feed/sportmonksTeamSheets.ts): the formation's label, his line (0 the keeper, counting up the pitch) and his place
 *  along it from the side's right. The match page's pitch stands him there (spec/10 S10.9). */
export const formationPlace = v.object({ formation: v.string(), line: v.number(), place: v.number() });

/** One man the sheets name, by his player id: a starter, or a substitute. `formationPlace` only for a
 *  starter on a sheet that draws its formation; absent on sheets held before it was kept. */
export const teamSheetMan = v.object({ playerId: v.number(), started: v.boolean(), formationPlace: v.optional(formationPlace) });

export const teamSheetTables = {
  matchTeamSheets: defineTable({
    fixtureId: v.number(),
    /** Both sides' men, home's first. */
    men: v.array(teamSheetMan),
  }).index("by_fixtureId", ["fixtureId"]),
};
