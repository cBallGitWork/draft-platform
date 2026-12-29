import { v, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import type { Doc } from "../../_generated/dataModel";
import { internalMutation, type ActionCtx, type MutationCtx } from "../../_generated/server";
import { standingRecord } from "../../schema";
import { errorMessage } from "../../shared/errors";
import { seasonStartYear } from "../../shared/time";
import { stillPlaying } from "../matches/matchScores";
import { getData } from "./sportmonks";
import { SM_STANDING } from "./sportmonksIds";
import { SPORTMONKS, type RawStanding } from "./sportmonksRaw";
import { liveStandingsUrl, standingsUrl } from "./sportmonksUrls";

// Each competition's real table (spec/18 `S18.2`: "P W D L GF GA GD Pts, from Sportmonks' standings
// for each competition, not worked out by us"), read by the six-hourly read (sportmonksSync.ts) for
// the competition's current season and held a row a club in `clubStandings`, and by the live tick
// (sportmonksLive.ts) while one of its matches is being played (`S18.4`). The table shows it
// (competitionTable/standings.ts).

type Standing = Infer<typeof standingRecord>;

/** A season's table as Sportmonks sends it. Throws on a failed read. */
export async function readStandings(token: string, seasonId: number): Promise<RawStanding[]> {
  return (await getData<RawStanding[]>(standingsUrl(seasonId), token)).data;
}

/** A league's table as it stands with its matches being played. Throws on a failed read. */
async function readLiveStandings(token: string, competition: number): Promise<RawStanding[]> {
  return (await getData<RawStanding[]>(liveStandingsUrl(competition), token)).data;
}

/** Each club's row as the site holds it. A club sent twice, or a row missing a figure, throws, naming
 *  it: a table split into groups or a changed payload is a failed run, never a guess. */
export function standingsOf(raw: RawStanding[]): Standing[] {
  const seen = new Set<number>();
  return raw.map(({ participant_id: clubId, position, points, details }) => {
    if (seen.has(clubId)) throw new Error(`${SPORTMONKS} sent club ${clubId} twice in its table`);
    seen.add(clubId);
    const figure = (name: keyof typeof SM_STANDING) => {
      const value = details?.find(({ type_id }) => type_id === SM_STANDING[name])?.value;
      if (typeof value !== "number") throw new Error(`${SPORTMONKS} sent club ${clubId}'s table row with no ${name}`);
      return value;
    };
    const record = Object.fromEntries(Object.keys(SM_STANDING).map((name) => [name, figure(name as keyof typeof SM_STANDING)]));
    return { clubId, position, points, ...record } as Standing;
  });
}

/** How many rows of a table read were sent, new and changed. */
const tableWritten = v.object({ received: v.number(), inserted: v.number(), updated: v.number() });

type Held = Doc<"clubStandings">;
/** What a read writes on a club's row besides its record, worked out from the row as held. */
type Besides = (held: Held | null) => Partial<Pick<Held, "provisional" | "gameweekStart">>;

/** A season's table written for its competition, each club's row, with what `besides` adds to it,
 *  inserted or rewritten where it changed. */
async function writeTable(ctx: MutationCtx, competition: number, season: number, rows: Standing[], besides: Besides): Promise<Infer<typeof tableWritten>> {
  let inserted = 0;
  let updated = 0;
  for (const row of rows) {
    const held = await ctx.db
      .query("clubStandings")
      .withIndex("by_competition_and_season_and_clubId", (q) => q.eq("competition", competition).eq("season", season).eq("clubId", row.clubId))
      .unique();
    const written = { ...row, ...besides(held) };
    if (held === null) {
      await ctx.db.insert("clubStandings", { ...written, competition, season });
      inserted += 1;
    } else if (Object.entries(written).some(([field, value]) => held[field as keyof typeof written] !== value)) {
      await ctx.db.patch(held._id, written);
      updated += 1;
    }
  }
  return { received: rows.length, inserted, updated };
}

/** The six-hourly read's table for a season. */
export const writeStandings = internalMutation({
  args: { competition: v.number(), season: v.number(), rows: v.array(standingRecord) },
  returns: tableWritten,
  handler: (ctx, { competition, season, rows }) => writeTable(ctx, competition, season, rows, () => ({})),
});

/** What a live tick's failure says, before the error, when its competition's table couldn't be read. */
export const LIVE_TABLE_FAILED = "the live table";

/** A competition's live table read and written over its held one, for the season and the latest
 *  gameweek of its matches `on` (sportmonksLive.ts). Throws, a failed read saying it was the table's. */
export async function writeLiveTable(
  ctx: ActionCtx,
  token: string,
  competition: number,
  on: { fixtureCode: number; kickoff: number; gameweek: number | null }[],
): Promise<void> {
  let rows;
  try {
    rows = standingsOf(await readLiveStandings(token, competition));
  } catch (error: unknown) {
    throw new Error(`${LIVE_TABLE_FAILED}: ${errorMessage(error)}`);
  }
  const gameweeks = on.flatMap(({ gameweek }) => (gameweek === null ? [] : [gameweek]));
  await ctx.runMutation(internal.football.feed.sportmonksStandings.writeLiveStandings, {
    competition,
    season: seasonStartYear(Math.max(...on.map(({ kickoff }) => kickoff))),
    gameweek: gameweeks.length === 0 ? null : Math.max(...gameweeks),
    fixtureCodes: on.map(({ fixtureCode }) => fixtureCode),
    rows,
  });
}

/** The live tick's table for a competition with matches on (`S18.4`: "Live during matches,
 *  provisional until they are final"): provisional while one of `fixtureCodes` is still being
 *  played. The first read of a later `gameweek` keeps each club's place and points as they stood before it, so
 *  the table can show how many places it has moved since the gameweek began; an earlier
 *  gameweek's match played late keeps the live one's. */
export const writeLiveStandings = internalMutation({
  args: {
    competition: v.number(),
    season: v.number(),
    gameweek: v.union(v.number(), v.null()),
    fixtureCodes: v.array(v.number()),
    rows: v.array(standingRecord),
  },
  returns: tableWritten,
  handler: async (ctx, { competition, season, gameweek, fixtureCodes, rows }) => {
    let provisional = false;
    for (const fixtureCode of fixtureCodes) provisional ||= await stillPlaying(ctx, fixtureCode);
    return writeTable(ctx, competition, season, rows, (held) => {
      const begins = gameweek !== null && held !== null && (held.gameweekStart?.gameweek ?? -Infinity) < gameweek;
      return { provisional, ...(begins && { gameweekStart: { gameweek, position: held.position, points: held.points } }) };
    });
  },
});
