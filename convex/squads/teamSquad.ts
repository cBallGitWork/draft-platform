import { v, type Infer } from "convex/values";
import { query, type QueryCtx } from "../_generated/server";
import { leaguePositions, positionRank } from "../positions/positionTables";
import { cardLinesIn } from "../positions/playerLines";
import { playerPositionsNow } from "../positions/playerPositions";
import { gameModeOf, gameModeShape } from "../rules/gameMode";
import { clubRecord, leaguePosition } from "../schema";
import { managerOf } from "../shared/leagueAccess";
import { premierLeagueOnly } from "../shared/competitions";
import { chipReadsPicking } from "../shared/bookings";
import { chipFlagOf, chipFlagShape, noGameOf } from "../shared/playerAvailability";
import { clubsById, hasLeft, type Clubs } from "../football/clubs/players";
import { clubsPlayingIn } from "../football/matches/fixtures";
import { begunGameweeks } from "../gameweekScorer/gameweekScores";
import { CLEAN_SHEETS, EVENT_STATS, MINUTES_STAT, SAVES } from "../stats/matchRecords";
import { notPlayingOf } from "../scouting/notPlaying";
import { pointsPositionsOf } from "../stats/seasonPoints";
import { squadSeasonPointsIn } from "../stats/squadSeasonPoints";
import { newestSeasonWithTotals, playerSeasonTotals } from "../stats/seasonStats";
import type { Stats } from "../stats/statTotals";
import { heldOrNot, squadOf, unheldIds } from "./squadPlace";
import { shirtNumber } from "../shared/shirtNumber";
import { squadRulesNow } from "../shared/squadRulesNow";
import { squadMaximumOf } from "../rules/squadMaximums";
import { NEXT_MATCHES_SHOWN } from "./squadLimits";
import { gameweekPoints, pricer, squadEleven, squadForm } from "./squadPoints";
import { squadLimit, squadLimits } from "./squadRulesView";
import { scheduledMatch, sidesOf, squadSchedule } from "./squadSchedule";
import { finishedSeasonOf } from "../gameweeks/passedDeadlines";
import { saveGameweeksInHour } from "../gameweeks/saveGameweek";
import { HOUR_MS } from "../shared/time";

// My team's Squad tab (#364; spec/12, My team's tabs: "every player in the squad in one table,
// with his position, club, next fixture, season points and last gameweek's points"). His season
// points are his total, the figure his card and Scouting show (seasonPoints.ts; Craig, 13 Nov 2026,
// #628: "Just his total season points"). His gameweeks' points are what he scored, started or
// benched, as the matchup shows him (spec/12 `S12.49`), from the one place his card reads them too
// (scoredMatches.ts); at his best position where no lineup of this team names him. Beside them, his season's stats from the totals
// Scouting reads (seasonStats.ts), for the same season Scouting shows (#647), his club's next three
// matches, his points in the league's last five gameweeks, and whether he can play (Squad's approved
// picture, docs/design/approved/team-squad).


/** The season stats a row holds, each by the catalogue key it is kept under (statCatalogue.ts). */
export const SQUAD_STATS = {
  appearances: "appearances",
  minutes: MINUTES_STAT,
  goals: EVENT_STATS.goals,
  assists: EVENT_STATS.assists,
  cleanSheets: CLEAN_SHEETS,
  saves: SAVES,
  yellowCards: EVENT_STATS.yellowCards,
  redCards: EVENT_STATS.redCards,
} as const;
type SquadStat = keyof typeof SQUAD_STATS;
const seasonStats = v.object({
  appearances: v.number(),
  minutes: v.number(),
  goals: v.number(),
  assists: v.number(),
  cleanSheets: v.number(),
  saves: v.number(),
  yellowCards: v.number(),
  redCards: v.number(),
});
export type SeasonStats = Infer<typeof seasonStats>;

/** The row's stats from his season's totals: one he has none of counts 0. */
export const squadStats = (totals: Stats): SeasonStats =>
  Object.fromEntries(Object.entries(SQUAD_STATS).map(([name, stat]) => [name, totals[stat] ?? 0])) as Record<SquadStat, number>;

export const nextFixture = v.object({
  gameweek: v.union(v.number(), v.null()),
  kickoff: v.number(),
  opponent: clubRecord,
  home: v.boolean(),
});
type NextFixture = Infer<typeof nextFixture>;

