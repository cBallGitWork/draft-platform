import { v, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import { internalAction, internalMutation, internalQuery, type ActionCtx } from "../../_generated/server";
import { errorMessage, outcomeOf } from "../../shared/errors";
import { afterRunLogged } from "../../admin/feedStatuses";
import { CRON_TRIGGER, scheduleHeartbeat, timedJobsOn } from "../../heartbeats/heartbeat";
import { londonHour } from "../../shared/moments";
import { DAY_MS } from "../../shared/time";
import { inBatches, latestRuns } from "../../shared/syncRuns";
import { DAILY_RUN_UK_HOUR } from "./feedSchedule";
import { heldRow, patchRow } from "../../positions/playerPositions";
import { positionsFromStarts } from "../../positions/positions";
import { keptWithStart } from "../../positions/lines";
import { thresholdsNow } from "../../positions/positionSettings";
import { labelPositions } from "../../positions/positionTables";
import { warnEveryLeague } from "../../positions/positionWarnings";
import { position, sportmonksPositionsSyncFields, startRecord, syncTrigger } from "../../schema";
import { getData, kickoffOf, readSeasonTeams, seasonStart, sportmonksToken } from "./sportmonks";
import { leagueSeasonsUrl, lineupsUrl, MULTI_FIXTURES_MAX, POSITIONS_SQUAD_INCLUDES, scheduleUrl } from "./sportmonksUrls";
import { isFullTime } from "./sportmonksMatch";
import { competitionNamed, positionsCompetitions } from "./sportmonksSync";
import { labelOf, matchStarts, sportmonksPositionsOf } from "./sportmonksPositions";
import { SPORTMONKS, type RawFixture, type RawLeague, type RawSeason, type RawStage } from "./sportmonksRaw";

// The positions read (#1419, #1427; spec/06): each man's starts from the played matches of each
// competition the list marks for it (sportmonksSync.ts's `positionsCompetitions`), last season's and
// this, from Sportmonks' lineups, and Sportmonks' label for him from this season's squads. Both go
// on his row of `playerPositions`, which every screen reads, beside the admin's say, which nothing
// here writes. A match's lineups are filed once. Each competition's run is its own row, so one the
// plan refuses fails alone and what is held stays. Daily at 06:00 UK time (`S06.8`), and a run with
// matches left carries on at once, by the cron or by hand. Where the deployment has no
// `SPORTMONKS_API_TOKEN` it reads nothing and writes no row.
// From the CLI: `npx convex run football/feed/sportmonksPositionsSync:run '{"trigger":"manual"}'`,
// then `football/feed/sportmonksPositionsSync:regulars '{"season":<last season's start year>}'`
// for Craig's check (`S06.3`).

/** What the log says when no competition that is on is marked for this read. */
export const NO_POSITIONS_COMPETITION = "Sportmonks positions: no competition that is on is marked positionsRead, so none was read";

/** Played matches whose lineups one run reads: a Premier League season and a half's 560 take
 *  three runs of five `fixtures/multi` calls each. */
export const MATCHES_PER_RUN = 250;

/** Matches filed in one mutation: a man's row and his Scouting copy are read and written for each
 *  of a match's 22 starts, so more would near Convex's limit on a transaction's reads. */
const MATCHES_A_WRITE = 10;

/** Starts in a season that make a man one of its regulars for Craig's check (`S06.3`): half a
 *  side's 38 league matches. */
export const REGULAR_STARTS = 19;

/** What the log says, before the error, when a run fails. */
export const SPORTMONKS_POSITIONS_FAILED_LOG = "Sportmonks positions read failed";

/** What the log says, before the matches' ids, when played matches came back with no starters. */
export const NO_STARTERS_LOG = "Sportmonks positions: played matches with no starters yet, left to read again";

/** Days after kickoff a played match with no starters is still read again: by then Sportmonks has
 *  filed what it will, and an awarded or walkover match never has lineups (#1564). */
export const LINEUPS_WAIT_DAYS = 7;

/** What the log says, once, before the matches' ids, when played matches past `LINEUPS_WAIT_DAYS`
 *  with no starters are marked read with none. */
export const NO_STARTERS_GIVEN_UP_LOG = `Sportmonks positions: played matches with no starters ${LINEUPS_WAIT_DAYS} days after kickoff, marked read with none`;

type Synced = Omit<Extract<Infer<typeof sportmonksPositionsSyncFields.outcome>, { ok: true }>, "ok">;
const filedMatch = v.object({
  fixtureCode: v.number(),
  /** The year its season starts. */
  season: v.number(),
  starts: v.array(v.object({ playerCode: v.number(), start: startRecord })),
});

/** The cron's: starts a run when it is `DAILY_RUN_UK_HOUR` in the UK, and does nothing the hour the
 *  clocks put it at the other, nor where the timed jobs are off (`S20.8`). */
export const daily = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    if (timedJobsOn() && londonHour(Date.now()) === DAILY_RUN_UK_HOUR) {
      await ctx.scheduler.runAfter(0, internal.football.feed.sportmonksPositionsSync.run, { trigger: CRON_TRIGGER });
    }
    return null;
  },
});

