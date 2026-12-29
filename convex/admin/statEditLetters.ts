import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { clubsByCode, playerNameOf, type PlayerCode } from "../football/clubs/players";
import { fixtureByCode, matchName } from "../football/matches/fixtures";
import { hasBegun } from "../gameweekScorer/gameweekScores";
import { overridesIn } from "../gameweekScorer/heldMatches";
import { squadInputs, type PlayerRows } from "../gameweekScorer/squadInputs";
import { leagueReads, pointsInMatch, teamInGameweek, type GameweekInputs } from "../gameweekScorer/teamGameweek";
import { recordEvent } from "../mail/letters";
import { deadlineLineupsOf, matchOwnersOf } from "../match/matchOwners";
import { seasonRules } from "../rules/rulesHistory";
import { statEdit, type StatEdit } from "../schema";
import { everyLeague } from "../shared/cappedRead";
import { matchRecordOf, matchRecordsOf } from "../stats/matchRecordReads";
import { statChanges } from "../stats/matchRecords";

// The admin's hand on a match's stats, a man's figures, a goal or an assist (admin/matchStatEdits.ts,
// stats/dubiousGoals.ts), moves points in the leagues whose scoring counts what changed, so each
// league where a man fielded in a gameweek already begun has more or fewer points in the match for it
// is told by Mail, once an action (spec/15, The admin; spec/16 S16.5; #4445), as it is of a match
// moved (gameweeks/matchMoves.ts).

type Stats = Doc<"playerMatchStats">["stats"];

/** Each man's stats in the match as they stand, to tell after the admin's action whose changed. */
type MatchStatsHeld = ReadonlyMap<PlayerCode, Stats>;

/** The match's stats as they stand, before the admin's action. */
export async function statsHeld(ctx: QueryCtx, fixtureCode: number): Promise<MatchStatsHeld> {
  const rows = await matchRecordsOf(ctx, fixtureCode, "whose points the admin's action changes");
  return new Map(rows.map(({ playerCode, stats }) => [playerCode, stats]));
}

const stats = v.record(v.string(), v.number());
/** One man's stats in the match either side of the admin's action. */
const changedMan = v.object({ playerCode: v.number(), before: stats, after: stats });
type ChangedMan = Infer<typeof changedMan>;

/** Asks each league to file its letter on the admin's `edit` in the match, by `by`, for the men whose
 *  stats it changed from `before`, each league in its own transaction (#1558). One that changed none,
 *  such as an assist settled the way the rules had it, tells no one. */
export async function tellStatEdit(ctx: MutationCtx, fixtureCode: number, before: MatchStatsHeld, by: string, edit: StatEdit): Promise<void> {
  // His action writes over records held, never a new one: a man without has the change from the match's next read.
  const men = [...(await statsHeld(ctx, fixtureCode))].flatMap(([playerCode, after]) => {
    const was = before.get(playerCode);
    return was === undefined || statChanges(was, after).length === 0 ? [] : [{ playerCode, before: was, after }];
  });
  // Only a Premier League match counts in a league's gameweek.
  const fixture = await fixtureByCode(ctx, fixtureCode);
  if (men.length === 0 || fixture === null || fixture.gameweek === null) return;
  const args = { fixtureCode, matchName: await matchName(clubsByCode(ctx), fixture), gameweek: fixture.gameweek, by, edit, men };
  for (const league of await everyLeague(ctx, "so some wouldn't hear that the admin changed a match's stats")) {
    await ctx.scheduler.runAfter(0, internal.admin.statEditLetters.tellLeague, { leagueId: league._id, ...args });
  }
}

/** The league's letter on the admin's `edit`: filed only where its gameweek has begun and a man a
 *  team fields has different points in the match for it, naming those men. */
