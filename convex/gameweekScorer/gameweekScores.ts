import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { finishedSeasonOf, passedDeadlinesOf, seasonOfDeadlines } from "../gameweeks/passedDeadlines";
import { seasonStartYear } from "../shared/time";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { isGameweekScored, type WithUnusedGameweeks } from "../gameweeks/usedGameweeks";
import type { StoredScoringSet } from "../scoring/scoringSetShape";
import type { SeasonRules } from "../rules/rulesHistory";
import { leagueLabel, logFailure } from "../shared/errors";
import { datedCodes, sameCodes, seasonFixtures } from "../football/matches/fixtures";
import { heldLiveScores } from "../shared/liveScoreRows";
import { readOnce } from "../shared/readOnce";
import type { MovesSinceOf } from "../squads/squadPlace";
import { heldFixtures, isMatchFinal, isPostponed } from "./heldMatches";
import { squadInputs, type PlayerRows } from "./squadInputs";
import { storedFinalScores, storedScoresIn } from "./storedScores";
import {
  gameweekInputs,
  leagueReads,
  teamInGameweek,
  type GameweekInputs,
  type LeagueReads,
  type TeamInGameweek,
} from "./teamGameweek";

// Each team's points in each gameweek the league has begun (#29; spec/14), each worked out by
// teamGameweek.ts. A gameweek not yet final is worked out on every read: the table's query then
// re-runs whenever a record, a match's state or a lineup changes, so live matches move it minute
// by minute (#28). One final (every match in it locked, so no correction changes it:
// spec/07) is read from finalScores.ts's stored rows, so a season's worth never outgrows one read
// (#418). Little a final gameweek reads changes after: its head-to-heads are stored
// (playedFixtures.ts), the site's set never reaches a gameweek begun (siteVersions.ts), a locked
// match's records no longer change (matchStats.ts) and its lineup is read against the squad at its
// deadline (#415). Its matches can: the stored rows name those they were scored from, and a match
// moved in or out by the football sync reopens the gameweek, to be worked out and stored again.
//
// A gameweek that can't be scored (a site set holding a rule no longer sound, say: #287) is left
// out and named with the reason, logged, rather than blanking or breaking the league's table.

type TeamId = Id<"teams">;

/** A team's points in a gameweek. */
export interface TeamGameweekTotal {
  points: number;
  /** While a record that counts hasn't arrived, or a match it counts isn't locked (spec/07). */
  provisional: boolean;
}

/** A gameweek left out of the table, and why. */
interface Unscored {
  gameweek: number;
  reason: string;
}

export type TeamScores = Map<TeamId, TeamGameweekTotal>;

/** Teams' final points worked out here, not read from finalScores: for it to store. */
interface FinalUnstored {
  gameweek: number;
  /** The teams worked out: every team, or only those added since the rest were stored. */
  teamIds: TeamId[];
  /** The gameweek's matches they were scored from, stored with them. */
  fixtureCodes: number[];
  /** Whether the gameweek's stored rows go first: its matches have changed since, or it had none. */
  replace: boolean;
}

interface LeagueScores {
  /** Gameweek to team to points: each gameweek begun and scored. */
  scores: Map<number, TeamScores>;
  unscored: Unscored[];
  finalUnstored: FinalUnstored[];
}

/** Whether the league scores `gameweek` of its season of `count` and that gameweek's `deadline`
 *  fell on or after the league was made: the gameweek begins for the league once the deadline
 *  passes. The one test both scoring (`begunGameweeks`) and the format lock (../rules/formatLock.ts)
 *  ask, each reading deadlines its own way, so a league made after a gameweek's deadline neither
 *  scores it nor locks its format by it. */
export const scoredSinceMade = (
  league: Pick<Doc<"leagues">, "_creationTime"> & WithUnusedGameweeks,
  gameweek: number,
  deadline: number,
  count: number,
) => deadline >= league._creationTime && isGameweekScored(league, gameweek, count);

