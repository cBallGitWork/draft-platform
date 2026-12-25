import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { takeAllOrThrow } from "../shared/cappedRead";
import { readOnce } from "../shared/readOnce";
import { goalsOf, winningGoal, WORKED_OUT } from "../football/feed/sportmonksPlayerStats";
import { GOALS, OWN_GOALS, type PlayerMatchRecord } from "./matchRecords";
import { readMatchOf } from "./matchRecordReads";

/** The stat the winning goal is kept under. */
export const WINNING_GOAL = WORKED_OUT.winningGoal;

// The figures the admin sets by hand, the goals he moves and the winning goal he ticks (`S07.11`,
// `S07.13`, `S07.17`, `S07.18`;
// admin/matchStatEdits.ts), laid over a match's records wherever they are written, so a read never
// writes over one. Plain helpers: no Convex function lives here.

/** The most hand-set figures one match holds: a handful of stats for each of its eighty men, with
 *  room. More throws, never a silent cut. */
export const HAND_SET_MOST = 400;

/** Every figure the admin set by hand in the match. */
export function handSetOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"matchStatEdits">[]> {
  return takeAllOrThrow(
    ctx.db.query("matchStatEdits").withIndex("by_fixtureCode_and_playerCode_and_stat", (q) => q.eq("fixtureCode", fixtureCode)),
    HAND_SET_MOST,
    `Match ${fixtureCode} holds more than ${HAND_SET_MOST} hand-set figures, so some would be written over`,
  );
}

/** The figure the admin set for his stat in the match, or null with none. */
export function handSetFigureOf(ctx: QueryCtx, fixtureCode: number, playerCode: number, stat: string): Promise<Doc<"matchStatEdits"> | null> {
  return ctx.db
    .query("matchStatEdits")
    .withIndex("by_fixtureCode_and_playerCode_and_stat", (q) => q.eq("fixtureCode", fixtureCode).eq("playerCode", playerCode).eq("stat", stat))
    .unique();
}

/** The most goals of one match the admin can have moved: far past any match's. More throws, never a
 *  silent cut. */
const MOVED_GOALS_MOST = 40;

/** Every goal the admin gave to another man in the match (`S07.18`). */
export function movedGoalsOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"movedGoals">[]> {
  return takeAllOrThrow(
    ctx.db.query("movedGoals").withIndex("by_fixtureCode_and_eventId", (q) => q.eq("fixtureCode", fixtureCode)),
    MOVED_GOALS_MOST,
    `Match ${fixtureCode} holds more than ${MOVED_GOALS_MOST} moved goals, so some would be lost`,
  );
}

/** The goals and own goals the admin's moves give him, less than none where they take his away. */
function movedTo(moves: readonly Doc<"movedGoals">[], playerCode: number): Record<string, number> {
  const moved = { [GOALS]: 0, [OWN_GOALS]: 0 };
  for (const { from, to, ownGoal } of moves) {
    if (from === playerCode) moved[GOALS] -= 1;
    if (to === playerCode) moved[ownGoal === true ? OWN_GOALS : GOALS] += 1;
  }
  return moved;
}

/** His stats with each of `moved` moved by its count, never fewer than none. */
export function withGoalsMoved(stats: Record<string, number>, moved: Record<string, number>): Record<string, number> {
  const next = { ...stats };
  for (const [stat, by] of Object.entries(moved)) if (by !== 0) next[stat] = Math.max(0, (stats[stat] ?? 0) + by);
  return next;
}

