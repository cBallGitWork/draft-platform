import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { leagueFixtures } from "../gameweekScorer/heldMatches";
import { finishedSeasonOf, passedDeadlineOf } from "../gameweeks/passedDeadlines";
import { namedCodes } from "../lineup/lineup";
import { lineupsInGameweek, type HeldLineup } from "../lineup/lineups";
import { playerPositionsNow, positionsNow, type PositionsNow } from "../positions/playerPositions";
import type { Position } from "../positions/positionTables";
import type { LineNow } from "../positions/lines";
import type { Line } from "../shared/lineNames";
import { gameModeOf, type GameMode } from "../rules/gameMode";
import { seasonRules } from "../rules/rulesHistory";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { everyLeague, takeAllOrThrow } from "../shared/cappedRead";
import { leagueLabel, logFailure } from "../shared/errors";
import { heldFixturesSeason } from "../football/matches/fixtures";
import { teamsOf } from "../shared/leagueAccess";
import { eachTeam, emailFailures } from "../shared/leagueJobFailures";
import { numberNow } from "../shared/shirtNumber";
import { squadMovesFrom } from "../squads/squadPlace";
import { playerByCode } from "../football/clubs/players";
import { readOnce } from "../shared/readOnce";
import { MOST_TEAMS } from "../leagues/leagueLimits";
import { isLocked, statusOf } from "../stats/matchRecordReads";
import { starsOfPlayers } from "./playerStars";
import { kickoffReader, pricedRow, rankedRatings } from "./starsRefresh";
import { areaShape } from "../lineup/pitchShape";
import { EVERY_LEAGUE } from "../positions/positionSettings";
import { siteScoringAt } from "../scoring/siteVersions";
import { PLAYERS_PAGE } from "../stats/matchRecords";
import type { RoleStars } from "../shared/starsShape";

// Stars at the deadline (spec/05 Auto-subs; Craig, 1 Nov 2026): an auto-sub who comes on in his
// own area plays the role he had the most stars for when the lineup locked, so scoring the gameweek
// again never moves it. When a league's deadline is recorded (deadlineRecorder.ts) and the auto
// team has set its lineups (autoTeam.ts, #2041), each team's bench as it stood then is kept with
// its stars.
//
// The same row keeps each man the lineup named, with his club and positions then (#1540): "a
// position change counts from each league's own deadline" (spec/06, When positions change), so
// scoring a begun gameweek reads him as he stood then (teamGameweek.ts), and a position lost or a
// club changed weeks later never re-works its auto-subs, nor gives him his new club's match in it.
//
// With them, the number on his shirt then (spec/10 `S10.27`), which the matchup shows (matchup.ts).
//
// With no copy kept, a sub plays the slot's first role: a stable fallback, which no change of stars
// moves, and a man is read with his positions now and his club now, or the one a record of his in
// the gameweek names (#2039). So it is for a gameweek locked before this was built, and for a
// player who joined the lineup after the deadline (the copy names only those in it then). A failed
// keeping never stops another team's: it is logged and emailed to the admin, and each recording
// after tries the missing teams again (`keepMissing`) for the league's latest begun gameweek: until
// one of its matches locks, by keeping the stars as they are (they move only when a match locks or
// the scoring changes, so they are still the deadline's); after, by working them out again from the
// stats held at the deadline (`rebuildLeague`), never the slot's first role (`S05.66`; Craig, 8 Dec
// 2026: "a glitch on our side never costs a manager his roles"). A rebuilt row keeps only the
// bench's stars, so its men are read as they are now.
//
// Cost: one row a team a gameweek, each holding its bench players' rated roles: a few kilobytes,
// growing with teams and gameweeks. Scoring a league's gameweek reads its teams' rows, one a team;
// a single team's card or Squad tab reads its own. A rebuild, at each recording while a team is
// missing, prices every player holding stars as starsRefresh.ts does, PLAYERS_PAGE a run.

