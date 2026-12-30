import { internal } from "../_generated/api";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { gameweeksWithNoFinal, recordFinal } from "../scoring/gameweekFinals";
import { datedCodes, fixtureByCode, gameweekFixtures } from "../football/matches/fixtures";
import { rescoreEveryLive } from "../shared/liveRescore";
import { isLocked, statusOf } from "./matchRecordReads";

// Whether a gameweek is final, and what is asked once it is. scoring/gameweekFinals.ts holds the
// moment each one first was.

/** A locked match's records now count, at its lock or when a gap in them fills after it. At its
 *  lock the leagues are asked to store only when it was its gameweek's last match to lock, since
 *  nothing is stored before every match in it is (#1547): a Saturday's other locks would only have
 *  every league walk its season for nothing, colliding with one another. A gap filling asks always. */
export async function askToStoreFinal(ctx: MutationCtx, fixtureCode: number, { onlyIfGameweekFinal }: { onlyIfGameweekFinal: boolean }) {
  const gameweek = (await fixtureByCode(ctx, fixtureCode))?.gameweek ?? null;
  // A match held with no gameweek reads as final.
  const asked = await askToStoreFinalGameweeks(ctx, [gameweek]);
  if (!asked && (gameweek === null || !onlyIfGameweekFinal)) await askEveryLeagueToStore(ctx);
  // Its players' stars, now it counts (stars/starsRefresh.ts, #11).
  await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshMatch, { fixtureCode });
  // A lock or a filled gap between live ticks moves the live scores (table/liveScores.ts).
  await rescoreEveryLive(ctx);
}

/** Records each of the gameweeks that is final, the first time it is (S14.41), and asks every league
 *  once to store them; returns whether any was. Asked at a lock, and as a match leaves a gameweek,
 *  postponed, dropped or moved: the last one left unlocked makes it final with no lock (S05.54). */
export async function askToStoreFinalGameweeks(ctx: MutationCtx, gameweeks: Iterable<number | null>): Promise<boolean> {
  let anyFinal = false;
  for (const gameweek of new Set(gameweeks)) {
    if (gameweek === null || !(await isGameweekFinal(ctx, gameweek, "the leagues might never be asked to store it"))) continue;
    const first = await recordFinal(ctx, gameweek, Date.now());
    // Away mode set to end after it goes off now (`S09.17`), asked once: no switch can be set to end
    // after a gameweek begun.
    if (first) await ctx.scheduler.runAfter(0, internal.lineup.autoTeam.endEveryLeague, { gameweek });
    anyFinal = true;
  }
  if (anyFinal) await askEveryLeagueToStore(ctx);
  return anyFinal;
}

/** Each league stores its final gameweeks apart, so one that can't be scored never undoes the lock
 *  (finalScores.ts, #418), and each team's season stats for the stat race (teamSeasonStats.ts, #800). */
async function askEveryLeagueToStore(ctx: MutationCtx): Promise<void> {
  await ctx.scheduler.runAfter(0, internal.table.finalScores.storeEveryLeague, {});
  await ctx.scheduler.runAfter(0, internal.stats.teamSeasonStats.storeEveryLeague, {});
}

/** Whether every dated match held in the gameweek is locked, so its points are final (#2040);
 *  `why` says what goes wrong if its fixtures can't all be read (gameweekFixtures). */
export async function isGameweekFinal(ctx: QueryCtx, gameweek: number, why: string): Promise<boolean> {
  return allLocked(ctx, datedCodes(await gameweekFixtures(ctx, gameweek, why)));
}

/** Whether the matches hold one and every one is locked: a gameweek with none dated (each postponed,
 *  say) is never final, as the table has it (gameweekScores.ts). */
export async function allLocked(ctx: QueryCtx, fixtureCodes: readonly number[]): Promise<boolean> {
  if (fixtureCodes.length === 0) return false;
  for (const code of fixtureCodes) if (!(await isLocked(ctx, code))) return false;
  return true;
}

/** Records, for each gameweek of the season held that is final but holds no moment it went final
 *  (one final before askToStoreFinalGameweeks recorded it, #3362), its last match's lock, or its first kickoff
 *  where no lock moment is held, so no scoring fix after it reaches it (spec/14 S14.39, S14.41).
 *  Returns how many it recorded; run again, it records none. */
export async function recordHeldFinals(ctx: MutationCtx): Promise<number> {
  let recorded = 0;
  for (const { gameweek, firstKickoff } of await gameweeksWithNoFinal(ctx)) {
    const codes = datedCodes(await gameweekFixtures(ctx, gameweek, "its final moment can't be told"));
    if (!(await allLocked(ctx, codes))) continue;
    const locks = await Promise.all(codes.map(async (code) => (await statusOf(ctx, code))?.lockedAt ?? firstKickoff));
    await recordFinal(ctx, gameweek, Math.max(firstKickoff, ...locks));
    recorded += 1;
  }
  return recorded;
}