const squadRow = v.object({
  playerId: v.number(),
  name: v.string(),
  fullName: v.string(),
  positions: v.array(leaguePosition),
  club: clubRecord,
  /** Left the Premier League: he stays on the team until released. */
  gone: v.boolean(),
  /** His shirt's number (#13): his manager's, else his club's, else null (squadNumbers.ts). */
  number: v.union(v.number(), v.null()),
  /** His club's next matches after the minute, soonest first, at most NEXT_MATCHES_SHOWN: none
   *  while it has none with a kickoff time. */
  nextFixtures: v.array(nextFixture),
  /** His club's matches in the Schedule view's gameweeks (`scheduleGameweeks`), in their order:
   *  none in a blank week, two in a double. */
  schedule: v.array(scheduledMatch),
  /** His season points, as his card and Scouting add them up (seasonPoints.ts), or null ("—")
   *  while none of his matches has been priced. */
  seasonPoints: v.union(v.number(), v.null()),
  /** What his team got from him in the league's latest begun gameweek, or null ("—") while none
   *  of his matches there has been priced. */
  lastGameweekPoints: v.union(v.number(), v.null()),
  /** What his team got from him in each of the league's last FORM_GAMEWEEKS begun gameweeks,
   *  oldest first, null ("—") for one where none of his matches has been priced. */
  form: v.array(v.union(v.number(), v.null())),
  /** The matches he started in his team's scoring eleven this season, auto-subs in (squadEleven). */
  started: v.number(),
  /** What his roles added or took away in the matches his team got this season, or null ("—")
   *  while none of them has been priced (squadEleven). */
  rolePoints: v.union(v.number(), v.null()),
  /** His season's stats, or null while no season has any totals held. */
  stats: v.union(seasonStats, v.null()),
  /** Whether he can play, and why not (spec/06, Availability), and whether he has no game. */
  ...chipFlagShape.fields,
  /** No minutes in his club's last few finished gameweeks (notPlaying.ts `notPlayingOf`), so tagged
   *  (spec/05 `S05.83`). */
  notPlaying: v.boolean(),
});
export type SquadRow = Infer<typeof squadRow>;

export const teamSquad = v.object({
  teamName: v.string(),
  /** The league's latest begun gameweek, which the last gameweek's points are from; null before
   *  any has begun. */
  lastGameweek: v.union(v.number(), v.null()),
  players: v.array(squadRow),
  unheld: unheldIds,
  /** The most players the league's rules let a squad hold; null with no limit, or no rules. */
  squadMaximum: v.union(v.number(), v.null()),
  /** The Schedule view's gameweeks, from the one a lineup is being set for, at most
   *  SCHEDULE_GAMEWEEKS (squadLimits.ts): none once the season is over or with no rules. */
  scheduleGameweeks: v.array(v.number()),
  /** The Rules view's rows: the squad against each of the league's squad limits (squadRulesView.ts). */
  limits: v.array(squadLimit),
  /** What the league plays, for the role parts (#1582). */
  mode: gameModeShape,
});
export type TeamSquad = Infer<typeof teamSquad>;

/** Where a player's first position falls in POSITIONS, back to front; one with none goes last. */
const positionOrder = ({ positions }: Pick<SquadRow, "positions">) => positionRank(positions[0] ?? null);

/** The Squad order for a sort: back to front by first position, then by name. */
export const bySquadOrder = (one: Pick<SquadRow, "positions" | "name">, other: Pick<SquadRow, "positions" | "name">): number =>
  positionOrder(one) - positionOrder(other) || one.name.localeCompare(other.name);

/** What `ofMyTeam` sends for an hour: the squad with every match a minute of it may show
 *  (teamSquadAt.ts keeps the minute's), and from when in the hour each gameweek is the one being
 *  set (null once none is left), which starts the Schedule view's gameweeks, with the players whose
 *  clubs have no match in it (S05.97); each row's own `noGame` is the hour's first. */
const heldTeamSquad = v.object({
  ...teamSquad.fields,
  scheduleFrom: v.array(v.object({ from: v.number(), gameweek: v.union(v.number(), v.null()), noGame: v.array(v.number()) })),
});
export type HeldTeamSquad = Infer<typeof heldTeamSquad>;

/** The caller's team's squad through the hour starting at `hour`, back to front by his first
 *  position, then by name. It takes the hour, never the minute, so it isn't run again, uncached,
 *  every minute (#2008). Refused for anyone who runs no team. */
