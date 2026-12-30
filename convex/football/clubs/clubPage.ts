import { v } from "convex/values";
import { query, type QueryCtx } from "../../_generated/server";
import type { Doc } from "../../_generated/dataModel";
import { clubRecord, clubRow, scoreRead } from "../../schema";
import { takeAllOrThrow } from "../../shared/cappedRead";
import { memberOf } from "../../shared/leagueAccess";
import { inPremierLeague, PREMIER_LEAGUE } from "../../shared/competitions";
import { clubOf, clubsByCode, currentClubs, findClubByCode, type Club } from "./players";
import { RESULTS } from "../../table/standings";
import { clubPageOf, type HeldMatch } from "./clubFixtures";
import { NOT_LIVE, scoredFixtures, standingsOf } from "../competitionTable/standings";
import { scoreOnly } from "../matches/matchScores";

// A real club's page under Football (#1936; spec/18, Club pages): its header (`S18.7`: its table
// place, its last five results, its next match as an opponent card, and its stadium, capacity and
// manager, #1938) and its Fixtures tab
// (`S18.9`), one read per club and league. The league is the one the app is in: only its members
// read it.

const form = v.array(v.union(...RESULTS.map((result) => v.literal(result))));

const clubFixture = v.object({
  fixtureCode: v.number(),
  /** Null while a postponed match waits for a new date. */
  gameweek: v.union(v.number(), v.null()),
  kickoff: v.union(v.number(), v.null()),
  atHome: v.boolean(),
  opponent: clubRecord,
  /** Null until a feed's read has given its score; home's goals first. */
  score: v.union(scoreRead.omit("fixtureCode"), v.null()),
});

const clubPage = v.object({
  /** With its stadium, capacity and manager, each only where its row holds one. */
  club: clubRow,
  /** Its place in the table; null for a club no longer in it. */
  position: v.union(v.number(), v.null()),
  /** Its points in the table; null with no place there. */
  points: v.union(v.number(), v.null()),
  form,
  /** Its next match, and the opponent's place and form; null when none is left. */
  next: v.union(clubFixture.extend({ kickoff: v.number(), opponentPosition: v.union(v.number(), v.null()), opponentForm: form }), v.null()),
  /** Its matches this season, in kickoff order, any with no time yet last. */
  fixtures: v.array(clubFixture),
});

/** The club with `clubCode` as its page shows it; null while no club with the code is held in the
 *  Premier League. */
export const ofClub = query({
  args: { leagueId: v.id("leagues"), clubCode: v.number() },
  returns: v.union(clubPage, v.null()),
  handler: async (ctx, { leagueId, clubCode }) => {
    await memberOf(ctx, leagueId);
    const held = await findClubByCode(ctx, clubCode);
    if (held === null || !inPremierLeague(held)) return null;
    const scored = await scoredFixtures(ctx);
    const { rows } = await standingsOf(ctx, PREMIER_LEAGUE, NOT_LIVE);
    const tableClubs = new Map(rows.map(({ club, position, points }) => [club.code, { club, position, points }]));
    const current = new Map((await currentClubs(ctx)).map((each) => [each.code, clubOf(each)]));
    // Between seasons last season's matches are still held after next season's clubs are (#4828), so
    // a club gone down is named as its held row last named it.
    const heldClub = clubsByCode(ctx);
    const clubIn = (code: number): Promise<Club> => Promise.resolve(current.get(code) ?? heldClub(code));
    const markedAt = await abandonedAt(ctx);
    const matches: HeldMatch[] = await Promise.all(
      scored.map(async ({ fixture, score }) => ({
        fixtureCode: fixture.code,
        gameweek: fixture.gameweek,
        kickoff: fixture.kickoff,
        home: await clubIn(fixture.homeClubCode),
        away: await clubIn(fixture.awayClubCode),
        score: score === null ? null : scoreOnly(score),
        // A kickoff after the mark is a new date, so the match is to come again.
        abandoned: fixture.kickoff !== null && fixture.kickoff <= (markedAt.get(fixture.code) ?? Number.NEGATIVE_INFINITY),
      })),
    );
    return clubPageOf(clubWithDetailsOf(held), matches, (code) => tableClubs.get(code) ?? null);
  },
});

/** The most abandoned marks held, a handful a season. More throws, never a silent cut. */
const ABANDONED_MOST = 200;

/** When each abandoned match was marked so, by its code. */
async function abandonedAt(ctx: QueryCtx): Promise<Map<number, number>> {
  const marks = await takeAllOrThrow(
    ctx.db.query("abandonedMatches"),
    ABANDONED_MOST,
    `More than ${ABANDONED_MOST} matches are marked abandoned, so one could show as a club's next`,
  );
  return new Map(marks.map(({ fixtureCode, at }) => [fixtureCode, at]));
}

/** The club as its header names it (`S18.7`): with its stadium, capacity and manager, each left off
 *  where the row holds none, so the page greys it rather than make one up. */
function clubWithDetailsOf(held: Doc<"clubs">) {
  const { stadium, capacity, manager } = held;
  return {
    ...clubOf(held),
    ...(stadium !== undefined && { stadium }),
    ...(capacity !== undefined && { capacity }),
    ...(manager !== undefined && { manager }),
  };
}
