import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { lineupInGameweek } from "../lineup/lineups";
import { namedMan } from "../matchup/matchupShape";
import { byPitchOrder, heldCell } from "../lineup/pitch";
import { markOf } from "../lineup/tactics";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import type { SeasonRules } from "../rules/rulesHistory";
import { scoreOf, scoreOnly } from "../football/matchScores";
import { clubRecord, scoreRead } from "../schema";
import { byKickoff, gameweekFixtures } from "../shared/fixtures";
import { clubsByCode, playerByCode } from "../shared/players";
import { heldOrNot, squadOf } from "../squads/squadPlace";
import { claimsOf } from "../waivers/waiverClaims";
import { homeRunTimesOf, runTimes } from "../waivers/waiverClock";

// League home's panels on the reader's own team (#1976; Craig, 13 Nov 2026, on #1976): the deadline
// strip's Your lineup and Claims close, Your squad news, and the Premier League's gameweek with his
// players and his opponent's. Your squad news is each player FPL gives a note, word for word; Your
// lineup flags a starter by his availability, as the auto team and the deadline letter judge him.

/** A player FPL gives a news note. */
const flaggedPlayer = v.object({
  playerCode: v.number(),
  name: v.string(),
  /** FPL's note, word for word. */
  news: v.string(),
  /** FPL's chance he plays next round, in percent; null while it gives none. */
  chanceOfPlaying: v.union(v.number(), v.null()),
});
export type FlaggedPlayer = Infer<typeof flaggedPlayer>;

/** A starter who is out or doubtful (S12.9), which Mail's Needs you lists too (S16.7). */
export const flaggedStarter = v.object({
  playerCode: v.number(),
  name: v.string(),
  availability: v.union(v.literal("out"), v.literal("doubtful")),
  /** His club's first kickoff this gameweek: null while it has none dated. From it on, Your lineup
   *  leaves him out (homeAt.ts's `flaggedStartersAt`). */
  kickoff: v.union(v.number(), v.null()),
});
export type FlaggedStarter = Infer<typeof flaggedStarter>;

const premierLeagueMatch = v.object({
  fixtureCode: v.number(),
  kickoff: v.union(v.number(), v.null()),
  home: clubRecord,
  away: clubRecord,
  /** The reader's squad's players in it, and his opponents' this gameweek, each name opening his
   *  player card on it (`S12.37`). */
  you: v.array(namedMan),
  them: v.array(namedMan),
  /** Its newest score, with the clock or full time (S12.23); null until a feed has read one. */
  score: v.union(scoreRead.omit("fixtureCode"), v.null()),
});

export const yourGameweek = v.object({
  /** His squad's players with a note, in the order they joined it. */
  squadNews: v.array(flaggedPlayer),
  /** His lineup in this gameweek: null with no gameweek; `set` false while he has none saved, else
   *  its flagged starters in the pitch's order. */
  lineup: v.union(v.null(), v.object({ set: v.boolean(), flagged: v.array(flaggedStarter) })),
  /** The league's waiver run times in force, those a change brings in later, the deadlines that
   *  bring them in, the gameweeks under way and the last run, which the screen finds the next run of at its minute
   *  (runsAhead.ts's `firstRunsAt`). */
  waiverRuns: runTimes.fields.runs,
  laterWaiverRuns: runTimes.fields.laterRuns,
  deadlines: runTimes.fields.gameweeks,
  underWay: runTimes.fields.underWay,
  waiversRanAt: runTimes.fields.ranAt,
  delayedWaiverRun: runTimes.fields.delayedRun,
  /** His claims waiting on a run. */
  claims: v.number(),
  /** This gameweek's matches with one of his players or his opponent's, by kickoff; none with no
   *  gameweek. */
  premierLeague: v.array(premierLeagueMatch),
});
export type YourGameweek = Infer<typeof yourGameweek>;

type HeldPlayer = Doc<"players">;
/** This gameweek, and the teams `team` meets in it (a league average, a bye or total points is none). */
export type ThisGameweek = { gameweek: number; opponents: readonly Id<"teams">[] };
const newsOf = (player: HeldPlayer): FlaggedPlayer[] =>
  player.news ? [{ playerCode: player.code, name: player.name, news: player.news, chanceOfPlaying: player.chanceOfPlaying ?? null }] : [];

async function heldSquad(ctx: QueryCtx, teamId: Id<"teams">): Promise<HeldPlayer[]> {
  return (await heldOrNot(ctx, await squadOf(ctx, teamId))).held.map(({ player }) => player);
}