export const run = internalAction({
  args: {
    trigger: syncTrigger,
    /** The competitions a run before this one left matches of; every one read for positions when absent. */
    competitions: v.optional(v.array(v.number())),
  },
  returns: v.null(),
  handler: async (ctx, { trigger, competitions }) => {
    const token = sportmonksToken();
    if (token === null) return null;
    const reading = competitions ?? (await ctx.runQuery(internal.football.feed.sportmonksPositionsSync.competitionsRead, {}));
    if (reading.length === 0) {
      // No heartbeat either: a daily read that reads nothing isn't well.
      console.error(NO_POSITIONS_COMPETITION);
      return null;
    }
    const unfinished: number[] = [];
    // One after another, each its own run row: one the plan refuses fails alone.
    for (const competition of reading) {
      const outcome = await readCompetition(ctx, token, competition, trigger);
      // A run that filed no start would only read the same matches again.
      if (outcome.ok && outcome.matchesLeft > 0 && outcome.startsAdded > 0) unfinished.push(competition);
    }
    if (unfinished.length > 0) {
      await ctx.scheduler.runAfter(0, internal.football.feed.sportmonksPositionsSync.run, { trigger, competitions: unfinished });
    } else if (trigger === CRON_TRIGGER) {
      // The cron's last run: the daily read's heartbeat. With no token, nothing is read or pinged.
      await scheduleHeartbeat(ctx, "sportmonksPositions");
    }
    return null;
  },
});

/** One competition's lineups and labels read and filed, and its run's row. */
async function readCompetition(ctx: ActionCtx, token: string, competition: number, trigger: Infer<typeof syncTrigger>) {
  const ranAt = Date.now();
  const outcome = await outcomeOf(SPORTMONKS_POSITIONS_FAILED_LOG, async () => {
    const synced = await readPositions(ctx, token, competition);
    const { unknownFormations, unknownLabels, matchesRefused } = synced;
    if ([unknownFormations, unknownLabels, matchesRefused].some((found) => found.length > 0)) {
      console.error(`Sportmonks positions: ${JSON.stringify({ competition, unknownFormations, unknownLabels, matchesRefused })}`);
    }
    return { ok: true as const, ...synced };
  });
  await ctx.runMutation(internal.football.feed.sportmonksPositionsSync.record, { competition, trigger, ranAt, outcome });
  return outcome;
}

/** The league ids of the competitions read for positions (`positionsCompetitions`). */
export const competitionsRead = internalQuery({
  args: {},
  returns: v.array(v.number()),
  handler: async (ctx) => (await positionsCompetitions(ctx)).map(({ competition }) => competition),
});

/** Of these matches, those whose lineups are not yet filed. */
export const unreadMatches = internalQuery({
  args: { fixtureCodes: v.array(v.number()) },
  returns: v.array(v.number()),
  handler: async (ctx, { fixtureCodes }): Promise<number[]> => {
    const read = await Promise.all(
      fixtureCodes.map((fixtureCode) => ctx.db.query("sportmonksLineupsRead").withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode)).unique()),
    );
    return fixtureCodes.filter((_, index) => read[index] === null);
  },
});

/** Each match's starts filed on each starter's row, and the match marked read; a match already
 *  read adds nothing. Returns how many starts were added. */
export const recordStarts = internalMutation({
  args: { matches: v.array(filedMatch) },
  returns: v.number(),
  handler: async (ctx, { matches }): Promise<number> => {
    let added = 0;
    const thresholds = await thresholdsNow(ctx);
    for (const { fixtureCode, season, starts } of matches) {
      const read = await ctx.db.query("sportmonksLineupsRead").withIndex("by_fixtureCode", (q) => q.eq("fixtureCode", fixtureCode)).unique();
      if (read !== null) continue;
      for (const { playerCode, start } of starts) {
        const row = await heldRow(ctx, playerCode);
        await patchRow(ctx, row, { ...keptWithStart(row, start, thresholds), startsBySeason: withSeasonStart(row.startsBySeason, season) });
      }
      await ctx.db.insert("sportmonksLineupsRead", { fixtureCode });
      added += starts.length;
    }
    return added;
  },
});

