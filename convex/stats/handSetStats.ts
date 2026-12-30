import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { takeAllOrThrow } from "../shared/cappedRead";
import { readOnce } from "../shared/readOnce";
import { statsAssisterOf, type RuledAssist } from "../football/feed/sportmonksAssists";
import { ASSIST_RULE } from "../football/feed/sportmonksAssistRule";
import { isOwnGoal } from "../football/feed/sportmonksEventStats";
import type { SportmonksEvent } from "../football/feed/sportmonksMatch";
import { goalsWithMoves, WINNING_GOAL, winningScorer, type AnsweredGoals } from "../football/feed/sportmonksWinningGoal";
import { scoreOf } from "../football/matches/matchScores";
import { FULL_TIME, storeThresholdSteps } from "../matchup/thresholdSteps";
import { ASSISTS, GOALS, OWN_GOALS, type PlayerMatchRecord } from "./matchRecords";
import { dubiousGoalsOf, handSetOf, MATCH_GOALS_MOST, readMatchOf, statusOf, takenBackOf } from "./matchRecordReads";

// The figures the admin sets by hand, the goals he moves and the winning goal he ticks (`S07.11`,
// `S07.13`, `S07.17`, `S07.18`, `S07.21`;
// admin/matchStatEdits.ts), laid over a match's records wherever they are written, so a read never
// writes over one. Plain helpers: no Convex function lives here.

/** The figure the admin set for his stat in the match, or null with none. */
export function handSetFigureOf(ctx: QueryCtx, fixtureCode: number, playerCode: number, stat: string): Promise<Doc<"matchStatEdits"> | null> {
  return ctx.db
    .query("matchStatEdits")
    .withIndex("by_fixtureCode_and_playerCode_and_stat", (q) => q.eq("fixtureCode", fixtureCode).eq("playerCode", playerCode).eq("stat", stat))
    .unique();
}

/** Every goal the admin gave to another man in the match (`S07.18`), standing or dropped. */
export function goalMovesOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"movedGoals">[]> {
  return takeAllOrThrow(
    ctx.db.query("movedGoals").withIndex("by_fixtureCode_and_eventId", (q) => q.eq("fixtureCode", fixtureCode)),
    MATCH_GOALS_MOST,
    `Match ${fixtureCode} holds more than ${MATCH_GOALS_MOST} moved goals, so some would be lost`,
  );
}

/** Whether Sportmonks' newest read gives the goal (`event`) to the man the admin moved it to, the same
 *  way: his move then drops away (`S07.21`). */
export const sportmonksAgrees = (event: SportmonksEvent, { to, ownGoal }: Pick<Doc<"movedGoals">, "to" | "ownGoal">): boolean =>
  event.playerId === to && isOwnGoal(event) ===(ownGoal === true);

/** Each dubious goal's pick a man's own stats carry, as a ruling (`S24.2`): a goal the admin gives
 *  that man has its ruling cleared, and its row keeps him as the pick while the move stands, so a
 *  second goal for his side sent with no assister can't put his assist in doubt (#4293). */
export const statsPicksOf = (rows: readonly Pick<Doc<"dubiousGoals">, "eventId" | "pick">[]): RuledAssist[] =>
  rows.flatMap(({ eventId, pick }) => (pick.rule === ASSIST_RULE.statsAssist ? [{ eventId, ...pick, settled: true }] : []));

/** The match's stored rulings, with the stats assists its dubious goals keep (`statsPicksOf`). */
export const heldAssistsOf = async (ctx: QueryCtx, match: Doc<"sportmonksMatches">): Promise<RuledAssist[]> => [
  ...(match.ruledAssists ?? []),
  ...statsPicksOf(await dubiousGoalsOf(ctx, match.fixtureCode)),
];

/** The man Sportmonks' newest read has setting the goal (`event`) up: its named assister, else the man
 *  whose own stats carry its assist (`S24.2`) by the rulings `held` (`heldAssistsOf`), null with neither. */
export const sentAssisterOf = (match: Doc<"sportmonksMatches">, held: readonly RuledAssist[], event: SportmonksEvent): number | null =>
  event.relatedPlayerId ?? statsAssisterOf(match, held, event.id);

