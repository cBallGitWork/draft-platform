import { LINE_CELL } from "../lineup/pitch";
import { isEmptySlot } from "../lineup/emptySlots";
import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { query, type QueryCtx } from "../_generated/server";
import { leagueDeadlineOf } from "../gameweeks/leagueDeadlines";
import { gameModeOf, type GameMode } from "../rules/gameMode";
import type { SeasonRules } from "../rules/rulesHistory";
import { leagueLabel, logFailure } from "../shared/errors";
import { teamsOf } from "../shared/leagueAccess";
import { begunGameweeks, liveScoresIn, liveTeamScores, tableGameweek, type GameweekTeams, type TeamScores } from "../gameweekScorer/gameweekScores";
import { scheduleOf } from "../table/playedFixtures";
import type { HeldMatch } from "../gameweekScorer/heldMatches";
import { leagueReads, type TeamInGameweek } from "../gameweekScorer/teamGameweek";
import { LEAGUE_AVERAGE, type GameweekFixtures } from "../table/roundRobin";
import { teamsInGameweek } from "../table/standings";
import { averageScore, BYE, FIRST_GAME, gamesOf, type Against } from "../table/teamGames";
import type { SlotPoints } from "../scoring/teamPoints";
import { scoredUnderName } from "../scoring/scoredUnder";
import { leagueVersionByGameweek } from "../scoring/siteVersions";
import { statColumnOf } from "../scoring/categories";
import { MINUTES_STAT } from "../stats/matchRecords";
import { matchupTeam } from "./matchupGameweek";
import { heldMatchup, type HeldGame, type HeldTeamsCommentary, type MatchBreakdown, type MatchupBenchSlot, type MatchupSide, type MatchupSlot, type MatchupStarter } from "./matchupShape";
import { commentaryReads, readCommentary, type CommentaryReads } from "./readCommentary";
import { breakdownOf, placeOf, pricedRole, shirtOf, statusOf } from "./slotParts";
import { findClubByCode, wholeNameOf } from "../football/clubs/players";
import { readOnce } from "../shared/readOnce";
import { numberNow } from "../shared/shirtNumber";
import { wasAwayIn } from "../lineup/awayGameweeks";
import { managerNameOf } from "../shared/displayNames";
import { lineupPointsDelayed } from "../stats/livePrints";

// One head-to-head in one gameweek (#34; spec/10, The matchup, as a live match; spec/14, On
// screen): both lineups slot by slot, each player's points and whether his match is yet to come,
// on with its minute, or over, the auto-subs, the bench greyed, and the totals, provisional until
// final. Scored by the table's own scorer (gameweekScores.ts), so the matchup and the table never
// disagree.
//
// Lineups show only once the gameweek has begun, at the league's deadline: then both sides'
// starters, each in his role, the bench in order, each sub who came on in his, and the formation:
// the preset the lineup stands in, until its manager edits it off one (spec/10; #878), when it is
// null, as what such a shape is called waits on Craig.
// Before it nobody sees another team's lineup, the commissioner and the admin included:
// "they just get to view what the managers see" (Craig, 31 Oct 2026; #392, #799). A manager's own
// is on My team. The commentary is every line of the matches either lineup's men play in, each
// priced for them (vidiprinter.ts, #44).

type TeamId = Id<"teams">;
type Opponent = Exclude<Against<TeamId>, { kind: typeof BYE }>;

/** One team's head-to-head in a gameweek.
 *  The team is the caller's own unless one is named; the gameweek is the one asked, or the screen's
 *  `thisGameweekAt` of matchupGameweek.ts's `gameweeksOf`, and null when that is; the game, in a league playing more
 *  than one a gameweek, is its number among the team's that gameweek as drawn, the first unless one
 *  is named or when the one named isn't drawn (#521). It takes no minute, so it is read again only
 *  when its data changes (#1550): its commentary's delay is a moment (commentaryAt.ts). */
