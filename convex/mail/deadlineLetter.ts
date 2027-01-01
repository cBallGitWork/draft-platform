import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { availabilityOf } from "../shared/playerAvailability";
import { draftIsLive, stillToDraft } from "../draft/draftRow";
import { nextDeadline } from "../gameweeks/deadline";
import { leagueDeadlines } from "../gameweeks/leagueDeadlines";
import { passedDeadlineOf } from "../gameweeks/passedDeadlines";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { isUnticked, lastPlayedGameweek } from "../gameweeks/usedGameweeks";
import { timedJobsOn } from "../heartbeats/heartbeat";
import { deadlineLetterIsFiled, markDeadlineLetterFiled } from "../leagues/leagueChecks";
import { leagueOpens } from "../leagues/leagueOpens";
import { STARTER_COUNT } from "../lineup/lineup";
import { LINEUP_DUE_BEFORE_DEADLINE_MS } from "../lineup/lineupLimits";
import { lineupInGameweek } from "../lineup/lineups";
import { scheduleEveryLeague, takeAllOrThrow } from "../shared/cappedRead";
import { logFailure } from "../shared/errors";
import { readOnce } from "../shared/readOnce";
import { openLeagueOrNull, teamsOf } from "../shared/leagueAccess";
import { eachTeam, emailFailures } from "../shared/leagueJobFailures";
import { BrokenSquadHistory } from "../squads/squadPlace";
import { deadlineLetter } from "./deadlineLetterWords";
import type { LineupStanding } from "./letterShape";
import { fileLetter } from "./letters";

// The deadline letter (spec/16 S16.4, S16.5, S16.14, S16.15; Craig, 10 Dec 2026, on #2971): each manager with a
// team gets one every gameweek up to the league's last, filed 24 hours before its deadline, as Continue
// starts leading him to Tactics (spec/12). Its words are read as it is shown: the deadline, "locks"
// until it passes and "locked" after, and how his lineup stands, now until it locks, then as it
// stood (`stood`, kept once Away mode has set the lineups it locks). It waits on him only while the
// deadline is to come and the lineup needs something (S16.8, S16.9). In a gameweek the league has
// unticked it says so in place of the lineup, and never waits on him (S16.26).

/** How often the cron looks for a deadline due its letter: Claude's choice, so a letter lands at
 *  most this late. */
export const DEADLINE_LETTER_CHECK_EVERY = { minutes: 15 } as const;

/** How the team's lineup in `gameweek` stands (S16.4): its eleven's empty slots, a man the football
 *  sync no longer holds counted as one (S16.9, #3380), and its starters doubtful and out (S12.9).
 *  Null for a team with no squad, and while its league is still to draft, as it has no lineup to set
 *  (`S05.106`). */
async function lineupStandingOf(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, gameweek: number): Promise<LineupStanding | null> {
  if (await stillToDraft(ctx, leagueId)) return null;
  const { starters, bench } = await lineupInGameweek(ctx, leagueId, teamId, gameweek);
  if (starters.length === 0 && bench.length === 0) return null;
  const flags = await Promise.all(starters.map(async ({ playerCode }) => (await availabilityOf(ctx, playerCode))?.availability));
  const gone = flags.filter((flag) => flag === undefined).length;
  return { empty: Math.max(0, STARTER_COUNT - starters.length) + gone, doubts: flags.filter((flag) => flag === "doubtful").length, out: flags.filter((flag) => flag === "out").length };
}

/** Whether the lineup needs something: an empty slot, or a doubt or a man out in the eleven
 *  (Craig, 14 Nov 2026, on #1030; S16.9). One that can't be read (null) says nothing it needs. */
export const lineupNeedsYou = (standing: LineupStanding | null): boolean => standing !== null && standing.empty + standing.doubts + standing.out > 0;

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
 *  next deadline, ticked or not, up to the last gameweek it plays. While its draft is live they wait for it to end, and
 *  with no squad to tell of they stay due, so a league drafted late still gets them (`S16.14`).
 *  `now` is the clock's, unless an e2e run files them as at a day before (../e2e/runJobNow.ts). */
