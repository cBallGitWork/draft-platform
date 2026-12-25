import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, mutation, type MutationCtx } from "../_generated/server";
import { longOverBy, resetScore } from "../football/matches/matchScores";
import { overrideRowsIn } from "../gameweekScorer/heldMatches";
import { recordEvent } from "../mail/letters";
import { feedCalled, type FeedCalled } from "../schema";
import { everyLeague } from "../shared/cappedRead";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { fixtureByCode, matchName } from "../football/matches/fixtures";
import { adminOf, refuse } from "../shared/leagueAccess";
import { clubsByCode, playerNameOf } from "../football/clubs/players";
import { inTestGameweek, refuseTestGameweeks } from "../shared/testGameweeks";
import { placeOf } from "../squads/squadPlace";
import { adminEmail } from "../signIn/allowedEmails";
import { dropDubiousGoals, dropWaiting } from "../stats/dubiousGoalRows";
import { askToStoreFinal } from "../stats/gameweekFinals";
import { livePrintsOf } from "../stats/livePrints";
import { abandonedOf, matchRecordsOf, statusOf } from "../stats/matchRecordReads";
import { reopenForRead } from "../stats/matchStatsDue";
import { queueRefresh } from "../stats/seasonPointsQueue";
import { countedStats, moveSeasonTotals } from "../stats/seasonStats";
import { recountGameweek } from "../stats/teamSeasonStats";
import { rescoreGameweek } from "../table/finalScores";

// The admin marks a match abandoned, or takes the mark back (#904; spec/05 S05.6, S05.7, S05.46,
// S05.47), and the feed marks one it calls abandoned or awarded the same way (#2164, S05.70). An
// abandoned match counts as never played: its records are deleted, and their stats taken off each
// man's season, and it is held locked with none, so every man in it reads as not having played and
// is auto-subbed, and its gameweek can still end; the feeds' reads of it write nothing while the mark stands (matchStats.ts, matchStatsDue.ts). Each league's overrides of men's
// points in it are deleted too, and every league whose squads hold a man on its team sheets (one
// with a record in it), or whose override went, gets a Mail letter (Craig, 15 Nov 2026, #2166).
//
// Taking the mark back opens the match again, provisional and never read, so the next read of the
// feeds writes its records afresh; the overrides deleted with it stay deleted. The feed never marks
// it again: the admin's say stands until the match has a new date (`abandonedMarksTakenBack`).

/** Why a mark was refused, as the admin is told it. */
export const abandonRefusals = {
  noMatch: "There's no such match this season.",
  notKickedOff: "That match hasn't kicked off, so it can't be abandoned.",
  alreadyMarked: "That match is already marked abandoned.",
  notMarked: "That match isn't marked abandoned.",
} as const;

/** The admin marks the match abandoned. */
export const mark = mutation({
  args: { fixtureCode: v.number() },
  returns: v.null(),
  handler: async (ctx, { fixtureCode }) => {
    const by = await adminOf(ctx);
    const fixture = await markable(ctx, fixtureCode);
    if ((await abandonedOf(ctx, fixtureCode)) !== null) refuse(abandonRefusals.alreadyMarked);
    await markUnplayed(ctx, fixture, { by }, Date.now());
    return null;
  },
});

/** What came of the feed calling a match abandoned or awarded: `marked`, now or already; `kept`, the
 *  admin having taken the mark back, so it counts as played; or `left`, a match no mark can go on yet. */
const feedCallResult = v.union(v.literal("marked"), v.literal("kept"), v.literal("left"));

/** The feed calls the match abandoned (S05.6) or awarded (S05.70): marked as the admin marks one,
 *  once, however often a read says so. The admin's own say stands over it (S05.46): a mark he took
 *  back stays off, unless the match has kicked off again since. One not yet kicked off, or in no
 *  gameweek, is left for a later read, and one in a gameweek test mode has finished is left for good
 *  (spec/20 S20.47). */