/** League home's panels on `team`, in `current`, this gameweek, when there is one, with the league's
 *  `season` rules and `deadlines` read. */
export async function yourGameweekOf(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  team: Doc<"teams">,
  current: ThisGameweek | undefined,
  season: SeasonRules,
  deadlines: LeagueDeadlines,
): Promise<YourGameweek> {
  const squad = await heldSquad(ctx, team._id);
  const { runs, laterRuns, gameweeks, underWay, ranAt, delayedRun } = await homeRunTimesOf(ctx, leagueId, season, deadlines);
  return {
    squadNews: squad.flatMap(newsOf),
    lineup: current === undefined ? null : await lineupOf(ctx, leagueId, team._id, current.gameweek, squad),
    waiverRuns: runs,
    laterWaiverRuns: laterRuns,
    deadlines: gameweeks,
    underWay,
    waiversRanAt: ranAt,
    delayedWaiverRun: delayedRun,
    claims: (await claimsOf(ctx, leagueId, team._id)).length,
    premierLeague: current === undefined ? [] : await premierLeagueOf(ctx, current, squad),
  };
}

/** Each club's soonest match among `matches` by its kickoff, a postponed one left out. */
function clubsKickoffs(matches: readonly Doc<"fixtures">[]): Map<number, number> {
  const soonest = new Map<number, number>();
  for (const { homeClubCode, awayClubCode, kickoff } of byKickoff(matches)) {
    if (kickoff === null) continue;
    for (const club of [homeClubCode, awayClubCode]) if (!soonest.has(club)) soonest.set(club, kickoff);
  }
  return soonest;
}

/** The team's lineup in `gameweek`, with its flagged starters. `squad` is the players the caller has
 *  already read: a starter not among them is read here. */
export async function lineupOf(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, gameweek: number, squad: readonly HeldPlayer[] = []) {
  const lineup = await lineupInGameweek(ctx, leagueId, teamId, gameweek);
  if (lineup.fromGameweek === null) return { set: false, flagged: [] };
  const byCode = new Map(squad.map((player) => [player.code, player]));
  const starters = lineup.starters.toSorted((one, other) => byPitchOrder(heldCell(one), heldCell(other)));
  // A begun gameweek's lineup is its squad at the deadline, so a starter who has left since still
  // starts and is read on his own; one the football sync doesn't hold has no availability to flag.
  const players = await Promise.all(starters.map(({ playerCode }) => byCode.get(playerCode) ?? playerByCode(ctx, playerCode)));
  const kickoffs = clubsKickoffs(await gameweekFixtures(ctx, gameweek, "league home's Your lineup would be cut short"));
  const flagged = await Promise.all(
    players.map(async (player): Promise<FlaggedStarter[]> => {
      const availability = await markOf(ctx, player);
      if (player === null || availability === null || availability === "available") return [];
      return [{ playerCode: player.code, name: player.name, availability, kickoff: kickoffs.get(player.clubCode) ?? null }];
    }),
  );
  return { set: true, flagged: flagged.flat() };
}

async function premierLeagueOf(ctx: QueryCtx, current: ThisGameweek, squad: readonly HeldPlayer[]) {
  const theirs = (await Promise.all(current.opponents.map((opponent) => heldSquad(ctx, opponent)))).flat();
  const clubs = clubsByCode(ctx);
  const playing = (players: readonly HeldPlayer[], fixture: Doc<"fixtures">) =>
    players.filter(({ clubCode }) => clubCode === fixture.homeClubCode || clubCode === fixture.awayClubCode).map(({ code, name }) => ({ playerCode: code, name }));
  const matches = byKickoff(await gameweekFixtures(ctx, current.gameweek, "league home's Premier League panel would be cut short"));
  const shown = matches.map((fixture) => ({ fixture, you: playing(squad, fixture), them: playing(theirs, fixture) })).filter(({ you, them }) => you.length > 0 || them.length > 0);
  return Promise.all(
    shown.map(async ({ fixture, you, them }) => {
      const held = await scoreOf(ctx, fixture.code);
      return {
        fixtureCode: fixture.code,
        kickoff: fixture.kickoff,
        home: await clubs(fixture.homeClubCode),
        away: await clubs(fixture.awayClubCode),
        you,
        them,
        score: held === null ? null : scoreOnly(held),
      };
    }),
  );
}
