import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { PREMIER_LEAGUE, premierLeagueOnly } from "../shared/competitions";
import { heldKickoffs } from "./gameweekKickoffs";
import { startRowsOf } from "./gameweekStarts";
import { seasonStartYear } from "../shared/time";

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

/** Whether a match of `season` may have kicked off, by its gameweek's start: its gameweek has begun
 *  and isn't final, or went final before the match's kickoff, as a postponed match moved into it
 *  does (S05.54). Such a match is on until a read finds it at full time. */
export async function mayBeOnIn(ctx: QueryCtx, season: number): Promise<(match: Doc<"fixtures">) => boolean> {
  const starts = new Map((await startRowsOf(ctx, season)).map((row) => [row.gameweek, row]));
  return ({ gameweek, kickoff }) => {
    const start = gameweek === null ? undefined : starts.get(gameweek);
    return start !== undefined && kickoff !== null && (start.finalAt === undefined || kickoff > start.finalAt);
  };
}

/** The first gameweek of the newest season held that hasn't gone final (S14.41): the one under way,
 *  or the next to start. A man's no game mark is for it (Craig, 24 Dec 2026, on #2669: always for the
 *  next gameweek still to play). One with its every match called off is passed over once a later one
 *  has begun, whether its own start was recorded or not, as nextGameweek.ts's `nextByDeadlines`
 *  passes it (#413, #4425, #4587); the latest begun stays the one to play. Null once every gameweek
 *  has gone final, or while none is held. */
export async function gameweekStillToPlay(ctx: QueryCtx): Promise<number | null> {
  const season = await heldGameweeksSeason(ctx);
  if (season === undefined) return null;
  // Each begun gameweek's final moment, absent while it is under way.
  const begun = new Map((await startRowsOf(ctx, season)).map(({ gameweek, finalAt }) => [gameweek, finalAt]));
  const lastBegun = Math.max(0, ...begun.keys());
  // A gameweek called off whole after a read recorded it as begun never goes final, having no dated
  // match left: behind a later begun one it is passed over too (#4587). Only this season's kickoffs
  // count: last season's, held beside them for a while, reuse its gameweek numbers.
  const dated = new Set(
    (await heldKickoffs(ctx)).filter(({ kickoff }) => kickoff !== null && seasonStartYear(kickoff) === season).map(({ gameweek }) => gameweek),
  );
  const stillToPlay = (gameweek: number) =>
    begun.has(gameweek) ? begun.get(gameweek) === undefined && (dated.has(gameweek) || gameweek === lastBegun) : gameweek > lastBegun;
  const count = await seasonGameweekCount(ctx);
  for (let gameweek = 1; gameweek <= count; gameweek++) if (stillToPlay(gameweek)) return gameweek;
  return null;
}

/** The held row of a round a feed sent, or null: its own competition's and season's, never
 *  another's round of the same number. */
export function heldRound(ctx: QueryCtx, { competition, season, number }: Pick<Doc<"rounds">, "competition" | "season" | "number">): Promise<Doc<"rounds"> | null> {
  return ctx.db
    .query("rounds")
    .withIndex("by_competition_and_season_and_number", (q) => q.eq("competition", competition).eq("season", season).eq("number", number))
    .unique();
}
