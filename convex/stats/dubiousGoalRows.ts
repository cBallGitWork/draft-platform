import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { dubiousGoalsLockMs, statCorrectionWindowMs } from "../admin/platformSettings";
import { heldChunks, linesOf, writeChunks } from "../football/matches/commentaryChunks";
import { settledByStats, statsAssisterOf, type RuledAssist } from "../football/feed/sportmonksAssists";
import { sportmonksCommentary } from "../football/feed/sportmonksCommentary";
import { ASSIST_RULE } from "../football/feed/sportmonksAssistRule";
import { answered, besideScorer, goalAnswered, scoredAsAnswered, type SaidOfGoal } from "../football/feed/sportmonksDubiousGoals";
import { GOAL_TYPES } from "../football/feed/sportmonksEventStats";
import type { SportmonksEvent, SportmonksMan } from "../football/feed/sportmonksMatch";
import { sameValue } from "../scouting/scoutingPlayers";
import { assistTaken, goalMovesOf, sportmonksAgrees, statsPicksOf } from "./handSetStats";
import { dubiousGoalsOf, readMatchOf, statusOf } from "./matchRecordReads";
import { lockTime } from "./matchRecords";

// The dubious goals waiting for the admin, and his answers (spec/24, #2812): kept in step with each
// read of the match, and closed when its time comes. dubiousGoals.ts lists and settles them. Plain
// helpers: no Convex function lives here.

/** When a match over at `fullTimeAt` closes its dubious goals, settled or not (`S24.22`). */
export const goalsCloseAt = async (ctx: QueryCtx, { fullTimeAt }: Pick<Doc<"matchStatsStatus">, "fullTimeAt">): Promise<number> => fullTimeAt + (await dubiousGoalsLockMs(ctx));

/** Whether the match's dubious goals can no longer be settled at `now`: it is locked, or their time is
 *  up, though the lock itself is late. */
export async function goalsClosed(ctx: QueryCtx, status: Doc<"matchStatsStatus"> | null, now: number): Promise<boolean> {
  if (status === null) return false;
  return status.state === "locked" || now >= (await goalsCloseAt(ctx, status));
}

type Complete = Pick<Doc<"matchStatsStatus">, "fullTimeAt" | "workedOut"> & { completeAt: number };

/** When a complete match's correction window ends (`S07.2`). */
export const windowEndsAt = async (ctx: QueryCtx, { fullTimeAt, completeAt }: Complete): Promise<number> => lockTime(fullTimeAt, completeAt, await statCorrectionWindowMs(ctx));

/** When a complete match locks: its correction window's end, or, while a dubious goal waits or a man's
 *  stats are worked out (`S07.16`), the moment the goals close, if that is later (`S24.22`). */
export async function lockAtOf(ctx: QueryCtx, match: Complete & { fixtureCode: number }): Promise<number> {
  const windowEnds = await windowEndsAt(ctx, match);
  const waiting = match.workedOut === true || (await dubiousGoalsOf(ctx, match.fixtureCode)).some((row) => row.waiting);
  return waiting ? Math.max(windowEnds, await goalsCloseAt(ctx, match)) : windowEnds;
}

/** One read of a match, its goals sent with no assister ruled by the site's rules, and whether it had
 *  any commentary for them to go by. */
interface GoalsRead {
  fixtureCode: number;
  competition: number;
  men: SportmonksMan[];
  events: SportmonksEvent[];
  ruledNow: readonly RuledAssist[];
  commentary: boolean;
  said: readonly SaidOfGoal[];
  readAt: number;
}

/** The read's rulings as they stand, and the match's rows brought into step with them. The rules' pick
 *  gives way to the admin's answer (`S24.16`), and both to an assist Sportmonks' own stats carry
 *  (`S24.2`). A read with no commentary keeps each goal's last pick (spec/10 `S10.12`). His answer
 *  outlives a read that leaves the goal out, but not one that changes its scorer, side or kind. Once
 *  the goals close, each stays as last `held`, settled, whatever the rules now make of it (`S24.22`). */
