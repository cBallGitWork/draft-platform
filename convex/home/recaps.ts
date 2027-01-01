import { v, type Infer } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, query, type MutationCtx, type QueryCtx } from "../_generated/server";
import { matchdayMargins } from "../admin/platformSettings";
import { tableGameweek, type TeamGameweekTotal } from "../gameweekScorer/gameweekScores";
import { leagueFixtures, type LeagueFixtures } from "../gameweekScorer/heldMatches";
import { storedScoresIn } from "../gameweekScorer/storedScores";
import { leagueReads } from "../gameweekScorer/teamGameweek";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { leagueAverageWords } from "../mail/letterWords";
import { leagueOpens } from "../leagues/leagueOpens";
import { fileLetter, wholeLeague } from "../mail/letters";
import { CLAUDE_RETRY_MS, CLAUDE_TRIES_MOST, failedTry, tryWriting, writeWithClaude } from "../outbound/claude";
import { gameModeOf } from "../rules/gameMode";
import { seasonRules } from "../rules/rulesHistory";
import type { SlotPoints } from "../scoring/teamPoints";
import { inTenths } from "../scoring/values";
import { recapTeamPoints } from "../schema";
import { memberOf, teamsOf } from "../shared/leagueAccess";
import { playerNameOf } from "../football/clubs/players";
import { isTestGameweek } from "../shared/testGameweeks";
import { standingsOf } from "../table/leagueTable";
import { scoredFixtures } from "../table/sentTables";
import { RECAP_MAX_TOKENS, RECAP_PLAYERS, RECAP_SYSTEM, recapPrompt, recapUpLetter, type RecapPlayer } from "./recapWords";

// League home's weekly recap (spec/12, League home; #387). Once every match of a gameweek is final,
// the first time the league stores it final (table/finalScores.ts), Claude writes one recap for the
// league from facts only, about 150 words: the results, three top performers and three letdowns
// from the starting elevens by their points for their team, and each team's points left on the
// bench. Mail tells the whole league it is up. League home shows it until the next gameweek's first
// matchday mode begins, and Read the recap opens it whole. It is written once and never rewritten:
// a score that changes after puts a line under it, linking to that matchup (Craig, 6 Nov 2026).

type TeamId = Id<"teams">;

/** Starts the league's recap of the gameweek, newly stored final, unless it has one already: it is
 *  written once. None for a gameweek test mode has finished, as each is a paid call to Claude. */
export async function startRecap(ctx: MutationCtx, leagueId: Id<"leagues">, gameweek: number): Promise<void> {
  const held = await recapOf(ctx, leagueId, gameweek);
  if (held !== null || (await isTestGameweek(ctx, gameweek))) return;
  const recapId = await ctx.db.insert("recaps", { leagueId, gameweek, state: "writing", teamPoints: [] });
  await ctx.scheduler.runAfter(0, internal.home.recaps.write, { recapId });
}

/** Drops the league's recap of the gameweek while it is still being written, the gameweek open again
 *  (gameweeks/moveTakeBack.ts, #4441): it is started again once the gameweek is final. One written
 *  stays, as it is written once. */
export async function dropUnwrittenRecap(ctx: MutationCtx, leagueId: Id<"leagues">, gameweek: number): Promise<void> {
  const held = await recapOf(ctx, leagueId, gameweek);
  if (held !== null && held.state === "writing") await ctx.db.delete("recaps", held._id);
}

const recapOf = (ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number) =>
  ctx.db
    .query("recaps")
    .withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId).eq("gameweek", gameweek))
    .unique();

/** The recap while it is still to be written, and its league; null once it is written, or
 *  gone with its league. */
async function unwritten(ctx: QueryCtx, recapId: Id<"recaps">) {
  const recap = await ctx.db.get("recaps", recapId);
  if (recap === null || recap.state !== "writing") return null;
  const league = await ctx.db.get("leagues", recap.leagueId);
  if (league === null) throw new Error(`Recap ${recapId}'s league ${recap.leagueId} doesn't exist`);
  return { recap, league };
}

/** What the recap is written from, and each team's points it was written from; null once it is
 *  written, or while its league is being deleted. Throws while the gameweek has no score. */