export const ofTeam = query({
  args: {
    leagueId: v.id("leagues"),
    teamId: v.optional(v.id("teams")),
    gameweek: v.union(v.number(), v.null()),
    game: v.optional(v.number()),
  },
  returns: heldMatchup,
  handler: async (ctx, { leagueId, teamId, gameweek, game: askedGame }) => {
    const opened = await matchupTeam(ctx, leagueId, teamId);
    if (opened.kind !== "team") return { kind: opened.kind };
    const { league, season, team } = opened;

    const schedule = await scheduleOf(ctx, league, season);
    const games = gamesOf(schedule, team._id);
    const deadlineIn = await leagueDeadlineOf(ctx, leagueId);
    const heading = {
      kind: "headToHead" as const,
      teamId: team._id,
      teamName: team.name,
      colours: team.colours ?? [],
      gameweeks: [...new Set(games.map((each) => each.gameweek))],
      mode: gameModeOf(gameweek === null ? season.latest : season.inGameweek(gameweek)),
    };
    if (gameweek === null) return { ...heading, gameweek, deadline: null, gameNumber: FIRST_GAME, games: [], game: { kind: "none" as const } };
    // The team's games in the gameweek, shown one at a time with a switch between them: the
    // stepper steps gameweeks, the switch games (Craig, 6 Nov 2026, #521).
    const inGameweek = games.filter((each) => each.gameweek === gameweek).map(({ against }) => against);
    const gameNumber = askedGame !== undefined && askedGame >= FIRST_GAME && askedGame <= inGameweek.length ? askedGame : FIRST_GAME;
    const drawn = schedule.find((each) => each.gameweek === gameweek);
    const teams = await teamsOf(ctx, league._id);
    const nameOf = nameIn(teams, gameweek);
    return {
      ...heading,
      gameweek,
      deadline: deadlineIn(gameweek),
      gameNumber,
      games: inGameweek.map((against) => (against.kind === BYE ? { kind: BYE as typeof BYE } : opponentOf(against, nameOf))),
      game: await gameOf(ctx, league, season, team, teams, drawn, inGameweek.at(gameNumber - FIRST_GAME)),
    };
  },
});

/** The team's game in the gameweek `drawn`: scored once begun, with both lineups. */
async function gameOf(
  ctx: QueryCtx,
  league: Doc<"leagues">,
  season: SeasonRules,
  team: Doc<"teams">,
  teams: readonly Doc<"teams">[],
  drawn: GameweekFixtures<TeamId> | undefined,
  against: Against<TeamId> | undefined,
): Promise<HeldGame> {
  // A game is one of the gameweek's fixtures or byes, so there is one only where it is drawn.
  if (against === undefined || drawn === undefined) return { kind: "none" };
  const { gameweek } = drawn;
  if (against.kind === BYE) return { kind: BYE };
  const opponent = fixtureOpponentOf(against, fixtureTeamIn(teams, gameweek));
  const begun = await begunGameweeks(ctx, league);
  if (!begun.includes(gameweek)) return { kind: "notBegun", opponent };
  try {
    const teamIds = teams.map((each) => each._id);
    const versionIn = await leagueVersionByGameweek(ctx, league._id);
    const sides = against.kind === "team" ? [team._id, against.team] : [team._id];
    // While a match is on, the average is the live row's, so only the sides are worked out (#2007).
    const live = await liveScoresIn(ctx, league._id, gameweek, teamIds);
    const averaged = live?.teams.kind === "scored" ? liveTeamScores(live.teams.scores) : null;
    const inGameweek = await tableGameweek(ctx, await leagueReads(ctx, league, season, (each) => versionIn(each).set), gameweek, averaged === null ? teamIds : sides);
    const mode = gameModeOf(season.inGameweek(gameweek));
    const scorer = new SideScorer(ctx, league._id, inGameweek, teamsInGameweek(drawn), gameweek, teams, averaged, mode, begun.at(-1) !== gameweek);
    return {
      kind: "scored",
      team: await scorer.team(team),
      opponent: await scorer.opponent(against),
      commentary: await scorer.commentary(sides, `${leagueLabel(league)} can't read ${team.name}'s commentary in gameweek ${gameweek}`),
      pointsDelayed: await lineupPointsDelayed(ctx, inGameweek, sides),
      version: scoredUnderName(mode.classic, versionIn(gameweek).name),
      stats: inGameweek.set.rules.filter(({ stat }) => stat !== MINUTES_STAT).map(({ stat }) => statColumnOf(stat, inGameweek.set.ownStats)),
    };
  } catch (error) {
    const reason = logFailure(`${leagueLabel(league)} can't score ${team.name}'s matchup in gameweek ${gameweek}`, error);
    return { kind: "unscored", opponent, reason };
  }
}

/** A team `gameweek`'s fixtures name; one not in the league is a bug, so it throws. */
const fixtureTeamIn = (teams: readonly Doc<"teams">[], gameweek: number) => (teamId: TeamId) => {
  const named = teams.find((each) => each._id === teamId);
  if (named === undefined) throw new Error(`gameweek ${gameweek}'s fixtures name team ${teamId}, which isn't in the league`);
  return named;
};

