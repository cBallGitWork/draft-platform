import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { clubsByCode, playerByCode, playerNameOf } from "../football/clubs/players";
import { scoringSides } from "../football/feed/sportmonksAssistReader";
import { menToPick } from "../football/feed/sportmonksDubiousGoals";
import { answeredScorer, goalsWithMoves, winnerOf, winningGoalOf } from "../football/feed/sportmonksWinningGoal";
import { eventMinute } from "../football/feed/sportmonksCommentary";
import { GOAL_TYPES } from "../football/feed/sportmonksEventStats";
import { SM_EVENT_TYPE } from "../football/feed/sportmonksIds";
import { fixtureByCode } from "../football/matches/fixtures";
import { positionsNow, type PositionsNow } from "../positions/playerPositions";
import { EVERY_LEAGUE } from "../positions/positionSettings";
import { matchStatsState, position } from "../schema";
import { DOUBLED_STATS, STAT_CATALOGUE } from "../scoring/statCatalogueList";
import { takeAllOrThrow } from "../shared/cappedRead";
import { inPremierLeague } from "../shared/competitions";
import { adminOf } from "../shared/leagueAccess";
import { handSetOf, movedGoalsOf, movedTo, winningGoalTickOf } from "../stats/handSetStats";
import { ASSISTS, GOALS, MINUTES_STAT } from "../stats/matchRecords";
import { matchRecordOf, matchRecordsOf, readMatchOf, statusOf } from "../stats/matchRecordReads";
import { lockAtNow } from "../stats/matchStats";

// What the admin's Matches tab reads of a played match (spec/07 S07.13, S07.16, S07.17, S07.19; #3878,
// part of #2194; docs/design/approved/admin-matches/README.md): its goals and each side's men who played,
// one man's figures (Sportmonks', worked out, his), and the marks on the tab, the fixture, the club and
// the man for one with no stats or a Sportmonks figure that differs from his; and each goal with his
// answer for it and what he can answer (S07.11, S07.18, S07.20; #3967). admin/matchStatEdits.ts writes
// his figures and answers.

/** The most matches past full time and not yet locked at once: a gameweek's, with room. More throws,
 *  never a silent cut. */
const UNLOCKED_MOST = 60;

/** What marks a man, a club, a match or the tab: men who played with no stats from Sportmonks
 *  (`S07.13`), and those where Sportmonks' figure differs from the admin's (`S07.17`). */
const marks = v.object({ noStats: v.number(), newer: v.number() });
type Marks = Infer<typeof marks>;

/** Whose figure one is: the admin's own, a goal he moved counted, full time's work-out, or Sportmonks'. */
const figureSource = v.union(v.literal("yours"), v.literal("workedOut"), v.literal("sportmonks"));
export type FigureSource = Infer<typeof figureSource>;

const man = v.object({
  playerCode: v.number(),
  name: v.string(),
  /** His first position now, as every league's screens show him; none before a feed names him. */
  position: v.union(position, v.null()),
  started: v.boolean(),
  /** Null where Sportmonks sent him nothing and nothing was worked out or set. */
  minutes: v.union(v.number(), v.null()),
  goals: v.union(v.number(), v.null()),
  assists: v.union(v.number(), v.null()),
  sources: v.object({ minutes: figureSource, goals: figureSource, assists: figureSource }),
  noStats: v.boolean(),
  newer: v.boolean(),
});

const scorer = v.object({ playerCode: v.number(), name: v.string() });
const pickMan = v.object({ playerCode: v.number(), name: v.string(), position: v.union(position, v.null()) });

const goal = v.object({
  eventId: v.number(),
  minute: v.union(v.string(), v.null()),
  /** The club it counts for: an own goal's is the other side's. */
  clubCode: v.union(v.number(), v.null()),
  /** Its scorer and whether it was an own goal, the admin's answer laid over Sportmonks' (`S07.18`). */
  scorer: v.union(scorer, v.null()),
  ownGoal: v.boolean(),
  /** Sportmonks' scorer, whom "give it back" returns it to. */
  sportmonks: v.union(scorer, v.null()),
  /** The admin gave it to another man or made it an own goal. */
  moved: v.boolean(),
  /** The match's winning goal, past full time (`S07.11`). */
  winner: v.boolean(),
  /** What he can answer, null for Sportmonks' own goal or a goal with no scorer named: the men on its
   *  side who had been on by then, Sportmonks' scorer among them, the other side's for an own goal,
   *  and whether the winning goal tick shows: past full time, on the winners' goal that isn't an own
   *  goal, never in a draw (`S07.20`). */
  answer: v.union(v.object({ men: v.array(pickMan), otherMen: v.array(pickMan), canWin: v.boolean() }), v.null()),
});

const statRow = v.object({
  stat: v.string(),
  sportmonks: v.union(v.number(), v.null()),
  /** Full time's figure for a man Sportmonks sent nothing for (`S07.16`). */
  workedOut: v.union(v.number(), v.null()),
  yours: v.union(v.number(), v.null()),
  /** Sportmonks' figure is there and isn't his (`S07.17`). */
  newer: v.boolean(),
});

