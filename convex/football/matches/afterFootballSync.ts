import { v } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc } from "../../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../../_generated/server";
import { leagueOpens } from "../../leagues/leagueOpens";
import { everyLeague, scheduleEveryLeague } from "../../shared/cappedRead";
import { openLeagueOrNull } from "../../shared/leagueAccess";
import { cancelOffersHoldingLeavers } from "../../trades/tradeClose";
import { tellOfDoubts } from "../../availability/doubtLetters";
import { settingOf } from "../../shared/playerAvailability";
import { withdrawClaimsForLeavers } from "../../waivers/waiverClaims";
import { keepDroppedDeadlines, recordPassedDeadlines, releaseKeptDeadlines } from "../../gameweeks/deadlineRecorder";
import { keepGameweekKickoffs } from "../../gameweeks/gameweekKickoffs";
import { heldFixturesSeason } from "./fixtures";
import { askToStoreFinalGameweeks } from "../../stats/gameweekFinals";
import { repriceMatches } from "../../stats/seasonPointsMoves";
import { rebuildIfNoneKept, seasonsKeptBefore } from "../../stats/seasonRebuilds";
import { putNewPlayersOnWaivers } from "../../waivers/waiverPlayers";
import { keepScoutingPlayers } from "../../scouting/scoutingPlayers";
import { followKickoffs } from "../../scoring/patchKickoffs";
import { checkEveryLeagueSoon } from "../../leagues/leagueChecks";

// What runs after a football sync writes the site's players, matches and gameweeks: the deadlines,
// stats, scoring, waivers and Scouting that follow them (ARCHITECTURE.md "Where code lives", the
// server's layers). One home, so a feed adapter writing the site's tables calls these and never
// those features by name (footballRows.ts, #1424).
// Each runs in the transaction that writes its rows.

type Fixture = Pick<Doc<"fixtures">, "code" | "kickoff">;

/** Before a sync writes or drops a match: a deadline that has passed is recorded, in the same
 *  transaction as the kickoffs that may move it (#150, deadlineRecorder.ts). */
export function beforeMatchesWritten(ctx: MutationCtx): Promise<number> {
  return recordPassedDeadlines(ctx);
}

/** Players sent, `newcomers` new or sent again after a gap (#1489), `written` those whose row the
 *  sync inserted or patched: a newcomer goes on waivers in his row's transaction, so no league sees
 *  a free agent first (#1197), and each one written keeps his Scouting row (#1559). One sent
 *  unchanged is skipped, his Scouting row already in step, so a sync that changes no player reads
 *  and writes no Scouting row (#2010). `sidelined` are those the feed now has a doubt or
 *  ruled out: their managers are told (S16.5, S16.19), but for one the admin has set, as nothing that
 *  counts has changed. */
export async function afterPlayersSent(ctx: MutationCtx, newcomers: readonly number[], written: readonly number[], sidelined: readonly number[]): Promise<void> {
  await putNewPlayersOnWaivers(ctx, newcomers, Date.now());
  await keepScoutingPlayers(ctx, written);
  const settings = await Promise.all(sidelined.map((code) => settingOf(ctx, code)));
  await tellOfDoubts(ctx, sidelined.filter((_code, index) => settings[index] === null));
}

/** Players the feed stopped sending, marked dropped: each leaves Scouting's list with his row
 *  (#1559), and every league has its claims and trades for them ended, each league in its own
 *  transaction once the sync's has saved (`playersLeftIn`, #1558). */
export async function afterPlayersDropped(ctx: MutationCtx, dropped: readonly number[]): Promise<void> {
  await keepScoutingPlayers(ctx, dropped);
  if (dropped.length === 0) return;
  for (const league of await everyLeague(ctx, "so some would keep claims and trades for players who have left")) {
    await ctx.scheduler.runAfter(0, internal.football.matches.afterFootballSync.playersLeftIn, { leagueId: league._id, playerCodes: [...dropped] });
  }
}

/** One league's share of players leaving the Premier League, sold abroad say (#2200): a pending
 *  claim for one is withdrawn, its manager told (S08.24), and a pending trade holding one, open or
 *  in review, is cancelled, both managers told (S08.25). A queue keeps him, greyed out, and
 *  auto-pick skips him (S04.25), so nothing is done to it here. A league deleted or frozen for
 *  deletion since is left alone, as its claims and offers are (#1493). */