/** The gameweeks the league plays that have begun since it was made, by its recorded deadlines,
 *  from its scoring start on: the gameweeks it scores, all of its own season (`seasonOfDeadlines`). */
export async function begunGameweeks(ctx: QueryCtx, league: Doc<"leagues">): Promise<number[]> {
  const passed = await passedDeadlinesOf(ctx, league._id);
  const season = seasonOfDeadlines(passed);
  const count = await seasonGameweekCount(ctx);
  return [...passed]
    .filter(([gameweek, deadline]) => seasonStartYear(deadline) === season && scoredSinceMade(league, gameweek, deadline, count))
    .map(([gameweek]) => gameweek)
    .sort((one, other) => one - other);
}

/** Whether `gameweek` is one of the league's `begunGameweeks`: begun, and one it scores. */
export async function hasBegun(ctx: QueryCtx, league: Doc<"leagues">, gameweek: number): Promise<boolean> {
  return (await begunGameweeks(ctx, league)).includes(gameweek);
}

/** How a screen's query asks for `leagueScores`: the live gameweek from its live row. */
export const SCREEN_READ = { fromLiveScores: true as boolean };

/** The league's live row (table/liveScores.ts) for the gameweek while it stands for the `teamIds`
 *  (`standsFor`); null otherwise, when the reader works the gameweek out itself. */
export async function liveScoresIn(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number, teamIds: readonly TeamId[]): Promise<Doc<"liveScores"> | null> {
  const row = await ctx.db
    .query("liveScores")
    .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek))
    .unique();
  return row !== null && (await standsFor(ctx, row, teamIds)) ? row : null;
}

/** Whether a live row still stands: scored for the same teams, from the same matches the gameweek
 *  holds. A team added or a match moved in or out since sets it aside until the next tick. */
async function standsFor(ctx: QueryCtx, row: Doc<"liveScores">, teamIds: readonly TeamId[]): Promise<boolean> {
  if (!sameCodes(row.teamIds, teamIds)) return false;
  return sameCodes(row.fixtureCodes, (await heldFixtures(ctx, row.gameweek)).map((fixture) => fixture.code));
}

/** A live row's teams' points, by team. */
export const liveTeamScores = (scores: Extract<Doc<"liveScores">["teams"], { kind: "scored" }>["scores"]): TeamScores =>
  new Map(scores.map(({ teamId, points, provisional }) => [teamId, { points, provisional }]));

/** Every team's points in each gameweek the league has begun, each from the league's scorer. A
 *  screen's query reads the live gameweek from its live row instead (`SCREEN_READ`;
 *  table/liveScores.ts, #2007), scored once a tick rather than once a viewer; a change that stores
 *  scores never does, so works every gameweek out, and only it is told what to store. */
export async function leagueScores(
  ctx: QueryCtx,
  league: Doc<"leagues">,
  season: SeasonRules,
  teamIds: readonly TeamId[],
  { fromLiveScores = false }: Partial<typeof SCREEN_READ> = {},
): Promise<LeagueScores> {
  const gameweeks = await begunGameweeks(ctx, league);
  const result: LeagueScores = { scores: new Map(), unscored: [], finalUnstored: [] };
  if (gameweeks.length === 0 || teamIds.length === 0) return result;
  const scoredGameweek = await gameweekScorer(ctx, league, season);
  const live = fromLiveScores ? await heldLiveScores(ctx, league._id) : new Map<number, Doc<"liveScores">>();
  for (const gameweek of gameweeks) {
    const row = live.get(gameweek);
    if (row !== undefined && (await standsFor(ctx, row, teamIds))) {
      if (row.teams.kind === "unscored") result.unscored.push({ gameweek, reason: row.teams.reason });
      else result.scores.set(gameweek, liveTeamScores(row.teams.scores));
      continue;
    }
    try {
      const { scores, toStore } = await scoredGameweek(gameweek, teamIds);
      result.scores.set(gameweek, scores);
      if (toStore !== null) result.finalUnstored.push({ gameweek, ...toStore });
    } catch (error) {
      const reason = logFailure(cantScoreGameweek(league, gameweek), error);
      result.unscored.push({ gameweek, reason });
    }
  }
  return result;
}