export const tellLeague = internalMutation({
  args: {
    leagueId: v.id("leagues"),
    fixtureCode: v.number(),
    matchName: v.string(),
    gameweek: v.number(),
    /** The admin, by email. */
    by: v.string(),
    edit: statEdit,
    men: v.array(changedMan),
  },
  returns: v.null(),
  handler: async (ctx, { leagueId, fixtureCode, matchName, gameweek, by, edit, men }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null || !(await hasBegun(ctx, league, gameweek))) return null;
    const moved = await pointsMoved(ctx, league, gameweek, fixtureCode, men);
    if (moved.length === 0) return null;
    const players = await Promise.all(moved.map((playerCode) => playerNameOf(ctx, playerCode)));
    await recordEvent(ctx, leagueId, by, { kind: "matchStatsEdited", fixtureCode, matchName, gameweek, edit, players });
    return null;
  },
});

/** Those of `men` a team fields in the gameweek, starting or on the bench, whose points in the match
 *  differ between their stats before and after, as the league's scorer has them: under its scoring
 *  then, at the slot and role he plays there, and its override of his points standing over both.
 *  Only a team fielding one is scored, from its own men's records. */
async function pointsMoved(ctx: QueryCtx, league: Doc<"leagues">, gameweek: number, fixtureCode: number, men: readonly ChangedMan[]): Promise<PlayerCode[]> {
  const owners = await matchOwnersOf(ctx, league._id, await deadlineLineupsOf(ctx, league._id, gameweek), men.map(({ playerCode }) => playerCode));
  if (owners.size === 0) return [];
  const reads = await leagueReads(ctx, league, await seasonRules(ctx, league._id));
  const fixtures = await reads.fixturesIn(gameweek);
  const rowsOf = await rowsInMatches(ctx, league._id, fixtures.map(({ code }) => code));
  const moved = new Set<PlayerCode>();
  for (const teamId of new Set([...owners.values()].map(({ _id }) => _id))) {
    const inputs = await squadInputs(ctx, reads, gameweek, fixtures, teamId, rowsOf);
    const [before, after] = await Promise.all((["before", "after"] as const).map((when) => teamInGameweek(reads, withStats(inputs, fixtureCode, men, when), teamId)));
    for (const { playerCode } of men) {
      if (pointsInMatch(before, playerCode, fixtureCode)?.points !== pointsInMatch(after, playerCode, fixtureCode)?.points) moved.add(playerCode);
    }
  }
  return men.flatMap(({ playerCode }) => (moved.has(playerCode) ? [playerCode] : []));
}

/** Reads a man's rows in the matches alone, as `squadInputs` asks for them, the league's overrides
 *  there read once for every man. */
async function rowsInMatches(ctx: QueryCtx, leagueId: Id<"leagues">, fixtureCodes: readonly number[]): Promise<(playerCode: PlayerCode) => Promise<PlayerRows>> {
  const overrides = await Promise.all(fixtureCodes.map(async (code) => [code, await overridesIn(ctx, leagueId, code)] as const));
  return async (playerCode) => {
    const records = await Promise.all(fixtureCodes.map((code) => matchRecordOf(ctx, code, playerCode)));
    return {
      records: new Map(records.flatMap((record) => (record === null ? [] : [[record.fixtureCode, record] as const]))),
      overrides: new Map(overrides.flatMap(([code, byMan]) => (byMan.has(playerCode) ? [[code, byMan.get(playerCode)!] as const] : []))),
    };
  };
}

/** The team's gameweek with each of `men`'s stats in the match as they were `when`, whatever has been
 *  written since. */
function withStats(inputs: GameweekInputs, fixtureCode: number, men: readonly ChangedMan[], when: "before" | "after"): GameweekInputs {
  const statsOf = new Map(men.map((man) => [man.playerCode, man[when]]));
  const matches = inputs.matches.map((match) => {
    if (match.fixture.code !== fixtureCode) return match;
    return { ...match, records: new Map([...match.records].map(([playerCode, record]) => [playerCode, { ...record, stats: statsOf.get(playerCode) ?? record.stats }])) };
  });
  return { ...inputs, matches };
}
