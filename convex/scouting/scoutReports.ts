import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "../_generated/server";
import { saveGameweekOf } from "../gameweeks/saveGameweek";
import { seasonGameweekCount } from "../gameweeks/seasonGameweeks";
import { lastPlayedGameweek } from "../gameweeks/usedGameweeks";
import { lineupInGameweek } from "../lineup/lineups";
import { slotLabelOf } from "../lineup/pitch";
import { roleIn, roleName } from "../lineup/roles";
import { fileLetter } from "../mail/letters";
import type { LetterLink, Words } from "../mail/letterShape";
import { CLAUDE_RETRY_MS, CLAUDE_TRIES_MOST, failedTry, tryWriting, writeWithClaude } from "../outbound/claude";
import { nextFixtures, seasonMatches } from "../playerCard/playerCard";
import { leaguePositions } from "../positions/positionTables";
import { playerPositionsNow } from "../positions/playerPositions";
import { cardLinesIn } from "../positions/playerLines";
import { gameModeOf } from "../rules/gameMode";
import { seasonRules } from "../rules/rulesHistory";
import { flagOf } from "../shared/playerAvailability";
import { clubsByCode, hasLeft, playerByCode } from "../football/clubs/players";
import { starsLookupIn } from "../stars/playerStars";
import { STARTS_STAT } from "../stats/matchRecords";
import { pointsPositionsOf } from "../stats/seasonPoints";
import { clubMatchesMissed } from "./notPlaying";
import { notFiledLetter, playerLeftLetter, REPORT_MAX_TOKENS, REPORT_SYSTEM, reportInLetter, reportPrompt, type ScoutBrief } from "./scoutWords";

// A scout's report (spec/19, The report; #375), written when his 24 hours are up: a few plain
// sentences by Claude, from the player's figures and the team's shape, dated. Once it lands the
// scout is free again and Mail tells the manager it is in, and nothing more. A player who left the
// Premier League while the scout was out gets no report: the scout comes back free, and Mail says
// so (Craig, 6 Nov 2026, on #375). So does one whose report a day of tries couldn't write (#1437).

const briefOrGone = v.union(
  v.null(),
  v.object({ kind: v.literal("gone") }),
  v.object({ kind: v.literal("brief"), prompt: v.string() }),
);

/** What the report on a scout's player is written from at `now`, or that he has left the Premier
 *  League; null once the scout is back (already written). */
export const brief = internalQuery({
  args: { scoutId: v.id("scouts"), now: v.number() },
  returns: briefOrGone,
  handler: async (ctx, { scoutId, now }) => {
    const scout = await ctx.db.get("scouts", scoutId);
    if (scout === null || scout.state !== "out") return null;
    const player = await playerByCode(ctx, scout.playerCode);
    if (player === null || hasLeft(player)) return { kind: "gone" as const };
    const league = await ctx.db.get("leagues", scout.leagueId);
    if (league === null) throw new Error(`Scout ${scoutId}'s league ${scout.leagueId} doesn't exist`);
    const lookup = await playerPositionsNow(ctx, league._id);
    const lineOf = await cardLinesIn(ctx, league._id, lookup);
    const positions = await lookup.positionsOf(player.code);
    const line = await lineOf(player.code);
    const clubs = clubsByCode(ctx);
    const club = await clubs(player.clubCode);
    const mode = gameModeOf((await seasonRules(ctx, league._id)).latest);
    const stars = (await starsLookupIn(ctx, [player.code], mode))(player.code);
    const lineup = await lineupInGameweek(ctx, league._id, scout.teamId, await shapeGameweek(ctx, league, now));
    const opponentOf = (match: { home: { code: number; name: string }; away: { code: number; name: string } }) => {
      const home = match.home.code === player.clubCode;
      return { opponent: (home ? match.away : match.home).name, home };
    };
    // With no position, priced where his starts put him most, as his card is (spec/19 `S19.6`).
    const matches = await seasonMatches(ctx, league, player, await pointsPositionsOf(ctx, player.code, positions), clubs, line);
    const facts: ScoutBrief = {
      playerName: player.fullName,
      clubName: club.name,
      positions: leaguePositions(positions, line),
      ...(await flagOf(ctx, player)),
      stars: stars.map(({ area, role, stars }) => ({ area, role: roleName(role), stars })),
      // A slot whose starter left is still the formation's: the bench fills it (spec/05).
      // In a classic league each plays his line, with no formation (`S22.8`).
      shape: await Promise.all(
        [...lineup.starters, ...lineup.vacated].map(async (starter) => {
          const played = roleIn(starter, starter.role);
          return { position: (await lineOf(starter.playerCode)) ?? slotLabelOf(starter, played.key), role: played.name };
        }),
      ),
      matches: matches.map((match) => ({
        gameweek: match.gameweek,
        ...opponentOf(match),
        started: match.stats === null ? null : (match.stats[STARTS_STAT] ?? 0) > 0,
        minutes: match.minutes,
        points: match.points.map(({ position, total }) => ({ position, total })),
      })),
      // A match whose minutes haven't arrived counts as played: his record says he was on.
      missedInARow: await clubMatchesMissed(ctx, player.clubCode, new Set(matches.filter(({ minutes }) => minutes !== 0).map(({ fixtureCode }) => fixtureCode)), now),
      fixtures: (await nextFixtures(ctx, player.clubCode, now, clubs)).map((fixture) => ({ ...opponentOf(fixture), gameweek: fixture.gameweek })),
    };
    return { kind: "brief" as const, prompt: reportPrompt(facts, mode) };
  },
});

/** The gameweek whose lineup gives the manager's formation: the one a save at `now` goes to, as
 *  every other screen reads it, or the league's last played once its season is over. */
