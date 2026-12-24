import { defineTable } from "convex/server";
import { v } from "convex/values";
import { competition, failure, scoreWrites, syncTrigger, tableWrites } from "./football";
import { sideRunFields } from "./live";
import { ASSIST_RULE } from "../football/sportmonks/sportmonksAssistRule";

// Sportmonks' reads (#1391) of each competition on the list that is on (#1414), beside its clubs,
// players, fixtures, rounds and scores, which go into the site's own tables (schema/football.ts,
// #3467). Each row is keyed on Sportmonks' own ids.
// football/sportmonks/sportmonksSync.ts writes them.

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
 *  starts covering is a row turned on. Seeded with the beta's two (sportmonks.ts). */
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

/** One live tick's run for one competition with a match on. */
export const sportmonksTickFields = { competition, ...sideRunFields };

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
  /** One row a live tick for each competition it found a match on in, each match read or why not. */
  sportmonksLiveTicks: defineTable(sportmonksTickFields).index("by_competition", ["competition"]),
};