export const calledByFeed = internalMutation({
  args: { fixtureCode: v.number(), called: feedCalled },
  returns: feedCallResult,
  handler: async (ctx, { fixtureCode, called }): Promise<Infer<typeof feedCallResult>> => {
    if ((await abandonedOf(ctx, fixtureCode)) !== null) return "marked";
    if (await inTestGameweek(ctx, fixtureCode)) return "left";
    const now = Date.now();
    const fixture = await fixtureByCode(ctx, fixtureCode);
    if (fixture === null || !isCurrent(fixture) || !hasKickedOff(fixture, now)) return "left";
    const takenBack = await takenBackOf(ctx, fixtureCode);
    if (takenBack !== null && fixture.kickoff <= takenBack.at) return "kept";
    // One first read long after it was played was over then, not at this read, as its gameweek was.
    await markUnplayed(ctx, fixture, { called }, (await longOverBy(ctx, fixtureCode, now)) ?? now);
    return "marked";
  },
});

/** Each match with a new date since the feed marked it, or since the admin took a mark off it, is one
 *  to come: only its replay counts (S05.7), so the mark, or his undo, goes with all its first game
 *  left, and its stats are written as any other's. No letter goes: the mark's said the replay
 *  counts, and whether one is due where his undo had brought the points back is Craig's to say. The
 *  admin's own mark stays until he takes it back. */
export const takeBackForReplays = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    // Uncapped, both: a few marks a season.
    for await (const held of ctx.db.query("abandonedMatches")) {
      const replay = held.by === undefined ? await replayOf(ctx, held) : null;
      if (replay !== null) await clearMark(ctx, held, replay);
    }
    for await (const takenBack of ctx.db.query("abandonedMarksTakenBack")) {
      const replay = await replayOf(ctx, takenBack);
      if (replay === null) continue;
      await ctx.db.delete("abandonedMarksTakenBack", takenBack._id);
      // Unmarked, its first game counted as played, so it has records to take back out.
      await dropRecords(ctx, replay.code);
      await startAfresh(ctx, replay);
    }
    return null;
  },
});

/** The match, where it has been given a kickoff after `at`: that is its replay's. Null otherwise, and
 *  in a gameweek test mode has finished, whose kickoffs it moved (spec/20 S20.47). */
async function replayOf(ctx: MutationCtx, { fixtureCode, at }: { fixtureCode: number; at: number }): Promise<MarkedMatch | null> {
  const fixture = await fixtureByCode(ctx, fixtureCode);
  const replayed = fixture !== null && isCurrent(fixture) && fixture.kickoff !== null && fixture.kickoff > at;
  return replayed && !(await inTestGameweek(ctx, fixtureCode)) ? fixture : null;
}

/** The mark goes, and the match is one never read. Test mode ends a match marked but still to be
 *  replayed through it (e2e/matchSteps.ts). */
export async function clearMark(ctx: MutationCtx, mark: Doc<"abandonedMatches">, match: MarkedMatch): Promise<void> {
  await ctx.db.delete("abandonedMatches", mark._id);
  await startAfresh(ctx, match);
}

/** The match one never read, its records already gone: no status, no score, and each league's
 *  gameweek holding it scored without its first game. */
async function startAfresh(ctx: MutationCtx, { code: fixtureCode, gameweek }: MarkedMatch): Promise<void> {
  const status = await statusOf(ctx, fixtureCode);
  if (status !== null) await ctx.db.delete("matchStatsStatus", status._id);
  await dropDubiousGoals(ctx, fixtureCode);
  await resetScore(ctx, fixtureCode);
  for (const league of await everyLeague(ctx, "so some would keep points from a match to be replayed")) {
    await ctx.scheduler.runAfter(0, internal.match.abandonedMatches.replayInLeague, { leagueId: league._id, fixtureCode, gameweek });
  }
}

/** One league's share of a match to be replayed: its overrides from the first game deleted (S05.7),
 *  and its gameweek's stored points, final without the match or with its first game, dropped, so
 *  the gameweek is stored again once the replay locks (S05.54). */
export const replayInLeague = internalMutation({
  args: { leagueId: v.id("leagues"), fixtureCode: v.number(), gameweek: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, fixtureCode, gameweek }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null) return null;
    await dropOverrides(ctx, league, fixtureCode);
    await rescoreGameweek(ctx, league, gameweek);
    await recountGameweek(ctx, leagueId, gameweek);
    return null;
  },
});