export const fileLeague = internalMutation({
  args: { leagueId: v.id("leagues"), now: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, now = Date.now() }) => {
    const league = await openLeagueOrNull(ctx, leagueId);
    if (league === null) return null;
    const next = nextDeadline(await leagueDeadlines(ctx, leagueId), now);
    if (next === null || now < next.at - LINEUP_DUE_BEFORE_DEADLINE_MS) return null;
    if (next.gameweek > lastPlayedGameweek(league, await seasonGameweekCount(ctx))) return null;
    const { gameweek, at } = next;
    if ((await deadlineLetterIsFiled(ctx, leagueId, gameweek)) || (await draftIsLive(ctx, leagueId))) return null;
    let filed = false;
    for (const team of await teamsOf(ctx, leagueId)) {
      const to = team.managerEmail;
      const standing = to === undefined ? null : await lineupStandingOf(ctx, leagueId, team._id, gameweek);
      if (to === undefined || standing === null) continue;
      const deadline = { gameweek, at, teamId: team._id };
      await fileLetter(ctx, league, "deadline", [to], (tell) => deadlineLetter(gameweek, at, false, standing, tell, isUnticked(league, gameweek)), { deadline });
      filed = true;
    }
    if (filed) await markDeadlineLetterFiled(ctx, leagueId, gameweek);
    return null;
  },
});

/** The most deadline letters one team has for one gameweek: one to each manager who ran it before
 *  the deadline. Claude's sizing; past it the read throws rather than leave one unkept. */
const DEADLINE_LETTERS_PER_TEAM_MOST = 20;

/** Every deadline letter to the team for `gameweek`, one to each manager it had once they went. */
const deadlineLettersOf = (ctx: QueryCtx, teamId: Id<"teams">, gameweek: number) =>
  takeAllOrThrow(
    ctx.db.query("letters").withIndex("by_teamId_and_gameweek", (q) => q.eq("deadline.teamId", teamId).eq("deadline.gameweek", gameweek)),
    DEADLINE_LETTERS_PER_TEAM_MOST,
    `Team ${teamId} has more than ${DEADLINE_LETTERS_PER_TEAM_MOST} deadline letters for gameweek ${gameweek}`,
  );

/** Files the team's deadline letter to `to`, who has just taken it over, where the league's went
 *  before he had it and its deadline is still to come: every manager with a team gets one (S16.14),
 *  and only it can put an empty slot in Needs you (S16.9; #4355). Before they go, the cron files his
 *  with the rest; one he already has is never filed again. */
export async function fileToNewManager(ctx: MutationCtx, league: Doc<"leagues">, teamId: Id<"teams">, to: string): Promise<void> {
  const next = nextDeadline(await leagueDeadlines(ctx, league._id), Date.now());
  if (next === null || !(await deadlineLetterIsFiled(ctx, league._id, next.gameweek))) return;
  const { gameweek, at } = next;
  const standing = await lineupStandingOf(ctx, league._id, teamId, gameweek);
  if (standing === null || (await deadlineLettersOf(ctx, teamId, gameweek)).some((letter) => letter.to === to)) return;
  await fileLetter(ctx, league, "deadline", [to], (tell) => deadlineLetter(gameweek, at, false, standing, tell, isUnticked(league, gameweek)), { deadline: { gameweek, at, teamId } });
}

/** Keeps on each of the league's `gameweek` deadline letters its deadline as it passed and how the
 *  lineup stood then (Craig, 10 Dec 2026, on #2971: "the lineup line as it locked"). Away mode's
 *  step at the deadline asks for it once done (../lineup/autoTeam.ts `atDeadline`), so it reads
 *  the lineups that step set. A team that can't be read keeps nothing and never stops the others:
 *  it is logged, and the admin emailed (S15.15). */