/** A goal the admin gave to `to`, off the man Sportmonks' newest read names (`sent`), null with none,
 *  and the man that read has setting it up (`assister`, `sentAssisterOf`), null with none. */
type MovedGoal = Pick<Doc<"movedGoals">, "eventId" | "to" | "ownGoal"> & { sent: { playerCode: number; ownGoal: boolean } | null; assister: number | null };

/** Every goal the admin gave to another man in the match that still counts (`S07.18`): never one
 *  Sportmonks has since given to his man too (`S07.21`), nor one its newest read no longer has, ruled out. */
export async function movedGoalsOf(ctx: QueryCtx, fixtureCode: number): Promise<MovedGoal[]> {
  const moves = await goalMovesOf(ctx, fixtureCode);
  if (moves.length === 0) return [];
  const match = await readMatchOf(ctx, fixtureCode);
  const held = match === null ? [] : await heldAssistsOf(ctx, match);
  return moves.flatMap((move) => {
    const event = match?.events.find(({ id }) => id === move.eventId);
    if (event === undefined || sportmonksAgrees(event, move)) return [];
    const { eventId, to, ownGoal } = move;
    const sent = event.playerId === null ? null : { playerCode: event.playerId, ownGoal: isOwnGoal(event) };
    return [{ eventId, to, ownGoal, sent, assister: sentAssisterOf(match!, held, event) }];
  });
}

/** Whether the admin gave the goal to the man Sportmonks has setting it up (`assister`): nobody holds
 *  both a goal and its assist, so that assist comes off him (#4158). */
export const assistTaken = (move: Pick<Doc<"movedGoals">, "to" | "ownGoal"> | null, assister: number | null): boolean =>
  move !== null && move.ownGoal !== true && move.to === assister;

/** The goals and own goals the admin's moves give him, less than none where they take his away, and
 *  the assists they take off him (`assistTaken`). */
export function movedTo(moves: readonly MovedGoal[], playerCode: number): Record<string, number> {
  const moved = { [GOALS]: 0, [OWN_GOALS]: 0, [ASSISTS]: 0 };
  for (const move of moves) {
    const { sent, to, ownGoal } = move;
    if (sent?.playerCode === playerCode) moved[sent.ownGoal ? OWN_GOALS : GOALS] -= 1;
    if (to === playerCode) moved[ownGoal === true ? OWN_GOALS : GOALS] += 1;
    if (to === playerCode && assistTaken(move, move.assister)) moved[ASSISTS] -= 1;
  }
  return moved;
}

/** His stats with each of `moved` moved by its count, never fewer than none. */
export function withGoalsMoved(stats: Record<string, number>, moved: Record<string, number>): Record<string, number> {
  const next = { ...stats };
  for (const [stat, by] of Object.entries(moved)) if (by !== 0) next[stat] = Math.max(0, (stats[stat] ?? 0) + by);
  return next;
}

/** The feed's figure kept beside his hand-set `stat` in the match moved `by`, never below none, where he
 *  set one: his own figure stands, and a read after the lock is compared with this (`lockedAsSent`). */
export async function moveKeptFeed(ctx: MutationCtx, fixtureCode: number, playerCode: number, stat: string, by: number): Promise<void> {
  const figure = await handSetFigureOf(ctx, fixtureCode, playerCode, stat);
  if (figure !== null && by !== 0) await ctx.db.patch("matchStatEdits", figure._id, { feed: withGoalsMoved({ [stat]: figure.feed ?? 0 }, { [stat]: by })[stat] });
}

