import { v, type Infer } from "convex/values";
import { chipReadsNow } from "../shared/bookings";
import { chipFlagFrom, chipFlagOf, chipFlagShape, UNFLAGGED } from "../shared/playerAvailability";
import { query } from "../_generated/server";
import { leaguePositions, SQUAD_GROUPS, squadGroupOf, type SquadGroup } from "../positions/positionTables";
import { cardLinesIn } from "../positions/playerLines";
import { positionListFrom } from "../positions/playerPositions";
import { howPositionsCount } from "../positions/positionSettings";
import { leaguePosition } from "../schema";
import { memberOf } from "../shared/leagueAccess";
import { currentPlayersAt, findClubById, isCurrent } from "../football/clubs/players";
import { MINUTES_STAT, STARTS_STAT } from "../stats/matchRecords";
import { newestSeasonWithTotals } from "../stats/seasonStats";
import { FORM_GAMEWEEKS } from "../squads/squadLimits";
import { gameweeksPointsIn } from "./period";
import { bySquadOrder } from "./clubSquadOrder";
import { onWaiversIn, ownerTeamsIn } from "./playersList";
import { currentScoutingPlayersAt, type ScoutingPlayer } from "./scoutingPlayers";
import { pointsPositions } from "../stats/seasonPoints";
import { shownSeasonPoints } from "./shownSeasonPoints";

// A club page's Squad tab and its header's top three scorers (#1937; spec/18, Club pages, `S18.7`,
// `S18.8`, `S18.10`), in the league's own numbers, Scouting's reads (playersList.ts) reused: the
// club's current players, each with his positions, who holds him in the league, his season points
// as his card and Scouting show them (shownSeasonPoints.ts), his points in each of the last five
// finished Premier League gameweeks, the same five for every row, as Scouting's last 4 or 6 are
// (period.ts), and his season's starts and minutes. Before the season's first match, the points,
// the five gameweeks and the starts and minutes are all last season's, so a row agrees with itself
// (Craig, 12 Nov 2026). The doubt chip is the screen's greyed placeholder for a man out or doubtful, as
// My Team's is, so a row carries his availability (spec/06).

/** How many of the club's scorers the header names (`S18.7`). */
const TOP_SCORERS = 3;

const squadGroup = v.union(...Object.keys(SQUAD_GROUPS).map((group) => v.literal(group as SquadGroup)));

const squadPlayer = v.object({
  playerId: v.number(),
  name: v.string(),
  fullName: v.string(),
  positions: v.array(leaguePosition),
  /** His group (SQUAD_GROUPS), or null with no position yet. */
  group: v.union(squadGroup, v.null()),
  /** The team in this league that owns him, or null for nobody's. */
  ownerTeamName: v.union(v.string(), v.null()),
  /** The same team, for his row's link to it. */
  ownerTeamId: v.union(v.id("teams"), v.null()),
  /** Whether that team is the viewer's own, whose men the tab lights. */
  mine: v.boolean(),
  /** He is on the league's waivers: the row says Waivers, not Free agent. */
  onWaivers: v.boolean(),
  /** His season points as his card adds them up in this league, null ("—") with none priced. */
  seasonPoints: v.union(v.number(), v.null()),
  /** His points in each of `gameweeks`, in their order, null ("—") in one he didn't play. */
  lastGameweeks: v.array(v.union(v.number(), v.null())),
  starts: v.number(),
  minutes: v.number(),
  /** Whether he can play, and why not, and whether he has no game. */
  ...chipFlagShape.fields,
});
export type SquadPlayer = Infer<typeof squadPlayer>;

const topScorer = v.object({ playerId: v.number(), name: v.string(), seasonPoints: v.number() });
export type TopScorer = Infer<typeof topScorer>;

const clubSquad = v.object({
  /** The last five finished gameweeks, oldest first: fewer while fewer have finished. */
  gameweeks: v.array(v.number()),
  /** The season the points are from while they are last season's, by the year it starts; null
   *  while they are this season's (shownSeasonPoints.ts). */
  pointsSeason: v.union(v.number(), v.null()),
  /** Every current player, in the tab's order (clubSquadOrder.ts). */
  players: v.array(squadPlayer),
  /** The club's top scorers, most points first, at most TOP_SCORERS. */
  topScorers: v.array(topScorer),
});
export type ClubSquad = Infer<typeof clubSquad>;

