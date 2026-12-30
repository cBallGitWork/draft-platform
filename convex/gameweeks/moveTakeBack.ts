import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { fixtureByCode, seasonOfMatches } from "../football/matches/fixtures";
import { draftOf, isOver, lastPickIn } from "../draft/draftRow";
import { dropUnwrittenRecap } from "../home/recaps";
import { MOST_TEAMS } from "../leagues/leagueLimits";
import { unlockDeadlineLetters } from "../mail/deadlineLetter";
import { historyOf, inForce } from "../rules/rulesHistory";
import { everyLeague, takeAllOrThrow } from "../shared/cappedRead";
import { teamsOf } from "../shared/leagueAccess";
import { seasonStartAt } from "../shared/time";
import { waiverOrderRow } from "../waivers/orderSwitch";
import { CHECK_MS } from "../waivers/waiverTimes";
import { earliestOf, isLocked, leagueDeadline, type ScheduledMatch } from "./deadline";
import { firstKickoffs } from "./gameweekStarts";
import { scheduledMatches } from "./leagueDeadlines";
import { nextOpenGameweek } from "./saveGameweek";

// The admin's move of a match taken back, by undoing it or moving the match on (matchMoves.ts,
// #4441): a move into a gameweek can pass its deadline at once (#1417), and once recorded a passed
// deadline wins over the kickoffs (deadline.ts), so the gameweek would stay locked, every save
// going to the one after it, though the match has gone. What passed only because a moved match was
// in it is taken back, whichever of his moves is undone last (#4581); what has passed by the
// gameweek's own matches, or by a moved match at its own kickoff before it was called off, stays
// where it fell (S05.25).

/** The most moves and clears of one season's log read at once: each is one by the admin's hand. */
const MOVES_READ_MOST = 2000;

/** What the season's log says of the matches the admin had moved into a gameweek. */
interface MovesIn {
  /** The matches he had moved into the gameweek at `at`, by code. */
  at(at: number): ReadonlySet<number>;
  /** The earliest moment one of the matches he had moved into the gameweek just before this move
   *  has been in it since, or null where none was. */
  since: number | null;
  /** Each match he has moved into it this season, in it now or not, as it is now scheduled there. */
  scheduled: ReadonlyMap<number, ScheduledMatch>;
}

/** The season's moves into `gameweek` up to `now`, the one being made, `made`, set aside, so a
 *  deadline recorded as it began still reads as passed with the moved match in. */
async function movesInto(ctx: MutationCtx, gameweek: number, made: Id<"matchMoveLog">, now: number): Promise<MovesIn> {
  const logged = await takeAllOrThrow(
    ctx.db.query("matchMoveLog").withIndex("by_at", (q) => q.gte("at", seasonStartAt(now)).lte("at", now)),
    MOVES_READ_MOST,
    `More than ${MOVES_READ_MOST} match moves are logged this season, so some would keep a gameweek locked by a move taken back`,
  );
  const log = logged.filter(({ _id }) => _id !== made);
  const scheduled = new Map<number, ScheduledMatch>();
  for (const { fixtureCode, to } of log) {
    if (to !== gameweek || scheduled.has(fixtureCode)) continue;
    // A logged match was held when he moved it, and a match is never deleted (football/matches/fixtures.ts).
    scheduled.set(fixtureCode, { gameweek, kickoff: (await fixtureByCode(ctx, fixtureCode))?.kickoff ?? null });
  }
  const movesIn = (time: number) => {
    const latest = new Map<number, Doc<"matchMoveLog">>();
    for (const row of log) if (row.at <= time) latest.set(row.fixtureCode, row);
    return [...latest.values()].filter(({ from, to }) => to === gameweek && from !== gameweek);
  };
  const at = (time: number) => new Set(movesIn(time).map(({ fixtureCode }) => fixtureCode));
  return { at, since: earliestOf(movesIn(now).map((row) => row.at)), scheduled };
}

/** Takes back, in `gameweek`, the one a moved match has just left, what passed only because a moved
 *  match was in it: its first kickoff, recorded while one was, where none of its matches has now
 *  kicked off; and in each league a deadline recorded while one was, where its own matches now put
 *  it still to come and the moved matches, as they are now scheduled, would still put it where it
 *  fell, with its benches' stars, its stored fixtures, "locked" on its deadline letters and a recap
 *  still being written, the line-ups saved since for the gameweek after made its own, so it opens
 *  again until its own deadline and is recorded again as that passes; and in each league the waiver
 *  run skipped since a moved match came in unmade, whatever its deadline.
 *  `made` is the log row of the move taking it back. */
export async function takeBackPassed(ctx: MutationCtx, gameweek: number, made: Id<"matchMoveLog">, now: number): Promise<void> {
  const matches = await scheduledMatches(ctx);
  const moves = await movesInto(ctx, gameweek, made, now);
  const firstKickoff = firstKickoffs(matches).get(gameweek);
  if (firstKickoff === undefined || firstKickoff > now) await takeBackStart(ctx, matches, gameweek, moves);
  for (const league of await everyLeague(ctx, "so some would keep a gameweek locked by a move taken back")) {
    await takeBackDeadline(ctx, league, matches, gameweek, moves, now);
    if (moves.since !== null) await takeBackSkippedRun(ctx, league._id, moves.since);
  }
}