/** The tab's marks, and each match's past full time and not yet locked that has any. */
export const tabMarks = query({
  args: {},
  returns: v.object({ total: marks, matches: v.array(v.object({ fixtureCode: v.number(), marks })) }),
  handler: async (ctx) => {
    await adminOf(ctx);
    const total = { noStats: 0, newer: 0 };
    const matches = [];
    for (const state of ["provisional", "complete"] as const) {
      const rows = await takeAllOrThrow(
        ctx.db.query("matchStatsStatus").withIndex("by_state_and_fullTimeAt", (q) => q.eq("state", state)),
        UNLOCKED_MOST,
        `More than ${UNLOCKED_MOST} matches are ${state}, so the Matches tab's count would be cut short`,
      );
      for (const { fixtureCode } of rows.filter(inPremierLeague)) {
        const counted = sumMarks((await menOf(ctx, fixtureCode)).map(({ marked }) => marked));
        if (counted.noStats + counted.newer === 0) continue;
        matches.push({ fixtureCode, marks: counted });
        total.noStats += counted.noStats;
        total.newer += counted.newer;
      }
    }
    return { total, matches };
  },
});

/** A match's goals and each side, home first, by name, with its men who played and its marks; its
 *  stats' state, locked when the tab only shows it (`S07.19`), and when it locks where that is set
 *  (`S07.16`). */
export const matchOf = query({
  args: { fixtureCode: v.number() },
  returns: v.object({
    state: matchStatsState,
    locksAt: v.union(v.number(), v.null()),
    goals: v.array(goal),
    sides: v.array(v.object({ clubCode: v.number(), name: v.string(), marks, men: v.array(man) })),
  }),
  handler: async (ctx, { fixtureCode }) => {
    await adminOf(ctx);
    const fixture = await fixtureByCode(ctx, fixtureCode);
    if (fixture === null) throw new Error(`The Matches tab asked for match ${fixtureCode}, which the football data doesn't hold`);
    const men = await menOf(ctx, fixtureCode);
    for (const each of men) {
      each.clubCode ??= (await playerByCode(ctx, each.row.playerCode))?.clubCode;
      if (each.clubCode !== fixture.homeClubCode && each.clubCode !== fixture.awayClubCode) {
        throw new Error(`Player ${each.row.playerCode} played in match ${fixtureCode} for club ${each.clubCode}, neither of its sides`);
      }
    }
    const clubs = clubsByCode(ctx);
    const positionsOf = await positionsNow(ctx, EVERY_LEAGUE);
    const sides = [];
    for (const clubCode of [fixture.homeClubCode, fixture.awayClubCode]) {
      const his = men.filter((each) => each.clubCode === clubCode);
      sides.push({ clubCode, name: (await clubs(clubCode)).name, marks: sumMarks(his.map(({ marked }) => marked)), men: await Promise.all(his.map((each) => manOf(ctx, each, positionsOf))) });
    }
    const status = await statusOf(ctx, fixtureCode);
    const locksAt = status === null ? null : await lockAtNow(ctx, status);
    return { state: status?.state ?? "provisional", locksAt, goals: await goalsOf(ctx, fixtureCode, status !== null, positionsOf), sides };
  },
});

/** One man's figures in the match, stat by stat in the catalogue's order, each he holds or the admin set. */
export const playerStatsOf = query({
  args: { fixtureCode: v.number(), playerCode: v.number() },
  returns: v.object({ locked: v.boolean(), stats: v.array(statRow) }),
  handler: async (ctx, { fixtureCode, playerCode }) => {
    await adminOf(ctx);
    const row = await matchRecordOf(ctx, fixtureCode, playerCode);
    if (row === null) throw new Error(`The Matches tab asked for player ${playerCode} in match ${fixtureCode}, who has no record there`);
    const edits = (await handSetOf(ctx, fixtureCode)).filter((edit) => edit.playerCode === playerCode);
    const held = new Set([...Object.keys(row.stats).filter((stat) => !DOUBLED_STATS.has(stat)), ...edits.map(({ stat }) => stat)]);
    const stats = STAT_CATALOGUE.filter(({ stat }) => held.has(stat)).map(({ stat }) => statRowOf(row, stat, edits.find((edit) => edit.stat === stat)));
    return { locked: await isLocked(ctx, fixtureCode), stats };
  },
});

/** His figure for `stat`: under the admin's, what a read or full time's work-out gave (`feed`). */
function statRowOf(row: Doc<"playerMatchStats">, stat: string, edit: Doc<"matchStatEdits"> | undefined): Infer<typeof statRow> {
  const given = (edit === undefined ? row.stats[stat] : edit.feed) ?? null;
  const workedOut = row.workedOut?.includes(stat) === true;
  const sportmonks = workedOut ? null : given;
  const yours = edit?.value ?? null;
  return { stat, sportmonks, workedOut: workedOut ? given : null, yours, newer: yours !== null && sportmonks !== null && sportmonks !== yours };
}

interface HeldMan {
  row: Doc<"playerMatchStats">;
  clubCode: number | undefined;
  marked: Marks;
  /** The stats whose figure is the admin's: those he typed, and goals where he moved one. */
  yours: ReadonlySet<string>;
}

