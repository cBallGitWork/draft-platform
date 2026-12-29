import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, mutation, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { hasBegun } from "../gameweekScorer/gameweekScores";
import { checkEveryLeagueSoon } from "../leagues/leagueChecks";
import { lineupsInGameweek } from "../lineup/lineups";
import { recordEvent } from "../mail/letters";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { everyLeague, takeShown } from "../shared/cappedRead";
import { byKickoff, fixtureByCode, gameweekFixtures, matchName } from "../football/matches/fixtures";
import { adminOf, refuse, teamsOf } from "../shared/leagueAccess";
import { clubsByCode, type Clubs } from "../football/clubs/players";
import { scoreOf } from "../football/matches/matchScores";
import { refuseTestGameweeks } from "../shared/testGameweeks";
import { askToStoreFinalGameweeks } from "../stats/gameweekFinals";
import { matchRecordsOf } from "../stats/matchRecordReads";
import { repriceMatches } from "../stats/seasonPointsMoves";
import { followKickoffs } from "../scoring/patchKickoffs";
import { recordPassedDeadlines } from "./deadlineRecorder";
import { takeBackPassed } from "./moveTakeBack";
import type { ScheduledMatch } from "./deadline";
import { keepGameweekKickoffs } from "./gameweekKickoffs";
import { leagueDeadlinesIn, scheduledMatches } from "./leagueDeadlines";
import { moveOf } from "./roundStarts";
import { seasonGameweekCount } from "./seasonGameweeks";
import { isGameweek, noSuchGameweek } from "./usedGameweeks";

// The admin moves a match to another gameweek (#1417; spec/07 S07.9: "The admin can move a
// match"; Craig, #1196 round 4 q1), held as an override the window rule (roundStarts.ts) yields to
// until he clears it. Any match, played or not (Craig, 10 Nov 2026: "Any match"): a played one's
// points move with it, since a gameweek's scores are worked out from the matches in it, and a final
// gameweek whose matches change is worked out and stored again (gameweekScorer/gameweekScores.ts).
// The deadline follows the gameweek's first kickoff as it stands (Craig, 12 Nov 2026, on #1417:
// "Deadline follows the match"), and a passed one stays where it fell (S05.25); the admin is
// warned when the move puts a deadline in the past or before the gameweek before ends. His moves
// are logged where only he sees them, and a league whose points one changes gets a Mail letter
// (spec/15). He does both on his dashboard's Move a match panel
// (src/admin/matchesTab/MatchesTab.tsx), or from the CLI (docs/setup.md).

/** Why a move is refused, as the admin is told it. */
export const matchMoveRefusals = {
  noMatch: "There's no such match held.",
  dropped: "That match is no longer in the feed, so it can't be moved.",
} as const;

/** What the admin is told when a move shifts a deadline badly, naming the leagues it does so in. */
export const matchMoveWarnings = {
  past: (gameweek: number, leagues: readonly string[]) => `Gameweek ${gameweek}'s deadline is now already past in ${leagues.join(", ")}.`,
  beforeLastEnds: (gameweek: number, leagues: readonly string[]) =>
    `Gameweek ${gameweek}'s deadline now falls before gameweek ${gameweek - 1}'s last match kicks off, so before it ends, in ${leagues.join(", ")}.`,
};

/** The most log rows `log` shows, newest first. */
export const MATCH_MOVE_LOG_SHOWN = 100;

/** Moves the match to `gameweek` and keeps it there whatever the feed then says, or, with
 *  `gameweek` null, clears his move, so it goes back to the gameweek the window rule gives it:
 *  none for a postponed match the feed puts in no round.
 *  Refused into or out of a gameweek test mode has finished (spec/20 S20.47).
 *  Returns any warnings about the deadline the match is now the first kickoff of. */