export async function ruleGoals(ctx: MutationCtx, read: GoalsRead, held: readonly RuledAssist[]): Promise<RuledAssist[]> {
  const { fixtureCode, competition, men, events, commentary, said, readAt } = read;
  const rows = new Map((await dubiousGoalsOf(ctx, fixtureCode)).map((row) => [row.eventId, row]));
  const closed = await goalsClosed(ctx, await statusOf(ctx, fixtureCode), readAt);
  const eventOf = new Map(events.map((event) => [event.id, event]));
  const answers = await answersStanding(ctx, fixtureCode, eventOf);
  // The rules never pick Sportmonks' scorer, so only the admin's man for a goal is laid over its pick.
  const scorerOf = (eventId: number) => answers.find((answer) => answer.eventId === eventId)?.to ?? null;
  const ruledNow = [...read.ruledNow, ...assistsTaken(events, answers)];
  // A goal given to the man whose own stats carry its assist keeps him as its pick while they still do (#4293).
  const keepsStatsPick = (row: Doc<"dubiousGoals">) => {
    const [pick] = statsPicksOf([row]);
    return pick !== undefined && scorerOf(row.eventId) === pick.assisterId && statsAssisterOf({ events, men }, [...held, pick], row.eventId) === pick.assisterId;
  };
  const goals = ruledNow.map((now) => {
    const row = rows.get(now.eventId);
    const heldOne = held.find((one) => one.eventId === now.eventId);
    if (closed) return { pick: heldOne ?? now, row };
    const changed = row?.settled !== undefined && !sameValue(row.settled.goal, goalAnswered(eventOf.get(now.eventId)!));
    if (row !== undefined && keepsStatsPick(row)) return { pick: { ...now, ...row.pick, settled: false }, row, answer: changed ? undefined : row.settled };
    if (commentary || changed) return { pick: now, row, answer: changed ? undefined : row?.settled };
    return { pick: row === undefined ? (heldOne ?? now) : { ...now, ...row.pick, settled: false }, row, answer: row?.settled };
  });
  const laid = goals.map(({ pick, answer }) => besideScorer(answer === undefined ? pick : answered(pick.eventId, answer.assisterId, pick), scorerOf(pick.eventId)));
  // His own stats never give a man the assist of a goal the admin gave him (#4218).
  const goalsGiven = answers.filter(({ ownGoal }) => ownGoal !== true);
  const answeredEvents = events.map((event) => scoredAsAnswered(event, goalsGiven));
  const rulings = settledByStats({ events: answeredEvents, men }, laid, held).map((ruling) => (closed ? { ...ruling, settled: true } : ruling));

  for (const [index, { pick, row, answer }] of goals.entries()) {
    rows.delete(pick.eventId);
    const waiting = !rulings[index]!.settled;
    if (closed || (!waiting && answer === undefined)) {
      if (row !== undefined && (!closed || row.waiting)) await ctx.db.delete("dubiousGoals", row._id);
      continue;
    }
    const lines = commentary ? (said.find(({ eventId }) => eventId === pick.eventId)?.lines ?? []) : (row?.said ?? []);
    const next = { fixtureCode, competition, eventId: pick.eventId, waiting, pick: { assisterId: pick.assisterId, rule: pick.rule }, said: lines, ...(answer && { settled: answer }) };
    if (row === undefined) await ctx.db.insert("dubiousGoals", next);
    else if (!sameValue(fieldsOf(row), next)) await ctx.db.replace("dubiousGoals", row._id, next);
  }
  // A goal waiting that this read struck off, or gave its assister, holds the match no longer.
  for (const row of rows.values()) if (row.waiting) await ctx.db.delete("dubiousGoals", row._id);
  return rulings;
}

/** The admin's goal moves that still count against this read's goals (`S07.21`). */
async function answersStanding(ctx: QueryCtx, fixtureCode: number, eventOf: ReadonlyMap<number, SportmonksEvent>): Promise<Doc<"movedGoals">[]> {
  return (await goalMovesOf(ctx, fixtureCode)).filter((move) => {
    const event = eventOf.get(move.eventId);
    return event !== undefined && !sportmonksAgrees(event, move);
  });
}

/** A ruling of no assist, waiting for the admin, for each goal sent with an assister he has since given
 *  it to: that assist comes off him (#4158), so the goal is one the rules can't settle (`S24.14`). */
export const assistsTaken = (events: readonly SportmonksEvent[], answers: readonly Doc<"movedGoals">[]): RuledAssist[] =>
  events.flatMap((event) =>
    GOAL_TYPES.has(event.typeId) && assistTaken(answers.find(({ eventId }) => eventId === event.id) ?? null, event.relatedPlayerId)
      ? [{ eventId: event.id, assisterId: null, rule: ASSIST_RULE.none, settled: false }]
      : [],
  );

function fieldsOf({ _id, _creationTime, ...fields }: Doc<"dubiousGoals">) {
  return fields;
}

/** The match's goals still waiting closed as the rules picked them (`S24.22`): off the admin's list,
 *  settled on the match, and no longer under review in its commentary. No points move. */
export async function closeWaiting(ctx: MutationCtx, fixtureCode: number): Promise<void> {
  const waiting = await dropWaiting(ctx, fixtureCode);
  if (waiting.length === 0) return;
  const match = await readMatchOf(ctx, fixtureCode);
  if (match === null) return;
  const ruledAssists = (match.ruledAssists ?? []).map((ruling) => ({ ...ruling, settled: true }));
  await ctx.db.patch("sportmonksMatches", match._id, { ruledAssists });
  await rewriteGoals(ctx, { ...match, ruledAssists }, waiting.map(({ eventId }) => eventId));
}

/** The match's goals still waiting taken off the admin's list, and returned. On its own for a match
 *  marked never played, whose commentary stays as it was. */
export async function dropWaiting(ctx: MutationCtx, fixtureCode: number): Promise<Doc<"dubiousGoals">[]> {
  const waiting = (await dubiousGoalsOf(ctx, fixtureCode)).filter((row) => row.waiting);
  for (const row of waiting) await ctx.db.delete("dubiousGoals", row._id);
  return waiting;
}

/** Every goal of the match's gone, his answers too: it is to be played again (`S05.7`). */
export async function dropDubiousGoals(ctx: MutationCtx, fixtureCode: number): Promise<void> {
  for (const row of await dubiousGoalsOf(ctx, fixtureCode)) await ctx.db.delete("dubiousGoals", row._id);
}

type Ruled = Pick<Doc<"sportmonksMatches">, "fixtureCode" | "men" | "events" | "ruledAssists">;

/** These goals' lines in the match's stored commentary written again from their rulings (`S24.18`);
 *  nothing for a match with none stored, as another competition's. */
export async function rewriteGoals(ctx: MutationCtx, { fixtureCode, men, events, ruledAssists }: Ruled, eventIds: readonly number[]): Promise<void> {
  const chunks = await heldChunks(ctx, fixtureCode);
  if (chunks.length === 0) return;
  const nameById = new Map(men.flatMap(({ playerId, name }) => (name === undefined ? [] : [[playerId, name] as const])));
  const { lines } = sportmonksCommentary(events.filter(({ id }) => eventIds.includes(id)), nameById, ruledAssists);
  const written = new Map(lines.map((line) => [line.sourceId, line]));
  await writeChunks(ctx, fixtureCode, chunks, linesOf(chunks).map((line) => written.get(line.sourceId) ?? line));
}
