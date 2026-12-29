import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { gameweekFixtures, playsIn, roundFixtures, seasonFixtures } from "../football/matches/fixtures";
import { startRowsOf } from "../gameweeks/gameweekStarts";
import { kickedOffGameweeks } from "../gameweeks/leagueDeadlines";
import { finishedSeasonOf } from "../gameweeks/passedDeadlines";
import { takeAllOrThrow } from "../shared/cappedRead";
import { premierLeagueOnly } from "../shared/competitions";

// The player card's game log keeps a row for each gameweek his club had no match in (spec/12, The
// player card: "A postponed or blank gameweek keeps its row, saying so"; #4164): a match postponed
// out of its round stands in that round, dated again or not, and a gameweek with none says so.

/** The most postponed matches waiting for a date the card reads: a season has a handful. More
 *  throws, never a silent cut. Claude's choice, not yet Craig's. */
const POSTPONED_MOST = 100;

const WHY = "a player card's game log would miss a row";

/** A postponed match of his club and the gameweek its row stands in, null where no feed gave its
 *  round and it has no gameweek. */
type PostponedRow = { fixture: Doc<"fixtures">; gameweek: number | null };

/** The league's season as the card reads it: its gameweeks under way or over, a round's matches, a
 *  gameweek's, and a club's still waiting for a date. */
type SeasonReads = {
  begun: number[];
  round: (round: number) => Promise<Doc<"fixtures">[]>;
  gameweek: (gameweek: number) => Promise<Doc<"fixtures">[]>;
  waiting: (clubCode: number) => Promise<Doc<"fixtures">[]>;
};

/** The season the feed sends, or once the league's is over its own, all dropped since, never a
 *  later season's under the same numbers (`finishedSeasonOf`, #4348, #4393). A finished season's
 *  matches are those with a kickoff in it, so none of them is read as waiting for a date. */
async function seasonReadsOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<SeasonReads> {
  const finished = await finishedSeasonOf(ctx, leagueId);
  if (finished === null) {
    return {
      begun: await kickedOffGameweeks(ctx),
      round: (round) => roundFixtures(ctx, round, WHY),
      gameweek: (gameweek) => gameweekFixtures(ctx, gameweek, WHY),
      waiting: (clubCode) => waitingFixtures(ctx, clubCode),
    };
  }
  const season = await seasonFixtures(ctx, finished, WHY);
  return {
    begun: (await startRowsOf(ctx, finished)).map(({ gameweek }) => gameweek),
    round: async (round) => season.filter((fixture) => fixture.round === round),
    gameweek: async (gameweek) => season.filter((fixture) => fixture.gameweek === gameweek),
    waiting: async () => [],
  };
}

/** His club's postponed matches and the gameweeks it had no match in, newest first. Each gameweek
 *  under way or over that `played` (the gameweeks of his matches) leaves out is read: the club's
 *  match the feed put in that round, if it sits in a later gameweek or none now, is postponed from
 *  it; with none there, nor in its gameweek, the club had no match. A match brought forward leaves
 *  its round as no match. Every other match waiting for a new date (no kickoff time) is postponed
 *  from its round, or its own gameweek, as it stands. Each read is of the league's season (`seasonReadsOf`). */
export async function gapsOf(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  clubCode: number,
  played: ReadonlySet<number | null>,
): Promise<{ postponed: PostponedRow[]; noMatch: number[] }> {
  const reads = await seasonReadsOf(ctx, leagueId);
  const begun = reads.begun.filter((gameweek) => !played.has(gameweek)).toSorted((one, other) => other - one);
  const read = await Promise.all(
    begun.map(async (gameweek): Promise<PostponedRow | number | null> => {
      const own = (await reads.round(gameweek)).find((fixture) => playsIn(fixture, clubCode));
      if (own !== undefined && own.gameweek === gameweek) return null;
      if (own !== undefined && (own.gameweek === null || own.gameweek > gameweek)) return { fixture: own, gameweek };
      return (await reads.gameweek(gameweek)).some((fixture) => playsIn(fixture, clubCode)) ? null : gameweek;
    }),
  );
  const postponed = read.filter((each): each is PostponedRow => each !== null && typeof each === "object");
  const placed = new Set(postponed.map(({ fixture }) => fixture.code));
  const waiting = (await reads.waiting(clubCode)).filter(({ code }) => !placed.has(code));
  return {
    postponed: [...postponed, ...waiting.map((fixture) => ({ fixture, gameweek: fixture.round ?? fixture.gameweek }))],
    noMatch: read.filter((each): each is number => typeof each === "number"),
  };
}

/** His club's matches postponed and not yet given a new date: held, with no kickoff time
 *  (heldMatches.ts's isPostponed). */
async function waitingFixtures(ctx: QueryCtx, clubCode: number): Promise<Doc<"fixtures">[]> {
  const waiting = await takeAllOrThrow(
    ctx.db.query("fixtures").withIndex("by_droppedAt_and_kickoff", (q) => q.eq("droppedAt", undefined).eq("kickoff", null)).filter(premierLeagueOnly),
    POSTPONED_MOST,
    `More than ${POSTPONED_MOST} matches wait for a new date, so a player card's postponed matches would be cut short`,
  );
  return waiting.filter((fixture) => playsIn(fixture, clubCode));
}