export const brief = internalQuery({
  args: { recapId: v.id("recaps") },
  returns: v.union(v.null(), v.object({ prompt: v.string(), teamPoints: recapTeamPoints })),
  handler: async (ctx, { recapId }) => {
    const held = await unwritten(ctx, recapId);
    if (held === null || !leagueOpens(held.league)) return null;
    const { league, recap: { gameweek } } = held;
    const season = await seasonRules(ctx, league._id);
    const { rules, teamIds, schedule, results, named } = await standingsOf(ctx, league, season);
    const scored = results.get(gameweek);
    if (scored === undefined) throw new Error(`League ${league._id} has no score for gameweek ${gameweek}`);
    const drawn = gameModeOf(rules).hasMatchups ? schedule.find((each) => each.gameweek === gameweek) : undefined;
    const headToHeads = drawn === undefined ? [] : scoredFixtures(drawn, results, named);

    const inGameweek = await tableGameweek(ctx, await leagueReads(ctx, league, season), gameweek, teamIds);
    const starters: RecapPlayer[] = [];
    const teams = [];
    for (const teamId of teamIds) {
      const { team } = await inGameweek.slotsOf(teamId);
      teams.push({ team: named(teamId), points: scored.get(teamId)!.points, benchPoints: benchPointsOf(team.bench) });
      for (const slot of team.starters) {
        if (!slot.counts || slot.points === null) continue;
        starters.push({ player: await playerNameOf(ctx, slot.playerCode), team: named(teamId), points: slot.points });
      }
    }
    const { topPerformers, letdowns } = performersOf(starters);
    const prompt = recapPrompt({
      gameweek,
      results: headToHeads.flatMap(({ team, opponent, points }) =>
        points === null ? [] : [{ team, teamPoints: points.team, opponent: opponent ?? leagueAverageWords, opponentPoints: points.opponent }],
      ),
      teams: teams.toSorted((one, other) => other.points - one.points),
      topPerformers,
      letdowns,
    });
    return { prompt, teamPoints: teamIds.map((teamId) => ({ teamId, points: scored.get(teamId)!.points })) };
  },
});

/** The points a team left on its bench: its bench men who didn't come on, added up in tenths, so
 *  floating point's noise (4.2 and 0.1 adding to 4.300000000000001) never reaches the brief. */
export const benchPointsOf = (bench: readonly Pick<SlotPoints, "counts" | "points">[]): number =>
  inTenths(bench.filter((slot) => !slot.counts).reduce((sum, slot) => sum + (slot.points ?? 0), 0));

/** The RECAP_PLAYERS starters who scored most for their team, and the RECAP_PLAYERS who scored least
 *  among the rest; ties by name, so the same facts always pick the same men. */
export function performersOf(starters: readonly RecapPlayer[]): { topPerformers: RecapPlayer[]; letdowns: RecapPlayer[] } {
  const ranked = starters.toSorted((one, other) => other.points - one.points || one.player.localeCompare(other.player));
  const topPerformers = ranked.slice(0, RECAP_PLAYERS);
  const letdowns = ranked.slice(RECAP_PLAYERS).reverse().slice(0, RECAP_PLAYERS);
  return { topPerformers, letdowns };
}

/** Writes the recap (scheduled by `startRecap`): Claude writes it from `brief`, and it lands. A
 *  failed write is logged and kept on the recap's row, so a lasting one (no API key, say) shows.
 *  Convex runs an action at most once, so each try first schedules the next (`startTry`): one whose
 *  job dies is tried again as a failed one is. */
export const write = internalAction({
  args: { recapId: v.id("recaps") },
  returns: v.null(),
  handler: async (ctx, { recapId }): Promise<null> => {
    await ctx.runMutation(internal.home.recaps.startTry, { recapId });
    return tryWriting<{ text: string; teamPoints: Infer<typeof recapTeamPoints> }>(
      `Recap ${recapId}`,
      async () => {
        const facts = await ctx.runQuery(internal.home.recaps.brief, { recapId });
        if (facts === null) return null;
        return { written: { text: await writeWithClaude({ system: RECAP_SYSTEM, prompt: facts.prompt, maxTokens: RECAP_MAX_TOKENS }), teamPoints: facts.teamPoints } };
      },
      (written) => ctx.runMutation(internal.home.recaps.landed, { recapId, ...written }),
      (failure) => ctx.runMutation(internal.home.recaps.failed, { recapId, failure }),
    );
  },
});

/** Counts the try about to start and schedules the next CLAUDE_RETRY_MS later, up to
 *  CLAUDE_TRIES_MOST. While its league is being deleted the try writes nothing, so isn't counted.
 *  Nothing for a recap already written. */
