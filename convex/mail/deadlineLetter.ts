import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type QueryCtx } from "../_generated/server";
import { availabilityOf } from "../availability/availability";
import { nextDeadline } from "../gameweeks/deadline";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { passedDeadlineOf } from "../gameweeks/passedDeadlines";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { isGameweekUsed } from "../gameweeks/usedGameweeks";
import { timedJobsOn } from "../heartbeats/heartbeat";
import { markDeadlineLetterFiled } from "../leagues/leagueChecks";
import { leagueOpens } from "../leagues/leagueOpens";
import { STARTER_COUNT } from "../lineup/lineup";
import { LINEUP_DUE_BEFORE_DEADLINE_MS } from "../lineup/lineupLimits";
import { lineupInGameweek } from "../lineup/lineups";
import { scheduleEveryLeague, takeAllOrThrow } from "../shared/cappedRead";
import { teamsOf } from "../shared/leagueAccess";
import { playerByCode } from "../shared/players";
import { deadlineLetter } from "./deadlineLetterWords";
import type { LineupStanding } from "./letterShape";
import { fileLetter } from "./letters";
import { LETTERS_SHOWN } from "./mailLimits";

// The deadline letter (spec/16 S16.4, S16.5, S16.14, S16.15; Craig, 10 Dec 2026, on #2971): each manager with a
// team gets one every gameweek the league plays, filed 24 hours before its deadline, as Continue
// starts leading him to Tactics (spec/12). Its words are read as it is shown: the deadline, "locks"
// until it passes and "locked" after, and how his lineup stands, now until it locks, then as it
// stood (`stood`, kept as the deadline is recorded). It waits on him only while the deadline is to
// come and the lineup needs something (S16.8, S16.9).

/** How often the cron looks for a deadline due its letter: Claude's choice, so a letter lands at
 *  most this late. */
export const DEADLINE_LETTER_CHECK_EVERY = { minutes: 15 } as const;

/** How the team's lineup in `gameweek` stands (S16.4): its eleven's empty slots, and its starters
 *  doubtful and out (S12.9), a man the football sync no longer holds unflagged. Null for a team with
 *  no squad, before its draft, which has no lineup to set. */
async function lineupStandingOf(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, gameweek: number): Promise<LineupStanding | null> {
  const { starters, bench } = await lineupInGameweek(ctx, leagueId, teamId, gameweek);
  if (starters.length === 0 && bench.length === 0) return null;
  const flags = await Promise.all(
    starters.map(async ({ playerCode }) => ((await playerByCode(ctx, playerCode)) === null ? null : (await availabilityOf(ctx, playerCode)).availability)),
  );
  return { empty: Math.max(0, STARTER_COUNT - starters.length), doubts: flags.filter((flag) => flag === "doubtful").length, out: flags.filter((flag) => flag === "out").length };
}

/** Whether the lineup needs something: an empty slot, or a doubt or a man out in the eleven
 *  (Craig, 14 Nov 2026, on #1030; S16.9). */
export const lineupNeedsYou = ({ empty, doubts, out }: LineupStanding): boolean => empty + doubts + out > 0;

/** The cron's: asks each league that opens to file its deadline letters if they are due, each in
 *  its own transaction (#1558). Nothing where timed jobs are off. */
export const fileDue = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (!timedJobsOn()) return null;
    await scheduleEveryLeague(ctx, internal.mail.deadlineLetter.fileLeague, "so some managers would get no deadline letter", leagueOpens);
    return null;
  },
});

/** Files the league's deadline letter to each manager with a squad, once, from 24 hours before its
 *  next deadline, in a gameweek it plays. */