/** The goal the admin ticked as the match's winning goal (`S07.11`), or null with none. */
export function winningGoalTickOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"winningGoalTicks"> | null> {
  return ctx.db
    .query("winningGoalTicks")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** The match's goals in the order the score went, each with the admin's move laid over it: its scorer
 *  the man he gave it to, and an own goal where he made it one (`S07.18`). */
export function goalsWithMoves(events: Doc<"sportmonksMatches">["events"], fixtureCode: number, moves: readonly Doc<"movedGoals">[]) {
  const moveOf = new Map(moves.map((move) => [move.eventId, move]));
  // As one still being played: the goals' own results give the score, all that is asked of them here.
  const score = { fixtureCode, state: "live", homeGoals: null, awayGoals: null, minutes: null } as const;
  return goalsOf({ score, events }).map((goal) => {
    const moved = moveOf.get(goal.eventId);
    return moved === undefined ? goal : { ...goal, playerId: moved.to, ownGoal: moved.ownGoal === true };
  });
}

/** The side the goals put ahead at the end, null for a draw. */
export function winnerOf(goals: readonly { side: "home" | "away" }[]): "home" | "away" | null {
  const home = goals.filter(({ side }) => side === "home").length;
  return home * 2 === goals.length ? null : home * 2 > goals.length ? "home" : "away";
}

/** The man the winning goal goes to with the admin's answers laid over Sportmonks' goals: the goal he
 *  ticked while its side won and it isn't an own goal, else the one that put the winners in front for
 *  good, each scored by the man he gave it to; null in a draw or for an own goal (`S07.11`, `S07.18`,
 *  `S07.20`). */
function winningScorer(goals: ReturnType<typeof goalsWithMoves>, tick: Doc<"winningGoalTicks"> | null): number | null {
  const winner = winnerOf(goals);
  if (winner === null) return null;
  const ticked = goals.find(({ eventId }) => eventId === tick?.eventId);
  const goal = ticked !== undefined && ticked.side === winner && !ticked.ownGoal ? ticked : winningGoal(goals, winner);
  return goal?.playerId ?? null;
}

/** The man the match's winning goal goes to as `winningScorer` gives it, null before any read. */
export async function winningScorerOf(ctx: QueryCtx, fixtureCode: number): Promise<number | null> {
  const match = await readMatchOf(ctx, fixtureCode);
  if (match === null) return null;
  return winningScorer(goalsWithMoves(match.events, fixtureCode, await movedGoalsOf(ctx, fixtureCode)), await winningGoalTickOf(ctx, fixtureCode));
}

/** Each record with the goals the admin moved and the winning goal he ticked (`S07.11`, `S07.18`),
 *  then his figures, laid over its stats
 *  (`S07.17`). `fromFeed` says the records are a read's or full time's work-out: only then are the
 *  moves laid, as an admin's change starts from records holding them, and each figure's `feed` kept
 *  as the newest the read gave, moves and all; never for a man held as last read (`S07.13`), whose
 *  stats this read gave nothing new of and already hold them. */
export async function withHandSet(ctx: MutationCtx, records: readonly PlayerMatchRecord[], fromFeed: boolean): Promise<PlayerMatchRecord[]> {
  const figuresOf = readOnce((fixtureCode: number) => handSetOf(ctx, fixtureCode));
  const movesOf = readOnce((fixtureCode: number) => movedGoalsOf(ctx, fixtureCode));
  // Undefined where he has neither moved a goal nor ticked one, so the read's own stands.
  const winningOf = readOnce(async (fixtureCode: number) =>
    (await movesOf(fixtureCode)).length > 0 || (await winningGoalTickOf(ctx, fixtureCode)) !== null ? winningScorerOf(ctx, fixtureCode) : undefined,
  );
  /** His sent stats with the goals moved, and the winning goal as the admin's answers give it where
   *  the record has one to give, from full time. */
  const answersLaid = async ({ fixtureCode, playerCode, stats }: PlayerMatchRecord): Promise<Record<string, number>> => {
    const moved = withGoalsMoved(stats, movedTo(await movesOf(fixtureCode), playerCode));
    const winning = WINNING_GOAL in stats ? await winningOf(fixtureCode) : undefined;
    return winning === undefined ? moved : { ...moved, [WINNING_GOAL]: winning === playerCode ? 1 : 0 };
  };
  const laid: PlayerMatchRecord[] = [];
  for (const sent of records) {
    const fresh = fromFeed && sent.held !== true;
    const record = fresh ? { ...sent, stats: await answersLaid(sent) } : sent;
    const figures = (await figuresOf(record.fixtureCode)).filter(({ playerCode }) => playerCode === record.playerCode);
    if (figures.length === 0) {
      laid.push(record);
      continue;
    }
    for (const figure of figures) {
      const given = record.stats[figure.stat];
      if (fresh && given !== figure.feed) await ctx.db.patch("matchStatEdits", figure._id, { feed: given });
    }
    laid.push({ ...record, stats: { ...record.stats, ...Object.fromEntries(figures.map(({ stat, value }) => [stat, value])) } });
  }
  return laid;
}