/** When the admin took the mark off the match, or null while he hasn't. */
function takenBackOf(ctx: MutationCtx, fixtureCode: number): Promise<Doc<"abandonedMarksTakenBack"> | null> {
  return ctx.db
    .query("abandonedMarksTakenBack")
    .withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode))
    .unique();
}

/** Who marked the match: the admin, by email, or the feed, by what it called it. */
type MarkedBy = { by: string; called?: undefined } | { by?: undefined; called: FeedCalled };

/** Marks the match never played from `at`: its records deleted, it held locked with none, each
 *  league's share asked for, and any earlier undo of the admin's gone, as this mark is newer. */
async function markUnplayed(ctx: MutationCtx, fixture: MarkedMatch, who: MarkedBy, at: number): Promise<void> {
  const takenBack = await takenBackOf(ctx, fixture.code);
  if (takenBack !== null) await ctx.db.delete("abandonedMarksTakenBack", takenBack._id);
  const teamSheet = await dropRecords(ctx, fixture.code);
  await ctx.db.insert("abandonedMatches", { fixtureCode: fixture.code, by: who.by, at, teamSheet });
  await lockUnplayed(ctx, fixture.code, at);
  await tellLeagues(ctx, fixture, who, true, teamSheet);
  // Its gameweek may now be final, every other match in it locked (matchStats.ts).
  await askToStoreFinal(ctx, fixture.code, { onlyIfGameweekFinal: true });
}

/** The admin takes the mark back: the match is read again from the feeds. */
export const unmark = mutation({
  args: { fixtureCode: v.number() },
  returns: v.null(),
  handler: async (ctx, { fixtureCode }) => {
    const by = await adminOf(ctx);
    const fixture = await markable(ctx, fixtureCode);
    const held = (await abandonedOf(ctx, fixtureCode)) ?? refuse(abandonRefusals.notMarked);
    await ctx.db.delete("abandonedMatches", held._id);
    await ctx.db.insert("abandonedMarksTakenBack", { fixtureCode, at: Date.now() });
    await reopenForRead(ctx, fixtureCode);
    await tellLeagues(ctx, fixture, { by }, false, held.teamSheet ?? []);
    return null;
  },
});

type MarkedMatch = Doc<"fixtures"> & { gameweek: number };
/** Whether the match is this season's, in a gameweek. */
export const isCurrent = (fixture: Doc<"fixtures">): fixture is MarkedMatch => fixture.droppedAt === undefined && fixture.gameweek !== null;
const hasKickedOff = <Match extends Doc<"fixtures">>(fixture: Match, now: number): fixture is Match & { kickoff: number } => fixture.kickoff !== null && fixture.kickoff <= now;

/** The match, if it is this season's, has kicked off and isn't in a gameweek test mode has finished;
 *  refused otherwise. */
async function markable(ctx: MutationCtx, fixtureCode: number): Promise<MarkedMatch> {
  const fixture = await fixtureByCode(ctx, fixtureCode);
  if (fixture === null || !isCurrent(fixture)) return refuse(abandonRefusals.noMatch);
  if (!hasKickedOff(fixture, Date.now())) refuse(abandonRefusals.notKickedOff);
  await refuseTestGameweeks(ctx, [fixture.gameweek]);
  return fixture;
}

/** Deletes the match's records, taking what they added off each man's season totals, season
 *  points and stars; returns its team sheets, whose they were and any live print's. Records written
 *  live and counted nowhere yet (livePrints.ts) have nothing to take off. */
async function dropRecords(ctx: MutationCtx, fixtureCode: number): Promise<number[]> {
  const rows = await matchRecordsOf(ctx, fixtureCode, "its abandonment");
  for (const row of rows) await ctx.db.delete("playerMatchStats", row._id);
  const playerCodes = rows.map((row) => row.playerCode);
  const prints = await livePrintsOf(ctx, fixtureCode);
  if (prints !== null) {
    await ctx.db.delete("liveMatchPrints", prints._id);
    return [...new Set([...playerCodes, ...prints.prints.map((print) => print.playerCode)])];
  }
  await moveSeasonTotals(
    ctx,
    rows.map((row) => ({ playerCode: row.playerCode, fixtureCode, before: countedStats(row), after: {} })),
  );
  await queueRefresh(ctx, playerCodes);
  // Named here: with the records gone, a lock's refresh of the match finds no one.
  await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshThese, { playerCodes });
  return playerCodes;
}