export const fileLeague = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null || !leagueOpens(league)) return null;
    const now = Date.now();
    const next = nextDeadline(await leagueDeadlines(ctx, leagueId), now);
    if (next === null || now < next.at - LINEUP_DUE_BEFORE_DEADLINE_MS) return null;
    if (!isGameweekUsed(league, next.gameweek, await seasonGameweekCount(ctx))) return null;
    if (!(await markDeadlineLetterFiled(ctx, leagueId, next.gameweek))) return null;
    const { gameweek, at } = next;
    for (const team of await teamsOf(ctx, leagueId)) {
      const to = team.managerEmail;
      const standing = to === undefined ? null : await lineupStandingOf(ctx, leagueId, team._id, gameweek);
      if (to === undefined || standing === null) continue;
      const deadline = { gameweek, at, teamId: team._id };
      await fileLetter(ctx, league, "deadline", [to], (tell) => deadlineLetter(gameweek, at, false, standing, tell), undefined, undefined, { deadline });
    }
    return null;
  },
});

/** Keeps on each of the league's `gameweek` deadline letters its deadline as it passed and how the
 *  lineup stood then (Craig, 10 Dec 2026, on #2971: "the lineup line as it locked"). The deadline
 *  recorder asks for it as it records the deadline. */
export const keepStood = internalMutation({
  args: { leagueId: v.id("leagues"), gameweek: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, gameweek }) => {
    const passed = await passedDeadlineOf(ctx, leagueId, gameweek);
    if (passed === null) return null;
    for (const team of await teamsOf(ctx, leagueId)) {
      const to = team.managerEmail;
      if (to === undefined) continue;
      // Filed from a day before the deadline as it stood then, which a kickoff moved since may
      // have moved by up to as long again.
      const near = await takeAllOrThrow(
        ctx.db.query("letters").withIndex("by_to_and_leagueId_and_at", (q) => q.eq("to", to).eq("leagueId", leagueId).gte("at", passed - 2 * LINEUP_DUE_BEFORE_DEADLINE_MS)),
        LETTERS_SHOWN,
        `More than ${LETTERS_SHOWN} letters reached ${to} around gameweek ${gameweek}'s deadline, so its deadline letter can't be found`,
      );
      const letter = near.find((row) => row.deadline?.gameweek === gameweek && row.deadline.teamId === team._id && row.deadline.stood === undefined);
      if (letter?.deadline === undefined) continue;
      const stood = await lineupStandingOf(ctx, leagueId, team._id, gameweek);
      if (stood !== null) await ctx.db.patch("letters", letter._id, { deadline: { ...letter.deadline, at: passed, stood } });
    }
    return null;
  },
});

/** A deadline letter as it reads now: its deadline, whether that has passed, and how the lineup
 *  stands, or stood as it locked. */
export type DeadlineNow = { gameweek: number; at: number; locked: boolean; standing: LineupStanding };

/** Each of `rows` that is a deadline letter, as it reads now (`DeadlineNow`): its gameweek's
 *  deadline as the league has it now, a kickoff moved since it was filed moving it too. */
export async function deadlinesNow(ctx: QueryCtx, rows: readonly Doc<"letters">[]): Promise<Map<Id<"letters">, DeadlineNow>> {
  const read = new Map<Id<"letters">, DeadlineNow>();
  const leagues = new Map<Id<"leagues">, ReadonlyMap<number, number | null>>();
  for (const row of rows) {
    const { deadline, leagueId } = row;
    if (deadline === undefined || leagueId === undefined) continue;
    const { gameweek, teamId, stood } = deadline;
    if (stood !== undefined) {
      read.set(row._id, { gameweek, at: deadline.at, locked: true, standing: stood });
      continue;
    }
    const passed = await passedDeadlineOf(ctx, leagueId, gameweek);
    if (passed === null && !leagues.has(leagueId)) leagues.set(leagueId, await leagueDeadlines(ctx, leagueId));
    const standing = await lineupStandingOf(ctx, leagueId, teamId, gameweek);
    const at = passed ?? leagues.get(leagueId)?.get(gameweek) ?? deadline.at;
    if (standing !== null) read.set(row._id, { gameweek, at, locked: passed !== null, standing });
  }
  return read;
}