/** A team's name, for a team `gameweek`'s fixtures name. */
const nameIn = (teams: readonly Doc<"teams">[], gameweek: number) => (teamId: TeamId) => fixtureTeamIn(teams, gameweek)(teamId).name;

/** Who a game is against: another team, by name, or the league's average. */
const opponentOf = (against: Opponent, nameOf: (teamId: TeamId) => string) =>
  against.kind === "team" ? { kind: "team" as const, teamName: nameOf(against.team) } : { kind: LEAGUE_AVERAGE as typeof LEAGUE_AVERAGE };

/** Who a game not yet scored is against: a team with its colours (S12.27) and its id, which
 *  its name opens (S12.68); or the league's average. */
const fixtureOpponentOf = (against: Opponent, teamOf: (teamId: TeamId) => Doc<"teams">) => {
  if (against.kind !== "team") return { kind: LEAGUE_AVERAGE as typeof LEAGUE_AVERAGE };
  const { _id, name, colours } = teamOf(against.team);
  return { kind: "team" as const, teamId: _id, teamName: name, colours: colours ?? [] };
};

/** Each side of the matchup, from the table's scorer: each slot worked out, and each total the
 *  table's, its saved final total where the table reads one. A stored total is final, so should the
 *  data behind a slot change after storing (a position corrected, say), the slots may no longer add
 *  up to it; and a gameweek whose slots can't be worked out is unscored here even while the table
 *  shows its stored totals. */
class SideScorer {
  /** Each man's name (words saying so for one the football sync lacks; #810, #323), each score, read once. */
  private readonly reads: CommentaryReads;
  private readonly name: CommentaryReads["name"];
  private readonly score: CommentaryReads["score"];
  /** Each club, read once, so a breakdown names its matches. */
  private readonly club: (code: number) => Promise<Doc<"clubs"> | null>;

  constructor(
    private readonly ctx: QueryCtx,
    private readonly leagueId: Id<"leagues">,
    private readonly inGameweek: GameweekTeams,
    /** The teams the league's average is over: the gameweek's own (standings.ts's teamsInGameweek). */
    private readonly averaged: readonly TeamId[],
    private readonly gameweek: number,
    private readonly teams: readonly Doc<"teams">[],
    /** Every team's points from the live row, for the average; null to work them out. */
    private readonly liveTotals: TeamScores | null,
    /** What the league played in the gameweek: a classic one shows lines, and no roles or formation. */
    private readonly mode: GameMode,
    /** Whether a later gameweek has begun. */
    private readonly laterBegun: boolean,
  ) {
    this.reads = commentaryReads(ctx);
    this.name = this.reads.name;
    this.score = this.reads.score;
    this.club = readOnce((code: number) => findClubByCode(ctx, code));
  }

  async team(team: Doc<"teams">): Promise<MatchupSide> {
    const teamId = team._id;
    const scored = await this.inGameweek.slotsOf(teamId);
    const { points, provisional } = await this.inGameweek.pointsOf(teamId);
    const starterOf = (slotPoints: SlotPoints) => this.starter(slotPoints, scored, teamId);
    const benchOf = (slotPoints: SlotPoints) => this.benchSlot(slotPoints, scored, teamId);
    return {
      kind: "team",
      teamId,
      teamName: team.name,
      managerName: await managerNameOf(this.ctx, team),
      colours: team.colours ?? [],
      points,
      provisional,
      overridden: this.inGameweek.overridden(teamId),
      autoTeam: await wasAwayIn(this.ctx, this.leagueId, teamId, this.gameweek),
      lineup: { starters: await Promise.all(scored.team.starters.map(starterOf)), bench: await Promise.all(scored.team.bench.map(benchOf)) },
      formation: this.mode.classic ? null : scored.formation,
      runs: [...(this.inGameweek.set.runs ?? [])],
    };
  }

  async opponent(against: Opponent): Promise<MatchupSide> {
    if (against.kind === "team") return this.team(fixtureTeamIn(this.teams, this.gameweek)(against.team));
    // The average of the gameweek's teams' points, as the table counts it.
    const { liveTotals } = this;
    const every = await Promise.all(this.averaged.map((teamId) => liveTotals?.get(teamId) ?? this.inGameweek.pointsOf(teamId)));
    const sides = new Map(this.averaged.map((teamId, index) => [teamId, every[index]]));
    return { kind: LEAGUE_AVERAGE, ...averageScore(this.averaged, sides, this.gameweek) };
  }