export const startTry = internalMutation({
  args: { recapId: v.id("recaps") },
  returns: v.null(),
  handler: async (ctx, { recapId }) => {
    const held = await unwritten(ctx, recapId);
    if (held === null) return null;
    const tried = leagueOpens(held.league) ? failedTry(held.recap) : null;
    if (tried !== null) await ctx.db.patch("recaps", recapId, { failedTries: tried.failedTries });
    if (tried === null || tried.again) await ctx.scheduler.runAfter(CLAUDE_RETRY_MS, internal.home.recaps.write, { recapId });
    return null;
  },
});

/** The recap is written, and Mail tells the whole league it is up. Nothing for one written already,
 *  or whose league was deleted as it was written: a later try writes it again if that is undone. */
export const landed = internalMutation({
  args: { recapId: v.id("recaps"), text: v.string(), teamPoints: recapTeamPoints },
  returns: v.null(),
  handler: async (ctx, { recapId, text, teamPoints }) => {
    const held = await unwritten(ctx, recapId);
    if (held === null || !leagueOpens(held.league)) return null;
    const { league, recap } = held;
    await ctx.db.patch("recaps", recapId, { state: "written", text, writtenAt: Date.now(), teamPoints });
    await fileLetter(ctx, league, "recap", await wholeLeague(ctx, league), recapUpLetter(recap.gameweek), {
      link: { to: "recap", gameweek: recap.gameweek },
    });
    return null;
  },
});

/** Keeps a failed write on the recap's row. */
export const failed = internalMutation({
  args: { recapId: v.id("recaps"), failure: v.string() },
  returns: v.null(),
  handler: async (ctx, { recapId, failure }) => {
    if ((await unwritten(ctx, recapId)) !== null) await ctx.db.patch("recaps", recapId, { lastFailure: failure });
    return null;
  },
});

export const shownRecap = v.object({
  gameweek: v.number(),
  text: v.string(),
  writtenAt: v.number(),
  /** A team whose score has changed since the recap was written, for the line under it linking to
   *  its matchup; null while none has. */
  changedTeamId: v.union(v.id("teams"), v.null()),
  /** Whether the league plays head-to-heads, so there is a matchup for that line to link to: a
   *  total points league's line has no link (#4167). */
  hasMatchups: v.boolean(),
});

/** The first team whose points now differ from those the recap was written from, or null. */
async function changedTeam(recap: Doc<"recaps">, pointsOf: (teamId: TeamId) => Promise<TeamGameweekTotal | undefined>): Promise<TeamId | null> {
  for (const { teamId, points } of recap.teamPoints) {
    const now = await pointsOf(teamId);
    if (now !== undefined && now.points !== points) return teamId;
  }
  return null;
}

function shown(recap: Doc<"recaps">, changedTeamId: TeamId | null, hasMatchups: boolean) {
  return { gameweek: recap.gameweek, text: recap.text!, writtenAt: recap.writtenAt!, changedTeamId, hasMatchups };
}

/** League home's recap as `ofLeague` sends it, which reads no clock (#1550): with the moment it
 *  leaves, null for never, for the screen to drop it at (home/homeAt.ts). */
export const heldRecap = shownRecap.extend({ until: v.union(v.number(), v.null()) });