async function shapeGameweek(ctx: QueryCtx, league: Doc<"leagues">, now: number): Promise<number> {
  const next = await saveGameweekOf(ctx, league._id, now);
  return next.kind === "open" ? next.gameweek : lastPlayedGameweek(league, await seasonGameweekCount(ctx));
}

/** Writes the scout's report when his 24 hours are up (scheduled by scouts.ts's `send`): Claude
 *  writes it from `brief`, and it lands; or the player has left, and the scout comes back with none.
 *  Convex runs an action at most once, so each try first schedules the next (`startTry`): one whose
 *  job dies is tried again as a failed one is. */
export const write = internalAction({
  args: { scoutId: v.id("scouts") },
  returns: v.null(),
  handler: async (ctx, { scoutId }): Promise<null> => {
    await ctx.runMutation(internal.scouting.scoutReports.startTry, { scoutId });
    return tryWriting<string | null>(
      `Scout ${scoutId}'s report`,
      async () => {
        const facts = await ctx.runQuery(internal.scouting.scoutReports.brief, { scoutId, now: Date.now() });
        if (facts === null) return null;
        return { written: facts.kind === "gone" ? null : await writeWithClaude({ system: REPORT_SYSTEM, prompt: facts.prompt, maxTokens: REPORT_MAX_TOKENS }) };
      },
      (text) => ctx.runMutation(internal.scouting.scoutReports.comeBack, { scoutId, text }),
      (failure) => ctx.runMutation(internal.scouting.scoutReports.failed, { scoutId, failure }),
    );
  },
});

/** Counts the try about to start and schedules the next CLAUDE_RETRY_MS later, up to
 *  CLAUDE_TRIES_MOST. Nothing for a scout already back. */
export const startTry = internalMutation({
  args: { scoutId: v.id("scouts") },
  returns: v.null(),
  handler: async (ctx, { scoutId }) => {
    const scout = await ctx.db.get("scouts", scoutId);
    if (scout === null || scout.state !== "out") return null;
    const { failedTries, again } = failedTry(scout);
    await ctx.db.patch("scouts", scoutId, { failedTries });
    if (again) await ctx.scheduler.runAfter(CLAUDE_RETRY_MS, internal.scouting.scoutReports.write, { scoutId });
    return null;
  },
});

/** The scout comes back, free again: with his report, or, with none (`text` null), because the
 *  player has left the Premier League. Mail tells the team's manager. Nothing for a scout already
 *  back. */
export const comeBack = internalMutation({
  args: { scoutId: v.id("scouts"), text: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, { scoutId, text }) => {
    const scout = await ctx.db.get("scouts", scoutId);
    if (scout === null || scout.state !== "out") return null;
    const playerName = await scoutedName(ctx, scout);
    if (text === null) {
      await ctx.db.patch("scouts", scoutId, { state: "playerLeft" });
      await tellManager(ctx, scout, playerLeftLetter(playerName));
      return null;
    }
    const writtenAt = Date.now();
    await ctx.db.patch("scouts", scoutId, { state: "reported", report: { text, writtenAt } });
    // The letter names the report by when it was written, which no other of the team's has.
    await tellManager(ctx, scout, reportInLetter(playerName), { to: "report", writtenAt });
    return null;
  },
});

/** Keeps a failed write on the scout's row. After the last try he comes back with no report. */
export const failed = internalMutation({
  args: { scoutId: v.id("scouts"), failure: v.string() },
  returns: v.null(),
  handler: async (ctx, { scoutId, failure }) => {
    const scout = await ctx.db.get("scouts", scoutId);
    if (scout === null || scout.state !== "out") return null;
    await ctx.db.patch("scouts", scoutId, { lastFailure: failure });
    if ((scout.failedTries ?? 0) >= CLAUDE_TRIES_MOST) await backWithNoReport(ctx, scout);
    return null;
  },
});

/** The day of tries is up (scheduled by scouts.ts's `send`): a scout still out, as a try's job
 *  died, comes back with no report. Nothing for a scout already back. */
export const giveUp = internalMutation({
  args: { scoutId: v.id("scouts") },
  returns: v.null(),
  handler: async (ctx, { scoutId }) => {
    const scout = await ctx.db.get("scouts", scoutId);
    if (scout !== null && scout.state === "out") await backWithNoReport(ctx, scout);
    return null;
  },
});

/** The scout comes back free with no report, and Mail tells the manager (Craig, 12 Nov 2026, on
 *  #1437: "Retry a day, then tell him"). */
async function backWithNoReport(ctx: MutationCtx, scout: Doc<"scouts">): Promise<void> {
  await ctx.db.patch("scouts", scout._id, { state: "notFiled" });
  await tellManager(ctx, scout, notFiledLetter(await scoutedName(ctx, scout)));
}

/** The scouted player's name for a letter, or his code once the football data no longer holds him. */
async function scoutedName(ctx: QueryCtx, scout: Doc<"scouts">): Promise<string> {
  return (await playerByCode(ctx, scout.playerCode))?.name ?? `player ${scout.playerCode}`;
}

/** Files the letter to the team's manager alone: no other team can tell whom it scouts. A team
 *  with no manager gets none. It links to `link`, else to Scouting (`kindLink`). */
async function tellManager(ctx: MutationCtx, scout: Doc<"scouts">, letter: Words, link?: LetterLink): Promise<void> {
  const league = await ctx.db.get("leagues", scout.leagueId);
  const team = await ctx.db.get("teams", scout.teamId);
  if (league === null || team === null) throw new Error(`Scout ${scout._id}'s league or team doesn't exist`);
  if (team.managerEmail === undefined) return;
  await fileLetter(ctx, league, "scout", [team.managerEmail], letter, { link });
}