/** Why a league's gameweek has no score, as the table and its live row both say it. */
export const cantScoreGameweek = (league: Doc<"leagues">, gameweek: number) => `${leagueLabel(league)} can't score gameweek ${gameweek}`;

/** One gameweek of the league scored (spec/07). */
export interface ScoredGameweek {
  /** Each team's points: its saved total once the gameweek is final, else worked out. */
  scores: TeamScores;
  /** The teams worked out here whose points are final, for finalScores to store; null with none. */
  toStore: Omit<FinalUnstored, "gameweek"> | null;
}

/** Scores one gameweek of the league for the `teamIds`. */
type GameweekScorer = (gameweek: number, teamIds: readonly TeamId[]) => Promise<ScoredGameweek>;

/** The league's scorer: what any gameweek's scoring reads (the site's sets, the players, the
 *  stored final scores) is read once, however many gameweeks it scores. A gameweek's stored
 *  scores are read while it holds the same matches they were stored from; a team without one (added
 *  since the rest were stored, say) is worked out alone. Once its season is over, its stored scores
 *  stand and nothing is stored: never from a later season's matches of the same number (#4348). */
export async function gameweekScorer(ctx: QueryCtx, league: Doc<"leagues">, season: SeasonRules): Promise<GameweekScorer> {
  const stored = await storedFinalScores(ctx, league._id);
  const reads = await leagueReads(ctx, league, season);
  const finished = await finishedSeasonOf(ctx, league._id);
  const finishedMatches = finished === null ? null : seasonFixtures(ctx, finished, "its points would be cut short");
  return async (gameweek, teamIds) => {
    const fixtures = finishedMatches === null ? await heldFixtures(ctx, gameweek) : (await finishedMatches).filter((fixture) => fixture.gameweek === gameweek);
    const fixtureCodes = datedCodes(fixtures);
    const held = stored.get(gameweek);
    const stands = held !== undefined && (finishedMatches !== null || sameCodes(held.fixtureCodes, fixtureCodes));
    const storedScores = stands ? held.scores : new Map<TeamId, TeamGameweekTotal>();
    const unstored = teamIds.filter((teamId) => !storedScores.has(teamId));
    const worked = unstored.length === 0 ? null : await gameweekScores(ctx, reads, gameweek, fixtures, unstored);
    const scores = new Map(teamIds.map((teamId) => [teamId, storedScores.get(teamId) ?? worked!.scores.get(teamId)!]));
    const toStore = worked?.final && finishedMatches === null ? { teamIds: unstored, fixtureCodes, replace: storedScores.size === 0 } : null;
    return { scores, toStore };
  };
}

/** A team's points from its gameweek worked out. */
function totalOf(scored: TeamInGameweek): TeamGameweekTotal {
  return { points: scored.team.total, provisional: scored.team.provisional };
}

/** One gameweek of the league, team by team: for a screen that shows its slots (the matchup, #34,
 *  the match page, #45, a player's card, #381) or a change that re-scores it (an override, #32). */
export interface GameweekTeams {
  /** The site's scoring set in force in the gameweek, checked. */
  set: StoredScoringSet;
  /** The team's gameweek slot by slot, worked out once. */
  slotsOf: (teamId: TeamId) => Promise<TeamInGameweek>;
  /** The team's points: its saved total where one stands, else worked out from its slots. */
  pointsOf: (teamId: TeamId) => Promise<TeamGameweekTotal>;
  /** Whether the league has overridden the team's total in the gameweek (#903), which its points
   *  then are. */
  overridden: (teamId: TeamId) => boolean;
}

/** The gameweek for the `teamIds` as the table has it: a team's saved total once final, else worked
 *  out. For a screen of one gameweek (the matchup, #34), so the table and it agree. A team's slots
 *  are worked out only when asked for, its points only where none is saved. */