/** Holds the match locked with no records from `at`, when it was over: final, with no one having
 *  played in it. One first read long after isn't locked at the read, or its gameweek would seem to
 *  have gone final then (stats/gameweekFinals.ts). */
export async function lockUnplayed(ctx: MutationCtx, fixtureCode: number, at: number): Promise<void> {
  await dropWaiting(ctx, fixtureCode);
  const status = await statusOf(ctx, fixtureCode);
  if (status === null) {
    await ctx.db.insert("matchStatsStatus", { fixtureCode, competition: PREMIER_LEAGUE, state: "locked", fullTimeAt: at, completeAt: at, lockedAt: at, lastReadAt: at });
    return;
  }
  await ctx.db.patch("matchStatsStatus", status._id, { state: "locked", completeAt: status.completeAt ?? at, lockedAt: status.lockedAt ?? at });
}

/** Schedules each league's share of the mark, or of taking it back, in its own transaction, so one
 *  league's fault leaves the rest (cappedRead.ts's scheduleEveryLeague, #1558). `teamSheet` names
 *  the men whose records the mark deleted: the match's players, and only theirs (S05.56). */
async function tellLeagues(ctx: MutationCtx, fixture: MarkedMatch, { by, called }: MarkedBy, abandoned: boolean, teamSheet: readonly number[]) {
  const playerCodes = [...new Set(teamSheet)];
  const args = { fixtureCode: fixture.code, matchName: await matchName(clubsByCode(ctx), fixture), gameweek: fixture.gameweek, by, called, abandoned, playerCodes };
  for (const league of await everyLeague(ctx, "so some would keep points from an abandoned match")) {
    await ctx.scheduler.runAfter(0, internal.match.abandonedMatches.inLeague, { leagueId: league._id, ...args });
  }
}

/** One league's share: on the mark, its overrides in the match deleted; its gameweek scored again,
 *  and counted again in the stat race; and, where a squad holds a man on the match's team sheets or
 *  an override went, a letter to the league. */
export const inLeague = internalMutation({
  args: {
    leagueId: v.id("leagues"),
    fixtureCode: v.number(),
    matchName: v.string(),
    gameweek: v.number(),
    /** The admin, by email; absent where the feed marked it. */
    by: v.optional(v.string()),
    /** What the feed called it, where the feed marked it. */
    called: v.optional(feedCalled),
    abandoned: v.boolean(),
    playerCodes: v.array(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, { leagueId, fixtureCode, matchName, gameweek, by, called, abandoned, playerCodes }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null) return null;
    const overridesRemoved = abandoned ? await dropOverrides(ctx, league, fixtureCode) : [];
    await rescoreGameweek(ctx, league, gameweek);
    await recountGameweek(ctx, leagueId, gameweek);
    if (overridesRemoved.length === 0 && !(await holdsAny(ctx, league, playerCodes))) return null;
    // The feed's own is on no one's name, so the admin hasn't seen it either.
    const event = { kind: "matchAbandoned" as const, fixtureCode, matchName, gameweek, abandoned, overridesRemoved, ...(called && { called }) };
    await recordEvent(ctx, leagueId, by ?? adminEmail(), event, { unread: called !== undefined });
    return null;
  },
});

/** Deletes the league's overrides of men's points in the match; returns each man's name. */
async function dropOverrides(ctx: MutationCtx, league: Doc<"leagues">, fixtureCode: number): Promise<string[]> {
  const rows = await overrideRowsIn(ctx, league._id, fixtureCode, "some would outlive its abandonment");
  const names: string[] = [];
  for (const row of rows) {
    await ctx.db.delete("pointsOverrides", row._id);
    names.push(await playerNameOf(ctx, row.playerCode));
  }
  return names;
}

/** Whether a squad in the league holds any of the men. */
async function holdsAny(ctx: MutationCtx, league: Doc<"leagues">, playerCodes: readonly number[]): Promise<boolean> {
  for (const playerCode of playerCodes) {
    if ((await placeOf(ctx, league._id, playerCode)) !== null) return true;
  }
  return false;
}