/** The club's Squad tab in the league, or null while the football sync holds no club with
 *  `clubId` in the Premier League now. Anyone not in the league is refused. */
export const ofClub = query({
  args: { leagueId: v.id("leagues"), clubId: v.number() },
  returns: v.union(clubSquad, v.null()),
  handler: async (ctx, { leagueId, clubId }): Promise<ClubSquad | null> => {
    const { team: viewerTeam } = await memberOf(ctx, leagueId);
    const club = await findClubById(ctx, clubId);
    if (club === null || !isCurrent(club)) return null;
    const players = await currentScoutingPlayersAt(ctx, clubId);
    const chipReads = await chipReadsNow(ctx);
    const flags = new Map(await Promise.all((await currentPlayersAt(ctx, clubId)).map(async (player) => [player.playerId, await chipFlagOf(ctx, player, chipReads)] as const)));
    const codes = players.map(({ playerId }) => playerId);
    const ownerOf = await ownerTeamsIn(ctx, leagueId);
    const onWaiversOf = await onWaiversIn(ctx, leagueId, ownerOf);
    const how = await howPositionsCount(ctx, leagueId);
    const { lastSeason, pointsOf } = await shownSeasonPoints(ctx, leagueId, codes);
    const season = await newestSeasonWithTotals(ctx);
    const { gameweeks, pointsIn } = await gameweeksPointsIn(ctx, leagueId, FORM_GAMEWEEKS);

    const lineOf = await cardLinesIn(ctx, leagueId);
    const rowOf = async (player: ScoutingPlayer): Promise<SquadPlayer> => {
      const positions = positionListFrom(player.positions, how);
      const pricedAt = pointsPositions(positions, player.positions.starts);
      const line = await lineOf(player.playerId);
      const shown = leaguePositions(positions, line);
      const totals = player.totals?.season === season ? player.totals.stats : {};
      const owner = ownerOf.get(player.playerId);
      return {
        playerId: player.playerId,
        name: player.name,
        fullName: player.fullName,
        positions: shown,
        group: squadGroupOf(shown),
        ownerTeamName: owner?.name ?? null,
        ownerTeamId: owner?._id ?? null,
        mine: owner !== undefined && owner._id === viewerTeam?._id,
        onWaivers: onWaiversOf(player.playerId) !== null,
        seasonPoints: pointsOf(player.playerId, pricedAt, line),
        lastGameweeks: pointsIn.map((of) => of(player.playerId, pricedAt, line)),
        starts: totals[STARTS_STAT] ?? 0,
        minutes: totals[MINUTES_STAT] ?? 0,
        ...(flags.get(player.playerId) ?? chipFlagFrom({ availability: UNFLAGGED, availabilityReason: null, sidelineKind: null }, clubId, chipReads.clubsPlaying, null)),
      };
    };
    const appearancesOf = new Map(players.map((player) => [player.playerId, player.totals?.season === season ? (player.totals.stats.appearances ?? 0) : 0]));
    const rows = await Promise.all(players.map(rowOf));
    return {
      gameweeks,
      pointsSeason: lastSeason,
      players: rows.toSorted(bySquadOrder),
      topScorers: topScorersOf(rows, (code) => appearancesOf.get(code) ?? 0),
    };
  },
});

/** The TOP_SCORERS players with the most season points, a tie going to points per game (Craig, 12
 *  Nov 2026), then to the name, so the order never wavers; a player with none ("—") is left out. */
export function topScorersOf(rows: readonly SquadPlayer[], appearancesOf: (code: number) => number): TopScorer[] {
  const perGame = (row: SquadPlayer & { seasonPoints: number }) => {
    const appearances = appearancesOf(row.playerId);
    return appearances === 0 ? 0 : row.seasonPoints / appearances;
  };
  return rows
    .filter((row): row is SquadPlayer & { seasonPoints: number } => row.seasonPoints !== null)
    .toSorted((one, other) => other.seasonPoints - one.seasonPoints || perGame(other) - perGame(one) || one.name.localeCompare(other.name))
    .slice(0, TOP_SCORERS)
    .map(({ playerId, name, seasonPoints }) => ({ playerId, name, seasonPoints }));
}