/** The league's latest written recap; null with none. */
async function latestWritten(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"recaps"> | null> {
  for await (const recap of ctx.db.query("recaps").withIndex("by_leagueId_and_gameweek", (q) => q.eq("leagueId", leagueId)).order("desc")) {
    if (recap.state === "written") return recap;
  }
  return null;
}

/** The recap League home shows: the league's latest written, until the next gameweek's first
 *  matchday mode begins; null with none. `results` are the league's scores, the table's, and
 *  `hasMatchups` whether its latest rules play head-to-heads. */
export async function homeRecap(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  results: ReadonlyMap<number, ReadonlyMap<TeamId, TeamGameweekTotal>>,
  hasMatchups: boolean,
): Promise<Infer<typeof heldRecap> | null> {
  const latest = await latestWritten(ctx, leagueId);
  if (latest === null) return null;
  const until = await nextMatchdayStart(ctx, await leagueFixtures(ctx, leagueId), latest.gameweek);
  const recap = shown(latest, await changedTeam(latest, async (teamId) => results.get(latest.gameweek)?.get(teamId)), hasMatchups);
  return { ...recap, until: until === Infinity ? null : until };
}

/** Where a gameweek's recap stands while there is none to read (S12.88): its matches still to finish;
 *  being written; a try failed, with more to come; every try failed; or none was ever started, as
 *  for a gameweek test mode finished, or in the moment before its final scores are stored. */
export const recapStage = v.union(v.literal("waiting"), v.literal("writing"), v.literal("late"), v.literal("failed"), v.literal("none"));

/** Where the league's recap of `gameweek` stands, `settled` saying whether its every score is final;
 *  null once it is written, as League home then shows it or has shown it. */
export async function recapStageOf(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number, settled: boolean): Promise<Infer<typeof recapStage> | null> {
  const recap = await recapOf(ctx, leagueId, gameweek);
  if (recap?.state === "written") return null;
  if (!settled) return "waiting";
  if (recap === null) return "none";
  const tries = recap.failedTries ?? 0;
  if (tries >= CLAUDE_TRIES_MOST) return "failed";
  return tries > 1 || recap.lastFailure !== undefined ? "late" : "writing";
}

/** When the first matchday mode of the next gameweek after `gameweek` with a match on begins:
 *  `beforeMs` before its first kickoff (matchday.ts). Never, with none. */
async function nextMatchdayStart(ctx: QueryCtx, fixturesIn: LeagueFixtures, gameweek: number): Promise<number> {
  const count = await seasonGameweekCount(ctx);
  for (let next = gameweek + 1; next <= count; next++) {
    const fixtures = await fixturesIn(next);
    const kickoffs = fixtures.flatMap(({ kickoff }) => (kickoff === null ? [] : [kickoff]));
    if (kickoffs.length > 0) return Math.min(...kickoffs) - (await matchdayMargins(ctx)).beforeMs;
  }
  return Infinity;
}

/** The recap an address asking for `gameweek` opens: that gameweek's own; with none named, or one
 *  no recap can be of yet (before the first, or after the latest written: unplayed or made up), the
 *  latest written, so the recap's own address opens it (#1967, UI-061). A played gameweek with no
 *  recap of its own has none. */
async function askedRecap(ctx: QueryCtx, leagueId: Id<"leagues">, gameweek: number | undefined): Promise<Doc<"recaps"> | null> {
  const own = gameweek === undefined ? null : await recapOf(ctx, leagueId, gameweek);
  if (own !== null) return own;
  const latest = await latestWritten(ctx, leagueId);
  return gameweek === undefined || latest === null || gameweek < 1 || gameweek > latest.gameweek ? latest : null;
}

/** The league's recap of the gameweek, whole, for Read the recap (`askedRecap`); null while there
 *  is none. For anyone with a part in the league. */
export const ofGameweek = query({
  args: { leagueId: v.id("leagues"), gameweek: v.optional(v.number()) },
  returns: v.union(shownRecap, v.null()),
  handler: async (ctx, { leagueId, gameweek }) => {
    const { league } = await memberOf(ctx, leagueId);
    const recap = await askedRecap(ctx, leagueId, gameweek);
    if (recap === null || recap.state !== "written") return null;
    const teamIds = (await teamsOf(ctx, leagueId)).map((team) => team._id);
    const held = new Set(teamIds);
    const pointsOf = await pointsInGameweek(ctx, league, recap.gameweek, teamIds);
    // The matchup page reads the latest rules' format (matchup/matchupGameweek.ts), so the link does.
    const { hasMatchups } = gameModeOf((await seasonRules(ctx, leagueId)).latest);
    return shown(recap, await changedTeam(recap, async (teamId) => (held.has(teamId) ? pointsOf(teamId) : undefined)), hasMatchups);
  },
});

/** Each team's points in the gameweek as the table has them. While every team's total stands saved,
 *  which an override of one is too (table/teamOverrides.ts), those rows alone are read, never the
 *  gameweek's match records; a gameweek reopened since is scored (`tableGameweek`). */
async function pointsInGameweek(
  ctx: QueryCtx,
  league: Doc<"leagues">,
  gameweek: number,
  teamIds: readonly TeamId[],
): Promise<(teamId: TeamId) => Promise<TeamGameweekTotal | undefined>> {
  const saved = await storedScoresIn(ctx, league._id, gameweek, await (await leagueFixtures(ctx, league._id))(gameweek));
  if (teamIds.every((teamId) => saved.has(teamId))) return async (teamId) => saved.get(teamId);
  const season = await seasonRules(ctx, league._id);
  return (await tableGameweek(ctx, await leagueReads(ctx, league, season), gameweek, teamIds)).pointsOf;
}