export const keepStood = internalMutation({
  args: { leagueId: v.id("leagues"), gameweek: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, gameweek }) => {
    const league = await ctx.db.get("leagues", leagueId);
    const passed = await passedDeadlineOf(ctx, leagueId, gameweek);
    if (league === null || passed === null) return null;
    const notKept = (team: Doc<"teams">) => `How ${team.name}'s lineup (team ${team._id}) locked in gameweek ${gameweek} couldn't be kept on its deadline letter`;
    const failures = await eachTeam(gameweek, await teamsOf(ctx, leagueId), notKept, async ({ _id: teamId }) => {
      const unkept = (await deadlineLettersOf(ctx, teamId, gameweek)).flatMap(({ _id, deadline }) => (deadline !== undefined && deadline.stood === undefined ? [{ _id, deadline }] : []));
      if (unkept.length === 0) return;
      const stood = await lineupStandingOf(ctx, leagueId, teamId, gameweek);
      if (stood === null) return;
      for (const { _id, deadline } of unkept) await ctx.db.patch("letters", _id, { deadline: { ...deadline, at: passed, stood } });
    });
    await emailFailures(ctx, "deadlineLetters", league, failures);
    return null;
  },
});

/** Takes "locked" off each of the league's `gameweek` deadline letters, its deadline taken back
 *  (gameweeks/moveTakeBack.ts, #4441): they read as to come again, and are kept again as it passes. */
export async function unlockDeadlineLetters(ctx: MutationCtx, leagueId: Id<"leagues">, gameweek: number): Promise<void> {
  for (const { _id: teamId } of await teamsOf(ctx, leagueId)) {
    for (const { _id, deadline } of await deadlineLettersOf(ctx, teamId, gameweek)) {
      if (deadline?.stood === undefined) continue;
      const { stood: _stood, ...open } = deadline;
      await ctx.db.patch("letters", _id, { deadline: open });
    }
  }
}

/** A deadline letter as it reads now: its deadline, whether that has passed, and how the lineup
 *  stands, or stood as it locked, null where the team's broken squad history hides it, and in a gameweek the
 *  league has `unticked`, whose letter asks for no lineup (S16.26). */
export type DeadlineNow = { gameweek: number; at: number; locked: boolean; standing: LineupStanding | null; unticked: boolean };

/** Each of `rows` that is a deadline letter, as it reads now (`DeadlineNow`): its gameweek's
 *  deadline as the league has it now, a kickoff moved since it was filed moving it too. One to a
 *  manager who has left the team since, with no lineup kept, waits on him no more (S16.8) and reads
 *  as it was filed. A team's broken squad history costs its letter only the lineup's line, never the
 *  manager his Mail: `keepStood` has emailed the admin. Any other fault throws. */
export async function deadlinesNow(ctx: QueryCtx, rows: readonly Doc<"letters">[]): Promise<Map<Id<"letters">, DeadlineNow>> {
  const read = new Map<Id<"letters">, DeadlineNow>();
  const leagues = new Map<Id<"leagues">, ReadonlyMap<number, number | null>>();
  const leagueOf = readOnce((leagueId: Id<"leagues">) => ctx.db.get("leagues", leagueId));
  for (const row of rows) {
    const { deadline, leagueId } = row;
    if (deadline === undefined || leagueId === undefined) continue;
    const { gameweek, teamId, stood } = deadline;
    const league = await leagueOf(leagueId);
    const unticked = league !== null && isUnticked(league, gameweek);
    if (stood !== undefined) {
      read.set(row._id, { gameweek, at: deadline.at, locked: true, standing: unticked ? null : stood, unticked });
      continue;
    }
    if ((await ctx.db.get("teams", teamId))?.managerEmail !== row.to) continue;
    const passed = await passedDeadlineOf(ctx, leagueId, gameweek);
    if (passed === null && !leagues.has(leagueId)) leagues.set(leagueId, await leagueDeadlines(ctx, leagueId));
    const at = passed ?? leagues.get(leagueId)?.get(gameweek) ?? deadline.at;
    let standing: LineupStanding | null = null;
    try {
      standing = await lineupStandingOf(ctx, leagueId, teamId, gameweek);
      if (standing === null) continue;
    } catch (error: unknown) {
      if (!(error instanceof BrokenSquadHistory)) throw error;
      logFailure(`How team ${teamId}'s lineup locked in gameweek ${gameweek} can't be shown on its deadline letter`, error);
    }
    read.set(row._id, { gameweek, at, locked: passed !== null, standing: unticked ? null : standing, unticked });
  }
  return read;
}