/** The goal the admin ticked as the match's winning goal (`S07.11`), or null with none. */
export function winningGoalTickOf(ctx: QueryCtx, fixtureCode: number): Promise<Doc<"winningGoalTicks"> | null> {
  return ctx.db
    .query("winningGoalTicks")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** The man the match's winning goal goes to with the admin's answers laid over Sportmonks' goals
 *  (`winningScorer`), null before any read. */
export async function winningScorerOf(ctx: QueryCtx, fixtureCode: number): Promise<number | null> {
  const match = await readMatchOf(ctx, fixtureCode);
  if (match === null) return null;
  return winningScorer(await answeredGoalsOf(ctx, match), (await winningGoalTickOf(ctx, fixtureCode))?.eventId ?? null);
}

/** The match's goals with the admin's answers laid over them (`goalsWithMoves`), read against its held
 *  score: past full time its final score, so a goal Sportmonks never sent leaves them short (#4579).
 *  Before then, and where the admin took a mark of abandoned or awarded back, as one still being
 *  played, as an awarded score needn't be what its goals come to (football/feed/sportmonksStoreMatch.ts). */
export async function answeredGoalsOf(ctx: QueryCtx, { fixtureCode, events }: Pick<Doc<"sportmonksMatches">, "fixtureCode" | "events">): Promise<AnsweredGoals> {
  const held = await scoreOf(ctx, fixtureCode);
  const final = held?.state === "fullTime" && (await takenBackOf(ctx, fixtureCode)) === null;
  const score = final ? held : ({ fixtureCode, state: "live", homeGoals: null, awayGoals: null, minutes: null } as const);
  return goalsWithMoves(events, score, await movedGoalsOf(ctx, fixtureCode));
}

/** Each record with the goals the admin moved and the winning goal he ticked (`S07.11`, `S07.18`),
 *  then his figures, laid over its stats
 *  (`S07.17`). `fromFeed` says the records are a read's or full time's work-out: only then are the
 *  moves laid, as an admin's change starts from records holding them, and each figure's `feed` kept
 *  as the newest the read gave, moves and all; never for a man held as last read (`S07.13`), whose
 *  stats this read gave nothing new of and already hold them. `afterLock` lays only the moves and
 *  the winning goal, writes nothing and leaves his figures off: a read after the lock is compared,
 *  stat by stat he set, with the `feed` held at the lock (`lockedAsSent`), for its late corrections (`S07.2`). */
export async function withHandSet(
  ctx: MutationCtx,
  records: readonly PlayerMatchRecord[],
  fromFeed: boolean,
  { afterLock = false }: { afterLock?: boolean } = {},
): Promise<PlayerMatchRecord[]> {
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
    if (figures.length === 0 || afterLock) {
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

/** His locked stats with each figure the admin set given back as Sportmonks' own, the `feed` held at
 *  the lock, or none where it never sent one: what a read after the lock is compared with, so a
 *  change by Sportmonks to a stat he set is listed and his own figure never is (`S07.2`, `S07.17`). */
export function lockedAsSent(stats: Record<string, number>, figures: readonly Doc<"matchStatEdits">[]): Record<string, number> {
  const sent = { ...stats };
  for (const { stat, feed } of figures) {
    if (feed === undefined) delete sent[stat];
    else sent[stat] = feed;
  }
  return sent;
}

/** The match clock while it is being played, undefined after full time or with no clock read: where
 *  the line of a card or an assist the admin sets falls (spec/10 `S10.24`, #4633). */
export async function clockNowOf(ctx: QueryCtx, fixtureCode: number): Promise<number | undefined> {
  return (await statusOf(ctx, fixtureCode)) === null ? ((await scoreOf(ctx, fixtureCode))?.minutes ?? undefined) : undefined;
}

/** The threshold steps a write by hand makes, from his `held` row to his `records`, stored as a read's
 *  are: at the match clock while it is `playing`, at the end of the match after full time (spec/10
 *  `S10.24`, #4459). The next read lays his figure over its own, so sees no move of its own. */
export async function storeHandSetSteps(
  ctx: MutationCtx,
  { fixtureCode, playing, records, held }: { fixtureCode: number; playing: boolean; records: readonly PlayerMatchRecord[]; held: ReadonlyMap<number, Doc<"playerMatchStats">> },
): Promise<void> {
  const at = playing ? ((await scoreOf(ctx, fixtureCode))?.minutes ?? null) : FULL_TIME;
  await storeThresholdSteps(ctx, fixtureCode, at, records, held);
}