/** Each man's label as this season's squads give it. Returns how many changed. */
export const recordLabels = internalMutation({
  args: { labels: v.array(v.object({ playerCode: v.number(), label: v.string() })) },
  returns: v.number(),
  handler: async (ctx, { labels }): Promise<number> => {
    let changed = 0;
    for (const { playerCode, label } of labels) {
      const row = await heldRow(ctx, playerCode);
      if (row.plLabel === label) continue;
      await patchRow(ctx, row, { plLabel: label });
      changed += 1;
    }
    return changed;
  },
});

export const record = internalMutation({
  args: sportmonksPositionsSyncFields,
  returns: v.null(),
  handler: async (ctx, row) => {
    await ctx.db.insert("sportmonksPositionsSyncs", row);
    await afterRunLogged(ctx, "sportmonksPositions", row, await competitionNamed(ctx, row.competition));
    if (row.outcome.ok) {
      // A good read after a league's deadline moves where its starts are judged: warn of what changed.
      await warnEveryLeague(ctx);
      // And stars for the roles his positions give him now, as a player placed late has none (#2953).
      await ctx.scheduler.runAfter(0, internal.stars.starsRefresh.refreshMoved, { cursor: null });
    }
    return null;
  },
});

export const latest = latestRuns("sportmonksPositionsSyncs", sportmonksPositionsSyncFields);

/** A season's regulars, for Craig's check of the table (`S06.3`): each man with `REGULAR_STARTS`
 *  or more starts that season, his club now, his starts that season, and the positions his newest
 *  starts give him, whichever season they were in, approved or not, club by club. The whole table
 *  is read: about a thousand rows of a few kilobytes. */
export const regulars = internalQuery({
  args: { season: v.number() },
  returns: v.array(
    v.object({ playerCode: v.number(), name: v.string(), club: v.string(), starts: v.number(), positions: v.array(position), label: v.union(v.string(), v.null()) }),
  ),
  handler: async (ctx, { season }) => {
    const rows = await ctx.db.query("playerPositions").collect();
    const found = [];
    for (const row of rows) {
      const starts = row.startsBySeason?.find((each) => each.season === season)?.starts ?? 0;
      if (starts < REGULAR_STARTS) continue;
      const player = await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", row.code)).unique();
      const club = player === null ? null : await ctx.db.query("clubs").withIndex("by_code", (q) => q.eq("code", player.clubCode)).unique();
      const { positions } = sportmonksPositionsOf(row.starts, row.plLabel ?? null);
      found.push({
        playerCode: row.code,
        name: player?.name ?? `${SPORTMONKS} player ${row.code}`,
        club: club?.name ?? "no club held",
        starts,
        positions: positions.map((each) => each.position),
        label: row.plLabel ?? null,
      });
    }
    return found.sort((a, b) => a.club.localeCompare(b.club) || b.starts - a.starts || a.name.localeCompare(b.name));
  },
});

/** His starts in each season with one more in `season`. */
function withSeasonStart(seasons: { season: number; starts: number }[] = [], season: number) {
  const held = seasons.find((each) => each.season === season)?.starts ?? 0;
  return [...seasons.filter((each) => each.season !== season), { season, starts: held + 1 }].sort((a, b) => a.season - b.season);
}

/** Last season and this, oldest first, of the league's seasons; this season alone where
 *  Sportmonks lists none before it. */
function twoSeasons(league: RawLeague): RawSeason[] {
  const current = league.currentseason;
  if (!current) throw new Error(`${SPORTMONKS} sent no current season`);
  const before = (league.seasons ?? []).find((season) => seasonStart(season) === seasonStart(current) - 1);
  return before === undefined ? [current] : [before, current];
}

/** Reads the lineups of up to `MATCHES_PER_RUN` of a competition's played matches not yet filed,
 *  oldest first, then this season's squads for each man's label. A failed read throws, and the
 *  matches filed before it stay filed. */