async function takeBackStart(ctx: MutationCtx, matches: readonly ScheduledMatch[], gameweek: number, moves: MovesIn): Promise<void> {
  const season = seasonOfMatches(matches);
  if (season === null) return;
  const start = await ctx.db
    .query("gameweekStarts")
    .withIndex("by_season_and_gameweek", (q) => q.eq("season", season).eq("gameweek", gameweek))
    .unique();
  if (start !== null && moves.at(start.recordedAt).size > 0) await ctx.db.delete("gameweekStarts", start._id);
}

async function takeBackDeadline(
  ctx: MutationCtx,
  league: Doc<"leagues">,
  matches: readonly ScheduledMatch[],
  gameweek: number,
  moves: MovesIn,
  now: number,
): Promise<void> {
  const leagueId = league._id;
  const passed = await ctx.db
    .query("passedDeadlines")
    .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek))
    .unique();
  if (passed === null) return;
  const movedIn = [...moves.at(passed.recordedAt)].flatMap((code) => moves.scheduled.get(code) ?? []);
  if (movedIn.length === 0) return;
  const rules = inForce(await historyOf(ctx, leagueId), gameweek)?.rules;
  if (rules === undefined) return;
  // Its own deadline, as its matches now put it, the recorded one set aside.
  if (isLocked(leagueDeadline(gameweek, matches, rules.deadline, null), now)) return;
  // A moved match called off or re-timed since no longer puts it where it fell: it fell at that match's own time.
  if (leagueDeadline(gameweek, [...matches, ...movedIn], rules.deadline, null) !== passed.deadline) return;
  const savedTo = await nextOpenGameweek(ctx, leagueId, now, matches);
  await ctx.db.delete("passedDeadlines", passed._id);
  await takeBackSaves(ctx, leagueId, savedTo, await nextOpenGameweek(ctx, leagueId, now, matches));
  const stars = await takeAllOrThrow(
    ctx.db.query("deadlineStars").withIndex("by_leagueId_and_gameweek_and_teamId", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek)),
    MOST_TEAMS,
    `More than ${MOST_TEAMS} teams' benches are kept for one gameweek of ${leagueId}, so some would keep stars from a deadline taken back`,
  );
  for (const { _id } of stars) await ctx.db.delete("deadlineStars", _id);
  const stored = await ctx.db
    .query("playedFixtures")
    .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek))
    .unique();
  if (stored !== null) await ctx.db.delete("playedFixtures", stored._id);
  await unlockDeadlineLetters(ctx, leagueId, gameweek);
  await dropUnwrittenRecap(ctx, leagueId, gameweek);
}

/** The latest waiver run, skipped since `movedInAt`, when a moved match came into the gameweek, so
 *  maybe only because it was there, wrongly passing a deadline (#4643) or holding a gameweek already
 *  over under way again (#4804), is unmade again, as test mode's ../waivers/bringRunForward.ts winds
 *  one back: the next look makes it, judged by its own time against the lock as it is now
 *  (waiverLock.ts's `runInWaiverLock`, S08.11), so one rightly skipped is skipped again. A run whose
 *  time came up to one cron look before the move may have been skipped after it. Never one made,
 *  which would be made twice, nor one whose time came before the draft was over, as one skipped for
 *  that would be made now. */
async function takeBackSkippedRun(ctx: MutationCtx, leagueId: Id<"leagues">, movedInAt: number): Promise<void> {
  const held = await waiverOrderRow(ctx, leagueId);
  if (held === null || held.ranAt + CHECK_MS < movedInAt || (held.madeAt ?? -Infinity) >= Math.min(held.ranAt, movedInAt)) return;
  const draft = await draftOf(ctx, leagueId);
  if (draft?.started === undefined || !(await isOver(ctx, draft))) return;
  // Over at its last pick, or as it started where it had none to make.
  if (((await lastPickIn(ctx, leagueId))?.at ?? draft.started.at) >= held.ranAt) return;
  await ctx.db.patch("waiverOrders", held._id, { ranAt: held.ranAt - 1 });
}

/** While the deadline wrongly stood, each save, the manager's or one a signing, drop or trade made,
 *  went to `savedTo`, the next open gameweek then; every writer dates its row from the next open
 *  one, so a row from `savedTo` was written since. It becomes the row of `opens`, where saves go
 *  now, replacing the one there, so it is in force in the gameweek reopened and a later save there
 *  carries on into the next (#4582). */
async function takeBackSaves(ctx: MutationCtx, leagueId: Id<"leagues">, savedTo: number, opens: number): Promise<void> {
  if (opens >= savedTo) return;
  const rowFrom = (teamId: Id<"teams">, fromGameweek: number) =>
    ctx.db
      .query("lineups")
      .withIndex("by_leagueId_and_teamId_and_fromGameweek", (q) => q.eq("leagueId", leagueId).eq("teamId", teamId).eq("fromGameweek", fromGameweek))
      .unique();
  for (const { _id: teamId } of await teamsOf(ctx, leagueId)) {
    const saved = await rowFrom(teamId, savedTo);
    if (saved === null) continue;
    // Its marks are kept, so a Tactics tab that loaded it can still save over it, and so is the lineup
    // its manager left (`asLeft`): Away mode starts from it whichever gameweek the row is from (`S09.16`).
    const replaced = await rowFrom(teamId, opens);
    if (replaced !== null) await ctx.db.delete("lineups", replaced._id);
    await ctx.db.patch("lineups", saved._id, { fromGameweek: opens });
  }
}
