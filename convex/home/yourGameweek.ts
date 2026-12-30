import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { chipReadsNow } from "../shared/bookings";
import { chipFlagFrom, chipFlagShape, flagOf, playerFlagShape, type ChipReads, type PlayerFlag } from "../shared/playerAvailability";
import { lineupInGameweek, lineupsInGameweek } from "../lineup/lineups";
import { namedCodes } from "../lineup/lineup";
import { namedMan } from "../matchup/matchupShape";
import { byPitchOrder, heldCell } from "../lineup/pitch";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import type { SeasonRules } from "../rules/rulesHistory";
import { scoreOf, scoreOnly } from "../football/matches/matchScores";
import { clubRecord, scoreRead } from "../schema";
import { inNewsOrder } from "./squadNewsOrder";
import { byKickoff, clubsKickoffs } from "../football/matches/fixtures";
import { leagueFixtures } from "../gameweekScorer/heldMatches";
import { clubsByCode, hasLeft, playerByCode } from "../football/clubs/players";
import { heldOrNot, squadOf } from "../squads/squadPlace";
import { claimsOf } from "../waivers/claimRows";
import { homeRunTimesOf, runState, runTimes } from "../waivers/waiverClock";

// League home's panels on the reader's own team (#1976; Craig, 13 Nov 2026, on #1976): the deadline
// strip's Your lineup and Claims close, Your squad news, and the Premier League's gameweek with his
// players and his opponent's. Your squad news is each player out or doubtful, with the feed's reason
// where it sends one (S12.8), then each with no game (S12.61), and Your lineup each starter who is,
// by his availability, as the auto team and the deadline letter judge him.

/** A player who is out or doubtful. */
const flaggedPlayer = v.object({
  playerCode: v.number(),
  name: v.string(),
  availability: v.union(v.literal("out"), v.literal("doubtful")),
  availabilityReason: playerFlagShape.fields.availabilityReason,
});
type FlaggedPlayer = Infer<typeof flaggedPlayer>;

/** A line of Your squad news: a player out or doubtful, or one who can play with no game in the
 *  gameweek still to play (S12.61). `gone` for one who has left the Premier League (S12.4, #4502):
 *  out, with none of his old flag's reason, no game or bookings. */
const newsLine = v.object({ playerCode: v.number(), name: v.string(), gone: v.boolean(), ...chipFlagShape.fields });
type NewsLine = Infer<typeof newsLine>;

/** A starter who is out or doubtful (S12.9), which Mail's Needs you lists too (S16.7). */
export const flaggedStarter = flaggedPlayer.omit("availabilityReason").extend({
  /** His club's first kickoff this gameweek: null while it has none dated. From it on, Your lineup
   *  leaves him out (homeAt.ts's `flaggedStartersAt`). */
  kickoff: v.union(v.number(), v.null()),
});
export type FlaggedStarter = Infer<typeof flaggedStarter>;

/** A lineup in a `gameweek`, which the strip names where the first box counts down to another (S12.22,
 *  #4533): `set` false while he has none saved, else its flagged starters in the pitch's order, and
 *  the latest of its starters' clubs' first kickoffs in it, null where none has a match dated. */
const gameweekLineup = v.object({ gameweek: v.number(), set: v.boolean(), flagged: v.array(flaggedStarter), lastKickoff: v.union(v.number(), v.null()) });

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
  /** His squad's players out or doubtful, in the order they joined it, then those with no game, in
   *  the same order (S12.61). */
  squadNews: v.array(newsLine),
  /** His lineup in this gameweek, or the next once this one is played (homeAt.ts, #4347): null with
   *  no gameweek. */
  lineup: v.union(v.null(), gameweekLineup),
  /** The league's waiver run times in force, those a change brings in later, the deadlines that
   *  bring them in, and what else the screen judges the next run by at its minute (runsAhead.ts's
   *  `firstRunsAt`). */
  waiverRuns: runTimes.fields.runs,
  laterWaiverRuns: runTimes.fields.laterRuns,
  deadlines: runTimes.fields.gameweeks,
  runState,
  /** His claims waiting on a run. */
  claims: v.number(),
  /** This gameweek's matches with one of his players or his opponent's, by kickoff; none with no
   *  gameweek. */
  premierLeague: v.array(premierLeagueMatch),
});
export type YourGameweek = Infer<typeof yourGameweek>;

