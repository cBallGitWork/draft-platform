import { v, type Infer } from "convex/values";
import { internalMutation } from "../../_generated/server";
import { standingRecord } from "../../schema";
import { getData } from "./sportmonks";
import { SM_STANDING } from "./sportmonksIds";
import { SPORTMONKS, type RawStanding } from "./sportmonksRaw";
import { standingsUrl } from "./sportmonksUrls";

// Each competition's real table (spec/18 `S18.2`: "P W D L GF GA GD Pts, from Sportmonks' standings
// for each competition, not worked out by us"), read by the six-hourly read (sportmonksSync.ts) for
// the competition's current season and held a row a club in `clubStandings`. Nothing reads it yet.

type Standing = Infer<typeof standingRecord>;

/** A season's table as Sportmonks sends it. Throws on a failed read. */
export async function readStandings(token: string, seasonId: number): Promise<RawStanding[]> {
  return (await getData<RawStanding[]>(standingsUrl(seasonId), token)).data;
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

/** A season's table written for its competition, each club's row inserted or rewritten where it
 *  changed; how many were sent, new and changed. */
export const writeStandings = internalMutation({
  args: { competition: v.number(), season: v.number(), rows: v.array(standingRecord) },
  returns: v.object({ received: v.number(), inserted: v.number(), updated: v.number() }),
  handler: async (ctx, { competition, season, rows }) => {
    let inserted = 0;
    let updated = 0;
    for (const row of rows) {
      const held = await ctx.db
        .query("clubStandings")
        .withIndex("by_competition_and_season_and_clubId", (q) => q.eq("competition", competition).eq("season", season).eq("clubId", row.clubId))
        .unique();
      if (held === null) {
        await ctx.db.insert("clubStandings", { ...row, competition, season });
        inserted += 1;
      } else if (Object.entries(row).some(([field, value]) => held[field as keyof Standing] !== value)) {
        await ctx.db.patch(held._id, row);
        updated += 1;
      }
    }
    return { received: rows.length, inserted, updated };
  },
});