/** Each team's bench at the league's deadline for `gameweek`, kept with its stars (`keepTeams`). */
export const storeLeague = internalMutation({
  args: { leagueId: v.id("leagues"), gameweek: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, gameweek }) => {
    await keepTeams(ctx, leagueId, gameweek, async () => {
      const playerNow = playerReader(ctx, await playerPositionsNow(ctx, leagueId));
      const mode = gameModeOf((await seasonRules(ctx, leagueId)).inGameweek(gameweek));
      return async (held, teamId) => ({
        outOfPosition: true,
        bench: keptBench(held.bench, mode.showsStars ? await starsOfPlayers(ctx, held.bench) : new Map(), mode),
        players: await Promise.all(
          namedCodes(held).map(async (playerCode) => {
            const { line, ...then } = await playerNow(playerCode);
            const number = await numberNow(ctx, leagueId, teamId, playerCode, await playerByCode(ctx, playerCode));
            return { playerCode, ...then, ...(mode.classic && line !== null && { line }), number };
          }),
        ),
      });
    });
    return null;
  },
});

/** Keeps a row for each of the league's teams with none for `gameweek`; none while no deadline is
 *  recorded for it, as after a test reset opens it again (S20.26). `reader`, handed the deadline,
 *  reads what every team needs and gives how one lineup is kept, or null to keep none this run. A
 *  team that can't be read never stops the others: it is logged, and the admin emailed (S15.15). */
