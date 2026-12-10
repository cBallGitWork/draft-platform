import { v, type Infer } from "convex/values";
import { internal } from "../../_generated/api";
import { internalMutation, internalQuery, type ActionCtx } from "../../_generated/server";
import { emailIfFailed } from "../../admin/feedFailureEmails";
import { sportmonksPastSquadMan } from "../../schema";
import { logFailure } from "../../shared/errors";
import { getData, leagueSeasonsUrl, namesOf, PAST_SQUAD_INCLUDES, PREMIER_LEAGUE, readSeasonTeams, seasonStart, squadMen } from "./sportmonks";
import { SPORTMONKS, type RawLeague, type RawSeason, type RawTeam } from "./sportmonksRaw";

// Sportmonks' past Premier League squads stored (#3091; spec/14 S14.16; Craig, 8 Dec 2026, on
// #3022: "The link run also reads each past season's men from Sportmonks, so every past man is
// linked"). After each six-hourly Premier League read, each past season the site holds
// (pastSeasonPoints) and no stored read has yet is read once: its clubs and squads, a row a man.
// Once stored a season is never read again ("one read a season"), so in all it costs the league's
// seasons list and a squads read a season, and nothing once every season is held.

type PastSquadMan = Infer<typeof sportmonksPastSquadMan>;

/** Reads and stores each past season held with no squads stored yet; returns the seasons stored.
 *  A failed read never throws (S14.36; Craig, 10 Dec 2026, on #3134): it is logged, naming the
 *  season, and emailed to the admin as a feed's failure is, that season stores nothing, and the
 *  next run tries it again, so the link run after it always goes ahead. */
export async function readPastSquads(ctx: ActionCtx, token: string, ranAt: number): Promise<number[]> {
  const unread = await ctx.runQuery(internal.football.sportmonks.sportmonksPastSquads.unreadSeasons, {});
  if (unread.length === 0) return [];
  const stored: number[] = [];
  const failures: string[] = [];
  const failed = (what: string, error: unknown) => {
    const failure = `${SPORTMONKS}'s Premier League ${what} failed`;
    failures.push(`${failure}: ${logFailure(failure, error)}`);
  };
  try {
    const { data: league } = await getData<RawLeague>(leagueSeasonsUrl(PREMIER_LEAGUE), token);
    for (const season of unread) {
      try {
        const men = await readSeason(league, season, token);
        await ctx.runMutation(internal.football.sportmonks.sportmonksPastSquads.storeSeason, { season, men });
        stored.push(season);
      } catch (error) {
        failed(`squads for ${season}`, error);
      }
    }
  } catch (error) {
    failed("seasons list", error);
  }
  if (failures.length > 0) await ctx.runMutation(internal.football.sportmonks.sportmonksPastSquads.emailFailed, { ranAt, failures });
  return stored;
}

/** The admin emailed that past squads failed to read, at most once a day, in their own slot, so it
 *  never hides a failure of the Premier League's own run. */
export const emailFailed = internalMutation({
  args: { ranAt: v.number(), failures: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { ranAt, failures }) => {
    await emailIfFailed(ctx, "sportmonksPastSquads", { ranAt, outcome: { ok: false, error: failures.join("\n") } });
    return null;
  },
});

async function readSeason(league: RawLeague, season: number, token: string): Promise<PastSquadMan[]> {
  const found: RawSeason | undefined = (league.seasons ?? []).find((each) => seasonStart(each) === season);
  if (found === undefined) throw new Error(`${SPORTMONKS} lists no such season`);
  return pastSquadMen(season, await readSeasonTeams(found.id, token, PAST_SQUAD_INCLUDES));
}

/** A season's squads as rows, a man once, under the club he joined last (`squadMen`). No clubs
 *  sent throws, so an empty read is never stored as the season. */
export function pastSquadMen(season: number, teams: RawTeam[]): PastSquadMan[] {
  if (teams.length === 0) throw new Error(`${SPORTMONKS} sent no clubs`);
  return [...squadMen(teams)].map(([playerCode, { team, player }]) => {
    const { name, fullName, birthDate } = namesOf(player);
    return { season, playerCode, shortName: name, fullName, ...(birthDate && { birthDate }), clubCode: team.id, club: team.name };
  });
}

/** The past seasons the site holds, oldest first, that have no squads stored: one index step a
 *  season, as pastSeasonPoints holds a handful. */
export const unreadSeasons = internalQuery({
  args: {},
  returns: v.array(v.number()),
  handler: async (ctx) => {
    const unread: number[] = [];
    let row = await ctx.db.query("pastSeasonPoints").withIndex("by_season_and_playerCode").first();
    while (row !== null) {
      const { season } = row;
      const stored = await ctx.db
        .query("sportmonksPastSquadMen")
        .withIndex("by_season_and_playerCode", (q) => q.eq("season", season))
        .first();
      if (stored === null) unread.push(season);
      row = await ctx.db
        .query("pastSeasonPoints")
        .withIndex("by_season_and_playerCode", (q) => q.gt("season", season))
        .first();
    }
    return unread;
  },
});

/** A season's men stored whole in one mutation, so a run cut off stores none of it; a season
 *  already stored is left as it is. */
export const storeSeason = internalMutation({
  args: { season: v.number(), men: v.array(sportmonksPastSquadMan) },
  returns: v.null(),
  handler: async (ctx, { season, men }) => {
    const stored = await ctx.db
      .query("sportmonksPastSquadMen")
      .withIndex("by_season_and_playerCode", (q) => q.eq("season", season))
      .first();
    if (stored !== null) return null;
    for (const man of men) await ctx.db.insert("sportmonksPastSquadMen", man);
    return null;
  },
});