/** League home's panels as `ofLeague` sends them: with his lineup in the gameweek after this one,
 *  which the strip turns to once none of this one's starters is left to kick off (homeAt.ts,
 *  #4347), null with none after it. */
export const heldYourGameweek = yourGameweek.extend({ nextLineup: v.union(v.null(), gameweekLineup) });
export type HeldYourGameweek = Infer<typeof heldYourGameweek>;

type HeldPlayer = Doc<"players">;
/** A squad player with whether he can play. */
type SquadMan = { player: HeldPlayer; flag: PlayerFlag };
/** This gameweek, and the teams `team` meets in it (a league average, a bye or total points is none). */
export type ThisGameweek = { gameweek: number; opponents: readonly Id<"teams">[] };
/** The man as a list of the flagged holds him: none for one who is available. */
const flaggedOf = ({ player, flag: { availability, availabilityReason } }: SquadMan): FlaggedPlayer[] =>
  availability === "available" ? [] : [{ playerCode: player.code, name: player.name, availability, availabilityReason }];
/** A starter as his lineup's flags hold him: one who has left the Premier League is out (S12.4, #4402). */
const starterFlaggedOf = (man: SquadMan): FlaggedPlayer[] =>
  hasLeft(man.player) ? [{ playerCode: man.player.code, name: man.player.name, availability: "out", availabilityReason: null }] : flaggedOf(man);
/** His squad's news, in its order, each with his yellow card chip where he is one booking away
 *  (S05.60); `clubsPlaying` and `oneBookingAwayOf` come from `chipReadsNow`. */
async function squadNewsOf(squad: readonly SquadMan[], { clubsPlaying, oneBookingAwayOf }: ChipReads): Promise<NewsLine[]> {
  const lines = await Promise.all(
    squad.map(async ({ player, flag }) => ({
      playerCode: player.code,
      name: player.name,
      ...(hasLeft(player)
        ? { gone: true, availability: "out" as const, availabilityReason: null, sidelineKind: null, noGame: false, oneBookingAway: null }
        : { gone: false, ...chipFlagFrom(flag, player.clubCode, clubsPlaying, await oneBookingAwayOf(player)) }),
    })),
  );
  return inNewsOrder(lines);
}
const withFlag = async (ctx: QueryCtx, player: HeldPlayer): Promise<SquadMan> => ({ player, flag: await flagOf(ctx, player) });

async function heldSquad(ctx: QueryCtx, teamId: Id<"teams">): Promise<HeldPlayer[]> {
  return (await heldOrNot(ctx, await squadOf(ctx, teamId))).held.map(({ player }) => player);
}

/** League home's panels on `team`, in `current`, this gameweek, when there is one, and the gameweek
 *  `following` it, with the league's `season` rules and `deadlines` read. */
export async function yourGameweekOf(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  team: Doc<"teams">,
  current: ThisGameweek | undefined,
  following: number | undefined,
  season: SeasonRules,
  deadlines: LeagueDeadlines,
): Promise<HeldYourGameweek> {
  const squad = await Promise.all((await heldSquad(ctx, team._id)).map((player) => withFlag(ctx, player)));
  const { runs, laterRuns, gameweeks, ...state } = await homeRunTimesOf(ctx, leagueId, season, deadlines);
  return {
    squadNews: await squadNewsOf(squad, await chipReadsNow(ctx)),
    lineup: current === undefined ? null : await lineupOf(ctx, leagueId, team._id, current.gameweek, squad),
    nextLineup: following === undefined ? null : await lineupOf(ctx, leagueId, team._id, following, squad),
    waiverRuns: runs,
    laterWaiverRuns: laterRuns,
    deadlines: gameweeks,
    runState: state,
    claims: (await claimsOf(ctx, leagueId, team._id)).length,
    premierLeague: current === undefined ? [] : await premierLeagueOf(ctx, leagueId, team._id, current, squad.map(({ player }) => player)),
  };
}