export const playersLeftIn = internalMutation({
  args: { leagueId: v.id("leagues"), playerCodes: v.array(v.number()) },
  returns: v.null(),
  handler: async (ctx, { leagueId, playerCodes }) => {
    const league = await openLeagueOrNull(ctx, leagueId);
    if (league === null) return null;
    const left = new Set(playerCodes);
    await withdrawClaimsForLeavers(ctx, league, left);
    await cancelOffersHoldingLeavers(ctx, leagueId, left);
    return null;
  },
});

/** At the end of a Premier League sync: every open league's squads checked for players the football
 *  data no longer holds at all, each league in its own transaction (S15.22, lostPlayers.ts). */
export const afterPlayersSynced = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    await scheduleEveryLeague(ctx, internal.squads.lostPlayers.lineLostPlayersIn, "so some would miss the line for a player lost from the football data", leagueOpens);
    return null;
  },
});

/** Matches moved to another gameweek, sent again or dropped: their season points are repriced,
 *  and a waiting patch follows its gameweek's first kickoff, later or earlier (patchKickoffs.ts,
 *  #901, #1304). */
export async function afterMatchesMoved(ctx: MutationCtx, moved: readonly Fixture[]): Promise<void> {
  await repriceMatches(ctx, moved);
  await followKickoffs(ctx, Date.now());
  if (moved.length > 0) await afterKickoffsChanged(ctx);
}

/** A match new, moved, dropped or with a new kickoff can move any league's deadlines: every
 *  league's waivers and offers are looked at again on the crons' next pass (#1998). */
export function afterKickoffsChanged(ctx: MutationCtx): Promise<void> {
  return checkEveryLeagueSoon(ctx);
}

/** After a batch of matches sent: first, before anything reads a deadline, the gameweeks whose
 *  matches it added, moved or re-timed (`touched`, where each was and is) keep their first and last
 *  kickoffs (gameweekKickoffs.ts, #2009); then as afterMatchesMoved, any of them now final stored
 *  (S05.54), and the season's points rebuilt where none are kept yet. */
export async function afterMatchesSent(ctx: MutationCtx, moved: readonly Fixture[], touched: readonly (number | null)[]): Promise<void> {
  await keepGameweekKickoffs(ctx, touched);
  await afterMatchesMoved(ctx, moved);
  await askToStoreFinalGameweeks(ctx, touched);
  await rebuildIfNoneKept(ctx);
}

/** After a page of matches marked dropped: their gameweeks keep their first and last kickoffs
 *  without them, then as afterMatchesMoved, any now final stored (S05.54). */
export async function afterMatchesDropped(ctx: MutationCtx, dropped: readonly Doc<"fixtures">[]): Promise<void> {
  const left = dropped.map(({ gameweek }) => gameweek);
  await keepGameweekKickoffs(ctx, left);
  await afterMatchesMoved(ctx, dropped);
  await askToStoreFinalGameweeks(ctx, left);
}

/** After matches written or dropped, `was` the season they were held for: where that season is over, a
 *  new one's matches held or none at all, it is last season now, so its points are priced as a past
 *  season's are, whole under the set as it stands (spec/19), as they were kept a gameweek at a time. */
export async function afterSeasonMoved(ctx: MutationCtx, was: number | null): Promise<void> {
  const held = await heldFixturesSeason(ctx);
  const isOver = held !== was && (held === null || was === null || held > was);
  if (!isOver) return;
  const [season] = await seasonsKeptBefore(ctx, held ?? Infinity);
  if (season !== undefined) await ctx.scheduler.runAfter(0, internal.stats.seasonPoints.rebuildPast, { cursor: null, season });
}

/** After a batch of gameweeks sent, or none: the season's points rebuilt where none are kept yet,
 *  as after matches sent, since a deployment can read the one with no feed for the other (#3467). */
export async function afterGameweeksSent(ctx: MutationCtx): Promise<void> {
  await rebuildIfNoneKept(ctx);
}

/** This season's gameweeks the feed stopped sending, before they are marked: each keeps its last
 *  deadline (#202). */
export function beforeGameweeksDropped(ctx: MutationCtx, gameweeks: readonly number[]): Promise<number> {
  return keepDroppedDeadlines(ctx, gameweeks);
}

/** This season's gameweeks the feed sends again after it stopped: each lets go of the deadline it
 *  kept, unless passed, so its first kickoff decides again (#4426). */
export function afterGameweeksSentAgain(ctx: MutationCtx, gameweeks: readonly number[]): Promise<number> {
  return releaseKeptDeadlines(ctx, gameweeks);
}