async function readPositions(ctx: ActionCtx, token: string, competition: number): Promise<Synced & { matchesRefused: string[] }> {
  const { data: league } = await getData<RawLeague>(leagueSeasonsUrl(competition), token);
  const seasons = twoSeasons(league);
  const seasonOf = new Map<number, number>();
  const played: { id: number; kickoff: number }[] = [];
  for (const season of seasons) {
    const { data: stages } = await getData<RawStage[]>(scheduleUrl(season.id), token);
    for (const match of stages.flatMap((stage) => stage.rounds ?? []).flatMap((round) => round.fixtures ?? [])) {
      if (!isFullTime(match.state_id)) continue;
      seasonOf.set(match.id, seasonStart(season));
      played.push({ id: match.id, kickoff: kickoffOf(match) ?? 0 });
    }
  }
  const unread = new Set(await ctx.runQuery(internal.football.feed.sportmonksPositionsSync.unreadMatches, { fixtureCodes: played.map((match) => match.id) }));
  const toRead = played.filter((match) => unread.has(match.id)).sort((a, b) => a.kickoff - b.kickoff);
  const reading = toRead.slice(0, MATCHES_PER_RUN).map((match) => match.id);
  const kickoffs = new Map(played.map((match) => [match.id, match.kickoff]));
  const waitedUntil = Date.now() - LINEUPS_WAIT_DAYS * DAY_MS;
  const unknownFormations = new Set<string>();
  const matchesRefused: string[] = [];
  let startsAdded = 0;
  for (let at = 0; at < reading.length; at += MULTI_FIXTURES_MAX) {
    const { data: matches } = await getData<RawFixture[]>(lineupsUrl(reading.slice(at, at + MULTI_FIXTURES_MAX)), token);
    // One whose lineups can't be read as sent is refused alone, so it never holds up the rest.
    const read = matches.flatMap((match) => {
      try {
        return [{ fixtureCode: match.id, season: seasonOf.get(match.id)!, starts: matchStarts(match) }];
      } catch (error: unknown) {
        matchesRefused.push(errorMessage(error));
        return [];
      }
    });
    // A played match with no starters is Sportmonks not yet filing its lineups: left unread, so a
    // later run reads it again, and logged. Past `LINEUPS_WAIT_DAYS` it never will (an awarded
    // match, or one Sportmonks holds none for): marked read with no starts, and logged that once.
    const empty = read.filter(({ starts }) => starts.length === 0).map(({ fixtureCode }) => fixtureCode);
    const givenUp = new Set(empty.filter((fixtureCode) => (kickoffs.get(fixtureCode) ?? 0) < waitedUntil));
    const waiting = empty.filter((fixtureCode) => !givenUp.has(fixtureCode));
    if (waiting.length > 0) console.error(`${NO_STARTERS_LOG}: ${waiting.join(", ")}`);
    if (givenUp.size > 0) console.error(`${NO_STARTERS_GIVEN_UP_LOG}: ${[...givenUp].join(", ")}`);
    const filed = read.filter(({ fixtureCode, starts }) => starts.length > 0 || givenUp.has(fixtureCode));
    for (const { starts } of filed) positionsFromStarts(starts.map((each) => each.start)).unknownFormations.forEach((formation) => unknownFormations.add(formation));
    for (let from = 0; from < filed.length; from += MATCHES_A_WRITE) {
      startsAdded += await ctx.runMutation(internal.football.feed.sportmonksPositionsSync.recordStarts, { matches: filed.slice(from, from + MATCHES_A_WRITE) });
    }
  }
  const labels = new Map<number, string>();
  for (const team of await readSeasonTeams(seasons[seasons.length - 1].id, token, POSITIONS_SQUAD_INCLUDES)) {
    for (const man of team.players ?? []) {
      const label = man.player ? labelOf(man.player) : null;
      if (label !== null) labels.set(man.player_id, label);
    }
  }
  const rows = [...labels].map(([playerCode, label]) => ({ playerCode, label }));
  let labelsChanged = 0;
  for (const batch of inBatches(rows)) {
    labelsChanged += await ctx.runMutation(internal.football.feed.sportmonksPositionsSync.recordLabels, { labels: batch });
  }
  return {
    matchesRead: reading.length,
    matchesLeft: toRead.length - reading.length,
    matchesRefused,
    startsAdded,
    labelsReceived: rows.length,
    labelsChanged,
    unknownFormations: [...unknownFormations].sort(),
    unknownLabels: [...new Set(labels.values())].filter((label) => labelPositions(label) === null).sort(),
  };
}