/** The match's men who played, each with his marks. */
async function menOf(ctx: QueryCtx, fixtureCode: number): Promise<HeldMan[]> {
  const edits = await handSetOf(ctx, fixtureCode);
  const moves = await movedGoalsOf(ctx, fixtureCode);
  const rows = (await matchRecordsOf(ctx, fixtureCode, "the Matches tab's men")).filter(({ played }) => played === true);
  return rows.map((row) => {
    const his = edits.filter(({ playerCode }) => playerCode === row.playerCode);
    const newer = his.some((edit) => statRowOf(row, edit.stat, edit).newer);
    const movedStats = Object.entries(movedTo(moves, row.playerCode)).filter(([, by]) => by !== 0);
    const yours = new Set([...his.map(({ stat }) => stat), ...movedStats.map(([stat]) => stat)]);
    return { row, clubCode: row.clubCode, marked: { noStats: row.arrived ? 0 : 1, newer: newer ? 1 : 0 }, yours };
  });
}

async function manOf(ctx: QueryCtx, { row, marked, yours }: HeldMan, positionsOf: PositionsNow): Promise<Infer<typeof man>> {
  const figure = (stat: string) => row.stats[stat] ?? (row.arrived ? 0 : null);
  const sourceOf = (stat: string): FigureSource => (yours.has(stat) ? "yours" : row.workedOut?.includes(stat) === true ? "workedOut" : "sportmonks");
  return {
    playerCode: row.playerCode,
    name: await playerNameOf(ctx, row.playerCode),
    position: (await positionsOf(row.playerCode))[0] ?? null,
    started: row.started,
    minutes: figure(MINUTES_STAT),
    goals: figure(GOALS),
    assists: figure(ASSISTS),
    sources: { minutes: sourceOf(MINUTES_STAT), goals: sourceOf(GOALS), assists: sourceOf(ASSISTS) },
    noStats: marked.noStats > 0,
    newer: marked.newer > 0,
  };
}

/** The match's goals as Sportmonks' newest live read sent them, each with the admin's answer laid over
 *  it and what he can answer (`S07.18`); the winning goal only past full time (`fullTime`, `S07.11`).
 *  None before any read. */
async function goalsOf(ctx: QueryCtx, fixtureCode: number, fullTime: boolean, positionsOf: PositionsNow): Promise<Infer<typeof goal>[]> {
  const match = await readMatchOf(ctx, fixtureCode);
  if (match === null) return [];
  const sideOf = scoringSides(match.men);
  const answers = await movedGoalsOf(ctx, fixtureCode);
  const answered = fullTime ? goalsWithMoves(match.events, fixtureCode, answers) : [];
  const winning = fullTime ? winningGoalOf(answered, (await winningGoalTickOf(ctx, fixtureCode))?.eventId ?? null) : null;
  const winnerSide = winnerOf(answered);
  const scorerOf = async (playerCode: number | null) => (playerCode === null ? null : { playerCode, name: await playerNameOf(ctx, playerCode) });
  const pickOf = async ({ playerId }: { playerId: number }) => ({ playerCode: playerId, name: await playerNameOf(ctx, playerId), position: (await positionsOf(playerId))[0] ?? null });
  const goals = [];
  for (const event of match.events.filter(({ typeId }) => GOAL_TYPES.has(typeId))) {
    const sentOwnGoal = event.typeId === SM_EVENT_TYPE.ownGoal;
    const laid = answeredScorer({ eventId: event.id, playerId: event.playerId, ownGoal: sentOwnGoal }, answers);
    let answer = null;
    if (!sentOwnGoal && event.playerId !== null) {
      // Sportmonks' scorer among the men he can give it to, in the team sheet's order, so he can be picked back.
      const onBy = new Set(menToPick(match, event, null).map(({ man }) => man.playerId));
      const men = match.men.filter(({ playerId }) => onBy.has(playerId) || playerId === event.playerId);
      const side = answered.find(({ eventId }) => eventId === event.id)?.side;
      const canWin = fullTime && winnerSide !== null && side === winnerSide && !laid.ownGoal;
      answer = { men: await Promise.all(men.map(pickOf)), otherMen: await Promise.all(menToPick(match, event, null, true).map(({ man }) => pickOf(man))), canWin };
    }
    goals.push({
      eventId: event.id,
      minute: eventMinute(event),
      clubCode: sideOf(event),
      scorer: await scorerOf(laid.playerId),
      ownGoal: laid.ownGoal,
      sportmonks: await scorerOf(event.playerId),
      moved: answers.some((each) => each.eventId === event.id),
      winner: winning?.eventId === event.id,
      answer,
    });
  }
  return goals;
}

const sumMarks = (each: readonly Marks[]): Marks => ({ noStats: each.reduce((sum, { noStats }) => sum + noStats, 0), newer: each.reduce((sum, { newer }) => sum + newer, 0) });

const isLocked = async (ctx: QueryCtx, fixtureCode: number) => (await statusOf(ctx, fixtureCode))?.state === "locked";