export const ofMyTeam = query({
  args: { leagueId: v.id("leagues"), hour: v.number() },
  returns: heldTeamSquad,
  handler: async (ctx, { leagueId, hour }): Promise<HeldTeamSquad> => {
    const { league, team } = await managerOf(ctx, leagueId);
    const { positionsOf: positionsOfNow, minimumAreasOf } = await playerPositionsNow(ctx, leagueId);
    const clubs = clubsById(ctx);
    const begun = await begunGameweeks(ctx, league);
    const lastGameweek = begun.at(-1) ?? null;
    // A finished league's stats are its own season's, never the next one's once it begins (#4636).
    const season = (await finishedSeasonOf(ctx, leagueId)) ?? (await newestSeasonWithTotals(ctx));
    const price = await pricer(ctx, league, team._id);
    const { held, unheld } = await heldOrNot(ctx, await squadOf(ctx, team._id));
    const seasonPointsOf = await squadSeasonPointsIn(ctx, leagueId, held.map(({ player }) => player.playerId));
    const lineOf = await cardLinesIn(ctx, leagueId);
    const notPlaying = await notPlayingOf(
      ctx,
      held.map(({ player }) => player.playerId),
    );
    const saves = await saveGameweeksInHour(ctx, leagueId, hour);
    const picking = saves.map((save) => ({ from: save.from, gameweek: save.kind === "open" ? save.gameweek : null }));
    const chipReads = await chipReadsPicking(ctx, picking[0].gameweek);
    const playing = await Promise.all(picking.map(({ gameweek }) => (gameweek === null ? null : clubsPlayingIn(ctx, gameweek))));
    const players = await Promise.all(
      held.map(async ({ row, player }) => {
        const positions = await positionsOfNow(player.playerId);
        const line = await lineOf(player.playerId);
        const stats = season === null ? null : squadStats(await playerSeasonTotals(ctx, season, player.playerId));
        const seasonPoints = seasonPointsOf(player.playerId, await pointsPositionsOf(ctx, player.playerId, positions), line);
        return { player, number: shirtNumber(row.number, player), positions: leaguePositions(positions, line), club: await clubs(player.clubId), matches: await price(player.playerId, positions), stats, seasonPoints, flag: await chipFlagOf(ctx, player, chipReads) };
      }),
    );
    // One who has left the Premier League has no match of his old club's to come (S12.4), as otherSquad.ts has it.
    const clubIds = new Set(players.filter(({ player }) => !hasLeft(player)).map(({ player }) => player.clubId));
    const next = await nextFixturesOf(ctx, clubIds, hour, clubs);
    const schedule = await squadSchedule(ctx, leagueId, saves, clubIds, clubs);
    const rows = players.map(({ player, number, positions, club, matches, stats, seasonPoints, flag }) => ({
      playerId: player.playerId,
      name: player.name,
      fullName: player.fullName,
      positions,
      club,
      gone: hasLeft(player),
      number,
      nextFixtures: hasLeft(player) ? [] : (next.get(player.clubId) ?? []),
      schedule: hasLeft(player) ? [] : (schedule.byClub.get(player.clubId) ?? []),
      seasonPoints,
      lastGameweekPoints: gameweekPoints(matches, lastGameweek),
      form: squadForm(matches, begun),
      ...squadEleven(matches),
      stats,
      ...flag,
      notPlaying: notPlaying.has(player.playerId),
    }));
    rows.sort(bySquadOrder);
    const rules = await squadRulesNow(ctx, leagueId);
    return {
      teamName: team.name,
      mode: gameModeOf(rules),
      lastGameweek,
      players: rows,
      unheld,
      squadMaximum: squadMaximumOf(rules),
      scheduleGameweeks: schedule.gameweeks,
      scheduleFrom: picking.map((turn, index) => ({
        ...turn,
        noGame: players.flatMap(({ player, flag }) => (noGameOf(flag, player.clubId, playing[index]) ? [player.playerId] : [])),
      })),
      limits: squadLimits(
        await Promise.all(rows.map(async (row) => ({ ...row, positions: await positionsOfNow(row.playerId), minimumAreas: await minimumAreasOf(row.playerId) }))),
        unheld.length,
        rules?.squad ?? null,
      ),
    };
  },
});

/** Each of these clubs' matches after the hour starting at `hour` began, soonest first, by club
 *  id, up to `shown` after the hour's end, so every minute of it has its next `shown`: the
 *  matches ahead are read soonest first until every club has all of them or none is left. */
export async function nextFixturesOf(
  ctx: QueryCtx,
  clubIds: ReadonlySet<number>,
  hour: number,
  clubs: Clubs,
  shown = NEXT_MATCHES_SHOWN,
): Promise<Map<number, NextFixture[]>> {
  const next = new Map<number, NextFixture[]>();
  if (clubIds.size === 0) return next;
  const afterHour = (held: readonly NextFixture[]) => held.filter(({ kickoff }) => kickoff >= hour + HOUR_MS).length;
  let full = 0;
  const ahead = ctx.db.query("fixtures").withIndex("by_droppedAt_and_kickoff", (q) => q.eq("droppedAt", undefined).gt("kickoff", hour)).filter(premierLeagueOnly);
  for await (const fixture of ahead) {
    for (const [clubId, opponentCode, home] of sidesOf(fixture)) {
      const held = next.get(clubId) ?? [];
      if (!clubIds.has(clubId) || afterHour(held) === shown) continue;
      // The index reads only matches kicking off after `hour`, so each has a kickoff time.
      const added = [...held, { gameweek: fixture.gameweek, kickoff: fixture.kickoff!, opponent: await clubs(opponentCode), home }];
      next.set(clubId, added);
      if (afterHour(added) === shown) full += 1;
    }
    if (full === clubIds.size) break;
  }
  return next;
}