/** The team's lineup in `gameweek`, with its flagged starters. `squad` is the players the caller has
 *  already read: a starter not among them is read here. */
export async function lineupOf(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, gameweek: number, squad: readonly SquadMan[] = []) {
  const lineup = await lineupInGameweek(ctx, leagueId, teamId, gameweek);
  if (lineup.fromGameweek === null) return { gameweek, set: false, flagged: [], lastKickoff: null };
  const byCode = new Map(squad.map((man) => [man.player.code, man]));
  const starters = lineup.starters.toSorted((one, other) => byPitchOrder(heldCell(one), heldCell(other)));
  // A begun gameweek's lineup is its squad at the deadline, so a starter who has left since still
  // starts and is read on his own; one the football sync doesn't hold has no availability to flag.
  const men = await Promise.all(
    starters.map(async ({ playerCode }) => {
      const inSquad = byCode.get(playerCode);
      if (inSquad !== undefined) return [inSquad];
      const gone = await playerByCode(ctx, playerCode);
      return gone === null ? [] : [await withFlag(ctx, gone)];
    }),
  );
  const kickoffs = clubsKickoffs(await (await leagueFixtures(ctx, leagueId))(gameweek));
  const flagged = men
    .flat()
    .flatMap((man) => starterFlaggedOf(man).map(({ playerCode, name, availability }): FlaggedStarter => ({ playerCode, name, availability, kickoff: kickoffs.get(man.player.clubCode) ?? null })));
  const starterKickoffs = men.flat().flatMap(({ player }) => kickoffs.get(player.clubCode) ?? []);
  return { gameweek, set: true, flagged, lastKickoff: starterKickoffs.length === 0 ? null : Math.max(...starterKickoffs) };
}

/** Each team's men in `gameweek`, starters and bench: its squad at the deadline once the gameweek
 *  has begun, as the match page names them (matchOwners.ts), else its squad now. `squad` is the
 *  players the caller has already read: a man not among them is read here, and one the football
 *  sync doesn't hold is left out. */
async function menInGameweek(ctx: QueryCtx, leagueId: Id<"leagues">, teamIds: readonly Id<"teams">[], gameweek: number, squad: readonly HeldPlayer[]) {
  const lineups = await lineupsInGameweek(ctx, leagueId, teamIds, gameweek);
  const byCode = new Map(squad.map((player) => [player.code, player]));
  const menOf = async (teamId: Id<"teams">) =>
    (await Promise.all(namedCodes(lineups.get(teamId)!).map(async (code) => byCode.get(code) ?? (await playerByCode(ctx, code))))).filter((player) => player !== null);
  return Promise.all(teamIds.map(menOf));
}

/** This gameweek's matches with one of `teamId`'s men or his opponents' in it (S12.12). */
async function premierLeagueOf(ctx: QueryCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, current: ThisGameweek, squadNow: readonly HeldPlayer[]) {
  const [squad, ...opponents] = await menInGameweek(ctx, leagueId, [teamId, ...current.opponents], current.gameweek, squadNow);
  const theirs = opponents.flat();
  const clubs = clubsByCode(ctx);
  const playing = (players: readonly HeldPlayer[], fixture: Doc<"fixtures">) =>
    players.filter(({ clubCode }) => clubCode === fixture.homeClubCode || clubCode === fixture.awayClubCode).map(({ code, name }) => ({ playerCode: code, name }));
  const matches = byKickoff(await (await leagueFixtures(ctx, leagueId))(current.gameweek));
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