export const move = mutation({
  args: { fixtureCode: v.number(), gameweek: v.union(v.number(), v.null()) },
  returns: v.object({ warnings: v.array(v.string()) }),
  handler: async (ctx, { fixtureCode, gameweek }) => {
    const by = await adminOf(ctx);
    const match = (await fixtureByCode(ctx, fixtureCode)) ?? refuse(matchMoveRefusals.noMatch);
    if (match.droppedAt !== undefined) refuse(matchMoveRefusals.dropped);
    if (gameweek !== null) {
      const count = await seasonGameweekCount(ctx);
      if (!isGameweek(gameweek, count)) refuse(noSuchGameweek(gameweek, count));
    }
    const held = await moveOf(ctx, fixtureCode);
    // Unmoved, the match sits where the last sync's window rule put it; moved, his move keeps that.
    const unmoved = held === null ? match.gameweek : held.unmoved;
    const to = gameweek ?? unmoved;
    await refuseTestGameweeks(ctx, [match.gameweek, to]);
    // Before any deadline moves, as the football sync does (deadlineRecorder.ts, #150).
    await recordPassedDeadlines(ctx);
    const now = Date.now();
    const before = await scheduledMatches(ctx);
    if (held !== null) await ctx.db.delete("matchMoves", held._id);
    if (gameweek !== null) await ctx.db.insert("matchMoves", { competition: PREMIER_LEAGUE, fixtureCode, gameweek, unmoved, movedAt: now });
    await ctx.db.insert("matchMoveLog", { fixtureCode, from: match.gameweek, to: gameweek, at: now });
    if (to === match.gameweek) return { warnings: [] };
    await ctx.db.patch("fixtures", match._id, { gameweek: to });
    await keepGameweekKickoffs(ctx, [match.gameweek, to]);
    await repriceMatches(ctx, [match]);
    // A waiting patch follows its gameweek's first kickoff (patchKickoffs.ts, #901).
    await followKickoffs(ctx, now);
    // His move taken back takes back what only it made pass in the gameweek the match leaves (#4441).
    if (held !== null && match.gameweek !== null) await takeBackPassed(ctx, match.gameweek, held.movedAt, now);
    // Before a deadline the move puts in the past is recorded, when it would no longer read as moved.
    const warnings = to === null ? [] : await deadlineWarnings(ctx, to, before, now);
    // Recorded again, so the deadline alarm is set for the deadline moved, or it is recorded now
    // where it is already past; and every league's waivers and offers are looked at again (#2417).
    await recordPassedDeadlines(ctx);
    await checkEveryLeagueSoon(ctx);
    // The gameweek he takes the last unlocked match from is now final (S05.54).
    await askToStoreFinalGameweeks(ctx, [match.gameweek, to]);
    await tellLeagues(ctx, match, to, by);
    return { warnings };
  },
});

const gameweekOrNone = v.union(v.number(), v.null());

/** Asks each league to file its letter on a played match's move from its gameweek to `to`, each in
 *  its own transaction (#1558). One with no records has no points to move. */
async function tellLeagues(ctx: MutationCtx, match: Doc<"fixtures">, to: number | null, by: string): Promise<void> {
  const playerCodes = (await matchRecordsOf(ctx, match.code, "whose points its move changes")).map(({ playerCode }) => playerCode);
  if (playerCodes.length === 0) return;
  const args = { fixtureCode: match.code, matchName: await matchName(clubsByCode(ctx), match), from: match.gameweek, to, by, playerCodes };
  for (const league of await everyLeague(ctx, "so some wouldn't hear that a match's points moved")) {
    await ctx.scheduler.runAfter(0, internal.gameweeks.matchMoves.tellLeague, { leagueId: league._id, ...args });
  }
}

/** The league's letter on a match moved `from` one gameweek `to` another (spec/15): filed only where
 *  its points change, one of the match's players being in a team's lineup in either, once begun. */
export const tellLeague = internalMutation({
  args: {
    leagueId: v.id("leagues"),
    fixtureCode: v.number(),
    matchName: v.string(),
    from: gameweekOrNone,
    to: gameweekOrNone,
    /** The admin, by email. */
    by: v.string(),
    playerCodes: v.array(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, { leagueId, fixtureCode, matchName, from, to, by, playerCodes }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null) return null;
    const played = new Set(playerCodes);
    const teamIds = (await teamsOf(ctx, leagueId)).map(({ _id }) => _id);
    for (const gameweek of [from, to]) {
      if (gameweek === null || !(await hasBegun(ctx, league, gameweek))) continue;
      const lineups = [...(await lineupsInGameweek(ctx, leagueId, teamIds, gameweek)).values()];
      if (!lineups.some(({ starters, bench }) => bench.some((code) => played.has(code)) || starters.some(({ playerCode }) => played.has(playerCode)))) continue;
      await recordEvent(ctx, leagueId, by, { kind: "matchMoved", fixtureCode, matchName, from, to });
      break;
    }
    return null;
  },
});

const gameweekMatch = v.object({
  fixtureCode: v.number(),
  /** "Home v Away". */
  match: v.string(),
  kickoff: v.union(v.number(), v.null()),
  /** The clubs and their goals once it has kicked off, null before. */
  score: v.union(v.object({ home: v.string(), homeGoals: v.number(), away: v.string(), awayGoals: v.number() }), v.null()),
  /** Null while the admin hasn't moved it; moved, the gameweek the window rule would give it
   *  (null for a match the feed puts in no round). */
  move: v.union(v.object({ unmoved: gameweekOrNone }), v.null()),
});

export type GameweekMatch = Infer<typeof gameweekMatch>;

async function scoreLine(ctx: QueryCtx, clubs: Clubs, fixture: Doc<"fixtures">): Promise<GameweekMatch["score"]> {
  const score = await scoreOf(ctx, fixture.code);
  if (score === null || score.homeGoals === null || score.awayGoals === null) return null;
  const [home, away] = await Promise.all([clubs(fixture.homeClubCode), clubs(fixture.awayClubCode)]);
  return { home: home.name, homeGoals: score.homeGoals, away: away.name, awayGoals: score.awayGoals };
}

/** The gameweek's matches, in kickoff order, each with its score and his move of it, if any: what he picks from
 *  on his dashboard. */