  /** The commentary of every match the sides' men play in, priced for them. One that can't be read
   *  is logged and says why, while the scores still show. Held: its delay a moment (commentaryAt.ts). */
  async commentary(teamIds: readonly TeamId[], failure: string): Promise<HeldTeamsCommentary> {
    try {
      const read = await readCommentary(this.ctx, this.inGameweek, teamIds, this.reads, { countingOnly: false });
      return { kind: "read", ...read };
    } catch (error) {
      return { kind: "unread", reason: logFailure(failure, error) };
    }
  }

  private async starter(slotPoints: SlotPoints, scored: TeamInGameweek, teamId: TeamId): Promise<MatchupStarter> {
    return { ...(await this.slot(slotPoints, scored, teamId)), role: this.roleOf(slotPoints), place: placeOf(slotPoints) };
  }

  /** The role he is priced in; none where the league scores none (spec/22 `S22.8`). */
  private roleOf(slotPoints: SlotPoints): MatchupStarter["role"] {
    return this.mode.scoresRoles ? pricedRole(slotPoints) : null;
  }

  /** A bench player has a role and a place only once he has come on: until then he plays none,
   *  though the scorer prices his greyed points at his bench cell's first. */
  private async benchSlot(slotPoints: SlotPoints, scored: TeamInGameweek, teamId: TeamId): Promise<MatchupBenchSlot> {
    const cameOn = scored.autoSubs.substitutions.some((each) => each.on === slotPoints.playerCode);
    const position = scored.positionsOf.get(slotPoints.playerCode)?.[0] ?? null;
    return { ...(await this.slot(slotPoints, scored, teamId)), role: cameOn ? this.roleOf(slotPoints) : null, place: cameOn ? placeOf(slotPoints) : null, position };
  }

  private async slot(slotPoints: SlotPoints, { autoSubs, matchesOf, clubOf, numberOf, instructions }: TeamInGameweek, teamId: TeamId): Promise<MatchupSlot> {
    const { playerCode, cell, line, points, counts, provisional } = slotPoints;
    const wentOff = autoSubs.substitutions.find((each) => each.off === playerCode);
    const cameOn = autoSubs.substitutions.find((each) => each.on === playerCode);
    const autoSub =
      wentOff !== undefined
        ? { kind: "off" as const, playerCode: wentOff.on, playerName: await this.name(wentOff.on) }
        : cameOn !== undefined
          ? { kind: "on" as const, playerCode: cameOn.off, playerName: isEmptySlot({ playerCode: cameOn.off }) ? null : await this.name(cameOn.off) }
          : autoSubs.unfilled.includes(playerCode)
            ? { kind: "unreplaced" as const }
            : null;
    const breakdown = await this.breakdown(slotPoints, matchesOf.get(playerCode) ?? [], instructions);
    return {
      playerCode,
      name: await this.name(playerCode),
      ...wholeNameOf(await this.reads.player(playerCode)),
      area: line === undefined ? cell.area : LINE_CELL[line].area,
      ...(this.mode.classic && { line: line ?? null }),
      ...(await shirtOf(clubOf.get(playerCode) ?? null, await this.number(playerCode, numberOf, teamId), this.club)),
      points,
      counts,
      provisional,
      overridden: breakdown.some((match) => match.counted && match.override !== null),
      status: await statusOf(matchesOf.get(playerCode) ?? [], this.score),
      autoSub,
      breakdown,
    };
  }

  /** The number on his shirt: the one he wore at the deadline, never today's in a gameweek already
   *  played (spec/10 `S10.27`). While it is being played, one not kept yet is the one he wears now. */
  private async number(playerCode: number, numberOf: TeamInGameweek["numberOf"], teamId: TeamId): Promise<number | null> {
    const worn = numberOf.get(playerCode);
    if (worn !== undefined) return worn;
    const played = this.laterBegun || !(await this.inGameweek.pointsOf(teamId)).provisional;
    return played ? null : numberNow(this.ctx, this.leagueId, teamId, playerCode, await this.reads.player(playerCode));
  }

  private breakdown(slotPoints: SlotPoints, matches: readonly HeldMatch[], instructions: TeamInGameweek["instructions"]): Promise<MatchBreakdown[]> {
    return breakdownOf(this.ctx, this.leagueId, this.inGameweek.set, { club: this.club, score: this.score }, slotPoints, matches, instructions);
  }
}
