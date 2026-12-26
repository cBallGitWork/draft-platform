// What a season's load holds besides its matches' records (S20.40, #3446): a past season's clubs and
// matches from its schedule, and any season's men from each match's own lineups, this one's too, as
// today's squads leave out a man who has gone since. A club or man already held keeps his row; one who
// isn't gets a dropped one, so he is in no list of the league's players. A past season's squads aren't
// asked for: the lineups name every man with stats, and the club he played for that day.
// sportmonksReload.ts loads the matches.

import { internal } from "../../_generated/api";
import type { ActionCtx } from "../../_generated/server";
import { groupedBy } from "../../shared/groupedBy";
import { seasonName } from "../../shared/time";
import { inBatches } from "../../shared/syncRuns";
import type { Football } from "../matches/football";
import { getData, kickoffOf, namesOf, photoOf, scheduledMatches, seasonStart, shortNameOf } from "./sportmonks";
import { calledNeverPlayed, isFullTime, knownMen, type KnownLineup } from "./sportmonksMatch";
import { CARD_STATS } from "./sportmonksEventStats";
import { cardsInEvents } from "./sportmonksPlayerStats";
import { SPORTMONKS, type RawFixture, type RawLeague, type RawStage } from "./sportmonksRaw";
import { leagueSeasonsUrl, scheduleUrl } from "./sportmonksUrls";

type PastFootball = Pick<Football, "clubs" | "fixtures">;

/** The clubs and played matches of the competition's season starting in `season`, held; a match never
 *  played is named in the log and left out. The season being played, or one to come, is refused: its
 *  rows are the six-hourly read's. */
export async function openPastSeason(ctx: ActionCtx, token: string, competition: number, season: number, addedAt: number): Promise<void> {
  const { data: league } = await getData<RawLeague>(leagueSeasonsUrl(competition), token);
  if (!league.currentseason) throw new Error(`${SPORTMONKS} sent no current season for league ${competition}`);
  if (season >= seasonStart(league.currentseason)) throw new Error(`${seasonName(season)} isn't a past season: ${SPORTMONKS} has ${league.currentseason.name} as the current one`);
  const past = (league.seasons ?? []).find((one) => seasonStart(one) === season);
  if (past === undefined) throw new Error(`${SPORTMONKS} sent no ${seasonName(season)} season for league ${competition}`);
  const { data: schedule } = await getData<RawStage[]>(scheduleUrl(past.id), token);
  const { clubs, fixtures } = playedIn(schedule);
  if (fixtures.length === 0) throw new Error(`${SPORTMONKS} sent no played matches for ${seasonName(season)}`);
  const { addPast } = internal.football.matches.footballRows;
  await ctx.runMutation(addPast, { competition, addedAt, clubs });
  for (const batch of inBatches(fixtures)) await ctx.runMutation(addPast, { competition, addedAt, fixtures: batch });
}

/** A past schedule's played matches, and the clubs in them. */
function playedIn(schedule: RawStage[]): PastFootball {
  const clubs = new Map<number, PastFootball["clubs"][number]>();
  const fixtures: PastFootball["fixtures"] = [];
  const unplayed: number[] = [];
  for (const { fixture, match } of scheduledMatches(schedule)) {
    if (!isFullTime(match.state_id) || calledNeverPlayed(match.state_id) !== null) {
      unplayed.push(match.id);
      continue;
    }
    fixtures.push(fixture);
    for (const { id, name, short_code = null } of match.participants ?? []) {
      if (clubs.has(id)) continue;
      if (!name) throw new Error(`${SPORTMONKS} sent club ${id} of match ${match.id} with no name`);
      clubs.set(id, { clubId: id, name, shortName: shortNameOf({ id, name, short_code }) });
    }
  }
  if (unplayed.length > 0) console.warn(`Past season: matches never played, left out: ${unplayed.join(", ")}`);
  return { clubs: [...clubs.values()], fixtures };
}

/** The men in a match's lineups held, before its records are written; and, where its cards come
 *  from its events, each card no man in the lineups takes named in the log, as nobody's stats hold it. */
export async function holdMen(ctx: ActionCtx, competition: number, match: RawFixture, addedAt: number): Promise<void> {
  const men = groupedBy(knownMen(match), ({ player_id }) => player_id);
  // A man sent twice is his later row, as his stats are (sportmonksMatch.ts's `lineupMen`).
  const players = [...men.values()].map((sent) => manOf(sent[sent.length - 1], match.id));
  await ctx.runMutation(internal.football.matches.footballRows.addPast, { competition, addedAt, players });
  if (!cardsInEvents(kickoffOf(match))) return;
  const untaken = (match.events ?? []).filter(({ type_id, player_id }) => CARD_STATS.has(type_id) && (player_id === null || !men.has(player_id)));
  if (untaken.length > 0) console.warn(`match ${match.id}: ${untaken.length} cards for no player in its lineups, so in nobody's stats: events ${untaken.map(({ id }) => id).join(", ")}`);
}

/** A man of a match as a player's row, under the club he played it for. */
function manOf({ player_id, team_id, player, player_name }: KnownLineup, fixtureId: number): Football["players"][number] {
  if (player) return { playerId: player_id, ...namesOf(player), ...photoOf(player), clubId: team_id };
  if (!player_name) throw new Error(`${SPORTMONKS} sent player ${player_id} of match ${fixtureId} with no name`);
  return { playerId: player_id, name: player_name, fullName: player_name, clubId: team_id };
}