export async function tableGameweek(
  ctx: QueryCtx,
  reads: LeagueReads,
  gameweek: number,
  teamIds: readonly TeamId[],
): Promise<GameweekTeams> {
  const fixtures = await heldFixtures(ctx, gameweek);
  const inputs = await gameweekInputs(ctx, reads, gameweek, fixtures, teamIds);
  return teamsFrom(reads, inputs, await storedScoresIn(ctx, reads.leagueId, gameweek, fixtures));
}

/** The gameweek for the `teamIds` worked out now, any saved total set aside: for a change that
 *  re-scores it (an override, #32), to say what it moved, and for the match page's men (#45), which
 *  hands in the `lineups` it has read already (gameweekInputs). */
export async function workedOutGameweek(
  ctx: QueryCtx,
  reads: LeagueReads,
  gameweek: number,
  teamIds: readonly TeamId[],
  lineups?: GameweekInputs["lineups"],
): Promise<GameweekTeams> {
  const fixtures = await heldFixtures(ctx, gameweek);
  return teamsFrom(reads, await gameweekInputs(ctx, reads, gameweek, fixtures, teamIds, lineups), new Map());
}

/** One team's gameweek worked out from reads the size of its squad (squadInputs.ts), for a
 *  player's card and the Squad tab (#577): his rows are `rowsOf` his code, and the league's squad
 *  moves since a deadline `movesSinceOf` it, where many gameweeks share one read (#1542). */
export async function squadGameweek(
  ctx: QueryCtx,
  reads: LeagueReads,
  gameweek: number,
  teamId: TeamId,
  rowsOf: (code: number) => Promise<PlayerRows>,
  movesSinceOf?: MovesSinceOf,
): Promise<GameweekTeams> {
  const fixtures = await heldFixtures(ctx, gameweek);
  return teamsFrom(reads, await squadInputs(ctx, reads, gameweek, fixtures, teamId, rowsOf, movesSinceOf), new Map());
}

/** The gameweek team by team from its inputs. A team's points are the league's override of its
 *  total where one stands (#903: it stands over its slots, their player overrides and any later
 *  correction, and is never provisional), else its `stored` total, else worked out. */
function teamsFrom(reads: LeagueReads, inputs: GameweekInputs, stored: TeamScores): GameweekTeams {
  const slotsOf = readOnce((teamId: TeamId) => teamInGameweek(reads, inputs, teamId));
  return {
    set: inputs.set,
    slotsOf,
    pointsOf: async (teamId) => {
      const overridden = inputs.teamOverrides.get(teamId);
      if (overridden !== undefined) return { points: overridden.points, provisional: false };
      return stored.get(teamId) ?? totalOf(await slotsOf(teamId));
    },
    overridden: (teamId) => inputs.teamOverrides.has(teamId),
  };
}

/** The teams' points in one gameweek, from its held fixtures, and whether they are final: the
 *  gameweek holds a dated match and every one is locked, so nothing counted is provisional. A
 *  postponed match waiting for a date counts as never played (spec/05 S05.4), its men subbed, so it
 *  never holds the gameweek open (#2040); one with no dated match (each postponed, say) is never
 *  final. */
async function gameweekScores(
  ctx: QueryCtx,
  reads: LeagueReads,
  gameweek: number,
  fixtures: readonly Doc<"fixtures">[],
  teamIds: readonly TeamId[],
): Promise<{ scores: TeamScores; final: boolean }> {
  const inputs = await gameweekInputs(ctx, reads, gameweek, fixtures, teamIds);
  const { pointsOf } = teamsFrom(reads, inputs, new Map());
  const scores = new Map<TeamId, TeamGameweekTotal>();
  for (const teamId of teamIds) scores.set(teamId, await pointsOf(teamId));
  const { matches } = inputs;
  const dated = matches.filter((match) => !isPostponed(match));
  const final = dated.length > 0 && dated.every(isMatchFinal) && [...scores.values()].every((team) => !team.provisional);
  return { scores, final };
}
