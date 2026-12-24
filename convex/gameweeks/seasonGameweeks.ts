import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { PREMIER_LEAGUE, premierLeagueOnly } from "../shared/competitions";
import { startRowsOf } from "./gameweekStarts";

// A league's gameweeks are the Premier League's rounds, the competition every league plays for now
// (S20.39): each season's their own rows of `rounds`, keyed on competition, season and number, so
// last season's are kept beside this one's, never overwritten (#66).

/** The season of the newest gameweeks held: the newest the feed sent. Absent while none is held.
 *  football/matches/fixtures.ts's `heldFixturesSeason` reads the
 *  held matches' season instead, which can differ while a new season's gameweeks or matches arrive
 *  before the other. */
export async function heldGameweeksSeason(ctx: QueryCtx): Promise<number | undefined> {
  return (await newestGameweek(ctx))?.season;
}

/** The newest season's last gameweek held. */
function newestGameweek(ctx: QueryCtx) {
  return ctx.db
    .query("rounds")
    .withIndex("by_competition_and_season_and_number", (q) => q.eq("competition", PREMIER_LEAGUE))
    .order("desc")
    .first();
}

/** How many gameweeks the season has (#1618; Craig, 11 Nov 2026: "the count is however many it
 *  has"): however many windows the feed's rounds make, numbered from 1, so the highest held: the
 *  newest season's last gameweek row, or the latest gameweek a match still sent is in, should the
 *  matches arrive before their gameweek's row; never a past season's match (S20.40). A gameweek the
 *  feed stopped sending stays one of them (#202).
 *  0 while neither is held, as on a fresh deployment before the first feed sync: the season then
 *  has no gameweeks, so the screens list none and a call naming one is refused with
 *  usedGameweeks.ts's `noSuchGameweek`, which says they haven't arrived. Every league plays the
 *  Premier League's until a league picks its competitions (#1429). */
export async function seasonGameweekCount(ctx: QueryCtx): Promise<number> {
  const latestMatch = await ctx.db.query("fixtures").withIndex("by_gameweek_and_droppedAt").order("desc").filter((q) => q.and(q.eq(q.field("droppedAt"), undefined), premierLeagueOnly(q))).first();
  return Math.max((await newestGameweek(ctx))?.number ?? 0, latestMatch?.gameweek ?? 0);
}

/** The gameweeks of `season` that have begun, as recorded, in gameweek order. */
export async function startedGameweeks(ctx: QueryCtx, season: number): Promise<number[]> {
  return (await startRowsOf(ctx, season)).map(({ gameweek }) => gameweek);
}

/** The held row of a round a feed sent, or null: its own competition's and season's, never
 *  another's round of the same number. */
export function heldRound(ctx: QueryCtx, { competition, season, number }: Pick<Doc<"rounds">, "competition" | "season" | "number">): Promise<Doc<"rounds"> | null> {
  return ctx.db
    .query("rounds")
    .withIndex("by_competition_and_season_and_number", (q) => q.eq("competition", competition).eq("season", season).eq("number", number))
    .unique();
}