export const gameweekMatches = query({
  args: { gameweek: v.number() },
  returns: v.array(gameweekMatch),
  handler: async (ctx, { gameweek }) => {
    await adminOf(ctx);
    const clubs = clubsByCode(ctx);
    const matches = byKickoff(await gameweekFixtures(ctx, gameweek, "the admin's list of them would be cut short"));
    return Promise.all(
      matches.map(async (fixture) => {
        const held = await moveOf(ctx, fixture.code);
        return { fixtureCode: fixture.code, match: await matchName(clubs, fixture), kickoff: fixture.kickoff, score: await scoreLine(ctx, clubs, fixture), move: held === null ? null : { unmoved: held.unmoved } };
      }),
    );
  },
});

const logRow = v.object({ fixtureCode: v.number(), match: v.string(), from: gameweekOrNone, to: gameweekOrNone, at: v.number() });

export type MatchMoveLogRow = Infer<typeof logRow>;

/** Every move and clear the admin has made, newest first, each match named: for his eyes only. */
export const log = query({
  args: {},
  returns: v.object({ rows: v.array(logRow), more: v.boolean() }),
  handler: async (ctx) => {
    await adminOf(ctx);
    const clubs = clubsByCode(ctx);
    const { rows, more } = await takeShown(ctx.db.query("matchMoveLog").withIndex("by_at").order("desc"), MATCH_MOVE_LOG_SHOWN);
    const named = await Promise.all(
      rows.map(async ({ fixtureCode, from, to, at }) => {
        // A logged match was held when he moved it, and a match is never deleted (football/matches/fixtures.ts).
        const fixture = await fixtureByCode(ctx, fixtureCode);
        if (fixture === null) throw new Error(`Logged match ${fixtureCode} is no longer held`);
        return { fixtureCode, match: await matchName(clubs, fixture), from, to, at };
      }),
    );
    return { rows: named, more };
  },
});

/** Each league whose deadline for `gameweek` the matches `after` put somewhere other than `before`
 *  do, by name, with where they put it. */
async function changedDeadlines(ctx: QueryCtx, gameweek: number, before: readonly ScheduledMatch[], after: readonly ScheduledMatch[]) {
  const changed: { name: string; is: number }[] = [];
  for (const league of await everyLeague(ctx, "so a moved match's deadline warnings would leave some out")) {
    const was = (await leagueDeadlinesIn(ctx, league._id, before)).get(gameweek) ?? null;
    const is = (await leagueDeadlinesIn(ctx, league._id, after)).get(gameweek) ?? null;
    if (is !== null && is !== was) changed.push({ name: league.name, is });
  }
  return changed;
}

/** The leagues, by name, where moving the match to `gameweek`, or with null undoing his move,
 *  would pass the deadline of the gameweek it goes to at once, locking every lineup in it: what he
 *  is asked first (#4441). None where it locks nothing. */
export const moveLocks = query({
  args: { fixtureCode: v.number(), gameweek: v.union(v.number(), v.null()) },
  returns: v.object({ leagues: v.array(v.string()) }),
  handler: async (ctx, { fixtureCode, gameweek }) => {
    await adminOf(ctx);
    const match = (await fixtureByCode(ctx, fixtureCode)) ?? refuse(matchMoveRefusals.noMatch);
    const to = gameweek ?? (await unmovedOf(ctx, match));
    if (to === null || to === match.gameweek || match.kickoff === null) return { leagues: [] };
    const before = await scheduledMatches(ctx);
    // Its kickoff in the gameweek it goes to: the first kickoff, all a deadline reads, as the move would leave it.
    const after = [...before, { gameweek: to, kickoff: match.kickoff }];
    const now = Date.now();
    return { leagues: (await changedDeadlines(ctx, to, before, after)).flatMap(({ name, is }) => (is <= now ? [name] : [])) };
  },
});

/** The gameweek the window rule gives the match, his move set aside: where the last sync put it
 *  while unmoved, and kept on his move once moved. */
async function unmovedOf(ctx: QueryCtx, match: Doc<"fixtures">): Promise<number | null> {
  const held = await moveOf(ctx, match.code);
  return held === null ? match.gameweek : held.unmoved;
}

/** The warnings for `gameweek`'s deadline in each league where the move changed it: now already
 *  past, or before the gameweek before's last kickoff. */
async function deadlineWarnings(ctx: MutationCtx, gameweek: number, before: readonly ScheduledMatch[], now: number): Promise<string[]> {
  const after = await scheduledMatches(ctx);
  // -Infinity when the gameweek before has no kickoffs (or for gameweek 1, which has none before
  // it): no deadline can fall before it ends, so only the "already past" warning applies.
  const lastKickoffBefore = Math.max(...after.flatMap((match) => (match.gameweek === gameweek - 1 && match.kickoff !== null ? [match.kickoff] : [])));
  const past: string[] = [];
  const early: string[] = [];
  for (const { name, is } of await changedDeadlines(ctx, gameweek, before, after)) {
    if (is <= now) past.push(name);
    else if (is < lastKickoffBefore) early.push(name);
  }
  return [
    ...(past.length > 0 ? [matchMoveWarnings.past(gameweek, past)] : []),
    ...(early.length > 0 ? [matchMoveWarnings.beforeLastEnds(gameweek, early)] : []),
  ];
}
