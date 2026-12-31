import { defineTable } from "convex/server";
import { v } from "convex/values";
import { competition } from "./footballData";

/** How test mode took a gameweek to its end: played from a recording, or ended by Full time. */
export const testGameweekHow = v.union(v.literal("recording"), v.literal("fullTime"));
/** Where its run is: under way, all done, or stopped part-way by a failure. */
export const testGameweekState = v.union(v.literal("playing"), v.literal("done"), v.literal("stopped"));

export const gameweekTables = {
  /** A league's deadline for a gameweek once it has passed (#150): where it fell stays put, even if
   *  the first match is then postponed (spec/05). One row a league and gameweek, written at or
   *  after the deadline by deadlineRecorder.ts. */
  passedDeadlines: defineTable({
    leagueId: v.id("leagues"),
    gameweek: v.number(),
    deadline: v.number(),
    recordedAt: v.number(),
    /** Whether the league was still to draft as it passed (draft/draftRow.ts's `stillToDraft`), so
     *  the gameweek counts for nothing (S04.53) or stands (S04.62) whatever its squads hold later.
     *  Absent on a row recorded before it was kept: the league as it stands now is read instead. */
    stillToDraft: v.optional(v.boolean()),
  }).index("by_leagueId_and_gameweek", ["leagueId", "gameweek"]),
  /** A league's deadline for a gameweek FPL stopped sending, as it stood when FPL stopped (#202):
   *  "Keeps its last deadline" (Craig, 1 Nov 2026; spec/05). One row a league and gameweek, written
   *  by deadlineRecorder.ts's `keepDroppedDeadlines` before the gameweek is marked dropped. A
   *  passed deadline (`passedDeadlines`) wins over it; once it passes, it is recorded there too. */
  keptDeadlines: defineTable({
    leagueId: v.id("leagues"),
    gameweek: v.number(),
    deadline: v.number(),
    keptAt: v.number(),
  }).index("by_leagueId_and_gameweek", ["leagueId", "gameweek"]),
  /** A gameweek's first kickoff once it has passed (#414): where it fell stays put, even if that
   *  match then leaves the gameweek, so the site's scoring version for it can't change. One row a
   *  season and gameweek, site-wide, written by gameweeks/gameweekStarts.ts. */
  gameweekStarts: defineTable({
    competition,
    /** The year the season starts, as shared/time.ts's `seasonStartYear`. */
    season: v.number(),
    gameweek: v.number(),
    firstKickoff: v.number(),
    recordedAt: v.number(),
    /** When every match in it first locked, so it went final (spec/14 S14.39): kept if it reopens
     *  (S05.54), as a fix made after it never reaches it (S14.41). Absent while it is under way. */
    finalAt: v.optional(v.number()),
  }).index("by_season_and_gameweek", ["season", "gameweek"]),
  /** Each gameweek's first and last kickoff among the matches the feed still sends, one row a
   *  gameweek and season its kickoffs fall in (#2009): what a deadline reads, in place of the
   *  season's 380 matches. Kept by gameweeks/gameweekKickoffs.ts in the transaction of every write
   *  that adds, drops, moves or re-times a match; a gameweek with no kickoff time held has none. */
  gameweekKickoffs: defineTable({
    competition,
    gameweek: v.number(),
    /** The year the season starts, as shared/time.ts's `seasonStartYear`. */
    season: v.number(),
    firstKickoff: v.number(),
    lastKickoff: v.number(),
  }).index("by_gameweek_and_season", ["gameweek", "season"]),
  /** A feed's round's first kickoff as first seen (#1416): gameweek N's date window opens on the
   *  Friday or Tuesday of round N's (spec/05 S05.22, S05.72), so a later move never changes it. One row a season and
   *  round, site-wide, written by gameweeks/roundStarts.ts before the sync writes the matches. */
  roundStarts: defineTable({
    competition,
    /** The year the season starts, as shared/time.ts's `seasonStartYear`. */
    season: v.number(),
    round: v.number(),
    firstKickoff: v.number(),
    recordedAt: v.number(),
  }).index("by_season_and_round", ["season", "round"]),
  /** A match the admin has moved to another gameweek (#1417; spec/07 S07.9): the window rule
   *  (`roundStarts`) yields to it until he clears it. One row a match, by FPL's fixture `code`,
   *  written by gameweeks/matchMoves.ts. `unmoved` is the gameweek the window rule would give it
   *  (null for a postponed match the feed puts in no round), kept by each football sync, so a
   *  clear puts the match straight back there. */
  matchMoves: defineTable({
    competition,
    fixtureCode: v.number(),
    gameweek: v.number(),
    unmoved: v.union(v.number(), v.null()),
    movedAt: v.number(),
  }).index("by_fixtureCode", ["fixtureCode"]),
  /** Each move and clear the admin makes (#1417), seen only by him (spec/15: "His actions are
   *  logged where only he sees them"). `to` is null for a clear. Never changed once written. */
  matchMoveLog: defineTable({
    fixtureCode: v.number(),
    from: v.union(v.number(), v.null()),
    to: v.union(v.number(), v.null()),
    at: v.number(),
  }).index("by_at", ["at"]),
  /** The one deadline alarm pending, site-wide (#1329): at most one row, written only by
   *  deadlineRecorder.ts's `setDeadlineAlarm`, so it cancels or keeps the alarm by its id rather
   *  than scanning every scheduled function Convex keeps. */
  deadlineAlarms: defineTable({
    scheduledId: v.id("_scheduled_functions"),
    at: v.number(),
  }),
  /** A gameweek test mode has played or ended (spec/20 S20.46 to S20.48, S20.50), one row a season and
   *  gameweek: staging only, so empty on the live site. The real feed changes nothing in one from the
   *  moment its row is made (shared/testGameweeks.ts), and a run stopped part-way carries on from it
   *  (e2e/gameweekRun.ts). */
  testGameweeks: defineTable({
    /** The year the season starts, as shared/time.ts's `seasonStartYear`. */
    season: v.number(),
    gameweek: v.number(),
    how: testGameweekHow,
    state: testGameweekState,
    /** The matches ended so far. */
    fixtureCodes: v.array(v.number()),
    /** When it was started: the deadlines its start recorded carry the same moment. */
    startedAt: v.number(),
    /** When its last step finished, so a run whose job died can be told from one still going. */
    movedAt: v.number(),
    /** The season it was played from; absent for Full time. */
    recordedSeason: v.optional(v.number()),
    /** Why it stopped, while it is stopped. */
    problem: v.optional(v.string()),
    /** The leagues where a step failed, by name, so far or once done. */
    leaguesLeft: v.optional(v.array(v.string())),
  }).index("by_season_and_gameweek", ["season", "gameweek"]),
};