async function keepTeams(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  gameweek: number,
  reader: (deadline: number) => Promise<((held: HeldLineup, teamId: Id<"teams">) => Promise<Pick<Doc<"deadlineStars">, "bench" | "players" | "outOfPosition">>) | null>,
): Promise<void> {
  const league = await ctx.db.get("leagues", leagueId);
  const deadline = await passedDeadlineOf(ctx, leagueId, gameweek);
  const teams = await teamsNotKept(ctx, leagueId, gameweek);
  if (league === null || deadline === null || teams.length === 0) return;
  const notKept = (whose: string) => `${whose} stars at gameweek ${gameweek}'s deadline weren't kept; the next recording asks for them again`;
  let failures: string[];
  try {
    const keptOf = await reader(deadline);
    if (keptOf === null) return;
    const movesSinceOf = squadMovesFrom(ctx, leagueId, deadline);
    failures = await eachTeam(gameweek, teams, ({ _id, name }) => notKept(`${name}'s (team ${_id})`), async ({ _id: teamId }) => {
      const lineups = await lineupsInGameweek(ctx, leagueId, [teamId], gameweek, movesSinceOf);
      await ctx.db.insert("deadlineStars", { leagueId, gameweek, teamId, ...(await keptOf(lineups.get(teamId)!, teamId)) });
    });
  } catch (error: unknown) {
    failures = [`Gameweek ${gameweek}: ${logFailure(notKept(`${leagueLabel(league)}'s`), error)}`];
  }
  await emailFailures(ctx, "deadlineStars", league, failures);
}

/** The league's teams with nothing kept from its deadline for `gameweek`. */
async function teamsNotKept(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number): Promise<Doc<"teams">[]> {
  const kept = new Set((await keptRows(ctx, leagueId, gameweek)).map(({ teamId }) => teamId));
  return (await teamsOf(ctx, leagueId)).filter(({ _id }) => !kept.has(_id));
}

/** Each bench player as the deadline keeps him: with his rated roles' stars, or with none in a
 *  league that shows no stars (`showsStars`), so his auto-sub plays the slot's first role. */
export function keptBench(
  bench: readonly number[],
  stars: ReadonlyMap<number, RoleStars[]>,
  mode: Pick<GameMode, "showsStars">,
): Doc<"deadlineStars">["bench"] {
  return bench.map((playerCode) => ({
    playerCode,
    stars: mode.showsStars ? stars.get(playerCode)!.filter((rating) => typeof rating.stars === "number") : [],
  }));
}

/** Asks again for each league's latest begun gameweek where a team has no stars kept: as they are
 *  while none of its matches has locked, worked out again once one has (`S05.66`). Run by each
 *  recording of deadlines. A deadline recorded at `recordedBefore` or later is skipped: that
 *  recording asked the auto team, which asks for its stars once the lineups are set (#2041). */
export const keepMissing = internalMutation({
  args: { recordedBefore: v.number() },
  returns: v.null(),
  handler: async (ctx, { recordedBefore }) => {
    const leagues = await everyLeague(ctx, "so some would keep no stars");
    for (const league of leagues) {
      const latest = await ctx.db
        .query("passedDeadlines")
        .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", league._id))
        .order("desc")
        .first();
      if (latest === null || latest.recordedAt >= recordedBefore) continue;
      if ((await teamsNotKept(ctx, league._id, latest.gameweek)).length === 0) continue;
      const asked = { leagueId: league._id, gameweek: latest.gameweek };
      if (await anyLocked(ctx, league._id, latest.gameweek)) await ctx.scheduler.runAfter(0, internal.stars.deadlineStars.rebuildLeague, { ...asked, cursor: null, priced: [] });
      else await ctx.scheduler.runAfter(0, internal.stars.deadlineStars.storeLeague, asked);
    }
    return null;
  },
});

const pricedPlayerShape = v.object({
  playerCode: v.number(),
  matches: v.number(),
  ratings: v.array(v.object({ area: areaShape, role: v.string(), perMatch: v.number() })),
});

/** Each team's bench at the league's deadline for `gameweek`, kept with its stars worked out again
 *  from the stats held then (`S05.66`): every player holding stars now, PLAYERS_PAGE a run from
 *  `cursor` (null for the first), priced under the site's scoring in force at the deadline on his
 *  matches locked by then, his positions now, the run's `priced` handed on to the next; after the
 *  last, all ranked as starsRefresh.ts ranks them and the rows kept (`keepTeams`). */
export const rebuildLeague = internalMutation({
  args: { leagueId: v.id("leagues"), gameweek: v.number(), cursor: v.union(v.string(), v.null()), priced: v.array(pricedPlayerShape) },
  returns: v.null(),
  handler: async (ctx, { leagueId, gameweek, cursor, priced }) => {
    await keepTeams(ctx, leagueId, gameweek, async (deadline) => {
      const set = await siteScoringAt(ctx, deadline);
      const positionsOf = await positionsNow(ctx, EVERY_LEAGUE);
      const season = (await finishedSeasonOf(ctx, leagueId)) ?? (await heldFixturesSeason(ctx));
      if (season === null) throw new Error("No match held has a kickoff, so there is no season to rate");
      const kickoffOf = kickoffReader(ctx);
      const heldThen = lockedBy(ctx, deadline);
      const page = await ctx.db.query("playerRoleStars").withIndex("by_playerCode").paginate({ numItems: PLAYERS_PAGE, cursor });
      const all = [...priced];
      for (const { playerCode } of page.page) {
        const his = await pricedRow(ctx, playerCode, season, set, await positionsOf(playerCode), kickoffOf, heldThen);
        if (his !== null) all.push({ playerCode, matches: his.matches, ratings: [...his.ratings] });
      }
      if (!page.isDone) {
        await ctx.scheduler.runAfter(0, internal.stars.deadlineStars.rebuildLeague, { leagueId, gameweek, cursor: page.continueCursor, priced: all });
        return null;
      }
      const ranked = rankedRatings(all);
      const starsOf = new Map(all.map(({ playerCode }, index) => [playerCode, ranked[index].map(({ area, role, stars }) => ({ area, role, stars }))]));
      const mode = gameModeOf((await seasonRules(ctx, leagueId)).inGameweek(gameweek));
      // A bench man with no rated matches by the deadline had no stars then either, so none are kept.
      return async ({ bench }) => ({ outOfPosition: true, bench: keptBench(bench, new Map(bench.map((playerCode) => [playerCode, starsOf.get(playerCode) ?? []])), mode) });
    });
    return null;
  },
});

/** Whether a match's records were final at `deadline`: it locked by then, or, with no lock time
 *  held, kicked off before it. */
function lockedBy(ctx: QueryCtx, deadline: number): (fixtureCode: number, kickoff: number) => Promise<boolean> {
  const lockedAt = readOnce(async (fixtureCode: number) => (await statusOf(ctx, fixtureCode))?.lockedAt);
  return async (fixtureCode, kickoff) => ((await lockedAt(fixtureCode)) ?? kickoff) <= deadline;
}

/** Whether any of the gameweek's matches as the league plays it has locked, after which stars may
 *  have moved: a finished league's own, never a later season's of the same number (#4385). */
async function anyLocked(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number): Promise<boolean> {
  for (const fixture of await (await leagueFixtures(ctx, leagueId))(gameweek)) if (await isLocked(ctx, fixture.code)) return true;
  return false;
}

function keptRows(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number, teamId?: Id<"teams">) {
  return takeAllOrThrow(
    ctx.db
      .query("deadlineStars")
      .withIndex("by_leagueId_and_gameweek_and_teamId", (q) =>
        teamId === undefined ? q.eq("leagueId", leagueId).eq("gameweek", gameweek) : q.eq("leagueId", leagueId).eq("gameweek", gameweek).eq("teamId", teamId),
      ),
    MOST_TEAMS,
    `More than ${MOST_TEAMS} teams hold stars kept at gameweek ${gameweek}'s deadline`,
  );
}

/** A man a lineup names, as scoring reads him: his club, null for one the football sync doesn't
 *  hold, his positions, and his line in a classic league (spec/22), null while he has none. */
export interface LineupPlayer {
  clubCode: number | null;
  positions: Position[];
  line: Line | null;
}

/** Each player's club, positions and line now, read once however often he is asked for. */
export function playerReader(ctx: QueryCtx, now: { positionsOf: PositionsNow; lineOf: LineNow }): (code: number) => Promise<LineupPlayer> {
  return readOnce(async (code: number): Promise<LineupPlayer> => {
    const held = await playerByCode(ctx, code);
    return { clubCode: held?.clubCode ?? null, positions: await now.positionsOf(code), line: await now.lineOf(code) };
  });
}

/** A man as a team's row kept him at the deadline: his line only in a classic league, and only
 *  while he had one (none in a row kept before #2637); his shirt's number, null while he wore none,
 *  absent from a row kept before #4894. */
type KeptPlayer = Omit<LineupPlayer, "line"> & { line?: Line; number?: number | null };

/** In a classic league (spec/22), each of `codes`' line as the team's row kept it at the deadline,
 *  so a line changed since never re-works the gameweek's auto-subs (`S22.6`), null for one
 *  kept without one; as he is now only where nothing of him, or no line at all, was kept. None is
 *  read in any other league. */
export async function linesAtDeadline(
  rules: Pick<LeagueRules, "format" | "classic">,
  kept: KeptAtDeadline | undefined,
  now: (code: number) => Promise<LineupPlayer>,
  codes: readonly number[],
): Promise<Map<number, Line | null>> {
  const lines = new Map<number, Line | null>();
  if (!gameModeOf(rules).classic) return lines;
  // A row that kept anyone's line kept every line there was: one it holds without a line had none
  // then, so he is never brought on (`S22.23`). A row that kept none predates kept lines (#2637).
  const keptLines = [...(kept?.players.values() ?? [])].some(({ line }) => line !== undefined);
  for (const code of codes) {
    const then = kept?.players.get(code);
    lines.set(code, then !== undefined && keptLines ? (then.line ?? null) : (await now(code)).line);
  }
  return lines;
}

/** What a team's row keeps from the deadline: its bench players' stars, and each man its lineup
 *  named as he stood then (none in a row kept before #1540). */
export interface KeptAtDeadline {
  /** Whether men out of position scored as their own position from this deadline (spec/06 `S06.21`);
   *  false for a row kept before they did, whose gameweek stays as it was scored. */
  outOfPosition: boolean;
  stars: ReadonlyMap<number, RoleStars[]>;
  players: ReadonlyMap<number, KeptPlayer>;
}

/** What each team's row keeps from the league's deadline for `gameweek`, or only `teamId`'s when
 *  given: none for a team with no copy kept. */
export async function keptAtDeadline(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  gameweek: number,
  teamId?: Id<"teams">,
): Promise<Map<Id<"teams">, KeptAtDeadline>> {
  const rows = await keptRows(ctx, leagueId, gameweek, teamId);
  return new Map(
    rows.map((row) => [
      row.teamId,
      {
        outOfPosition: row.outOfPosition === true,
        stars: new Map(row.bench.map(({ playerCode, stars }) => [playerCode, stars])),
        players: new Map((row.players ?? []).map(({ playerCode, ...then }) => [playerCode, then])),
      },
    ]),
  );
}
