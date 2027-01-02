import { v, type Infer } from "convex/values";
import { query } from "../_generated/server";
import { teamColours } from "../shared/teamColours";
import { leaguePositions } from "../positions/positionTables";
import { cardLinesIn } from "../positions/playerLines";
import { positionsNow } from "../positions/playerPositions";
import { clubRecord, leaguePosition } from "../schema";
import { memberOf, teamIn } from "../shared/leagueAccess";
import { clubsById, hasLeft } from "../football/clubs/players";
import { heldOrNot, squadOf } from "./squadPlace";
import { pointsPositionsOf } from "../stats/seasonPoints";
import { squadSeasonPointsIn } from "../stats/squadSeasonPoints";
import { awardsOfTeam } from "../table/awards";
import { bySquadOrder, nextFixture, nextFixturesOf } from "./teamSquad";

// Another team's squad, read-only, opened from its name on a player's card (Craig, 9 Nov 2026,
// #1027: "a read-only page of that team, its Squad table (players, positions, club, season
// points), with nothing changeable and no tactics shown"); and the team a commissioner has picked
// on Squads, with each player's next match (docs/design/approved/commissioner-squads).

/** How many of his club's next matches a row holds when asked for an hour: the picture's Next. */
const NEXT_SHOWN = 1;

const otherSquadRow = v.object({
  playerId: v.number(),
  name: v.string(),
  fullName: v.string(),
  positions: v.array(leaguePosition),
  club: clubRecord,
  /** Left the Premier League: he stays on the team until released. */
  gone: v.boolean(),
  /** His season points, as the Squad tab, his card and Scouting add them up (seasonPoints.ts), or
   *  null ("—") while none of his matches has been priced. */
  seasonPoints: v.union(v.number(), v.null()),
  /** His club's next match at any minute of the hour asked for, soonest first (nextFixturesOf):
   *  the screen keeps its minute's. None once he has left; left out when no hour is asked for. */
  nextFixtures: v.optional(v.array(nextFixture)),
});

/** `colours`: its colours, first to third (spec/12 S12.32), none while it holds none; `awards`:
 *  the months it was Manager of the Month in, as "2026-10", oldest first (S09.8). */
const otherSquad = v.object({ teamName: v.string(), colours: teamColours, players: v.array(otherSquadRow), awards: v.array(v.string()) });
export type OtherSquad = Infer<typeof otherSquad>;

/** The team's squad, in the Squad tab's order: back to front by his first position, then by name.
 *  With `hour`, each player's next match too; the hour, never the minute, as teamSquad.ts's. Anyone in the league may read it; a team outside the league is refused. */
export const ofTeam = query({
  args: { leagueId: v.id("leagues"), teamId: v.id("teams"), hour: v.optional(v.number()) },
  returns: otherSquad,
  handler: async (ctx, { leagueId, teamId, hour }) => {
    await memberOf(ctx, leagueId);
    const team = await teamIn(ctx, leagueId, teamId);
    const positionsOfNow = await positionsNow(ctx, leagueId);
    const clubs = clubsById(ctx);
    const { held } = await heldOrNot(ctx, await squadOf(ctx, team._id));
    const seasonPointsOf = await squadSeasonPointsIn(ctx, leagueId, held.map(({ player }) => player.playerId));
    const lineOf = await cardLinesIn(ctx, leagueId);
    const clubIds = new Set(held.filter(({ player }) => !hasLeft(player)).map(({ player }) => player.clubId));
    const next = hour === undefined ? null : await nextFixturesOf(ctx, clubIds, hour, clubs, NEXT_SHOWN);
    const players = await Promise.all(
      held.map(async ({ player }) => {
        const positions = await positionsOfNow(player.playerId);
        const line = await lineOf(player.playerId);
        return {
          playerId: player.playerId,
          name: player.name,
          fullName: player.fullName,
          positions: leaguePositions(positions, line),
          club: await clubs(player.clubId),
          gone: hasLeft(player),
          seasonPoints: seasonPointsOf(player.playerId, await pointsPositionsOf(ctx, player.playerId, positions), line),
          ...(next === null ? {} : { nextFixtures: hasLeft(player) ? [] : (next.get(player.clubId) ?? []) }),
        };
      }),
    );
    players.sort(bySquadOrder);
    return { teamName: team.name, colours: team.colours ?? [], players, awards: await awardsOfTeam(ctx, team._id) };
  },
});
