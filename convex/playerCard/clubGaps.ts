import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { gameweekFixtures, playsIn, roundFixtures } from "../football/matches/fixtures";
import { heldKickoffs } from "../gameweeks/gameweekKickoffs";
import { recordedGameweeksOf } from "../gameweeks/gameweekStarts";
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
export type PostponedRow = { fixture: Doc<"fixtures">; gameweek: number | null };

/** His club's postponed matches and the gameweeks it had no match in, newest first. Each gameweek
 *  under way or over that `played` (the gameweeks of his matches) leaves out is read: the club's
 *  match the feed put in that round, if it sits in a later gameweek or none now, is postponed from
 *  it; with none there, nor in its gameweek, the club had no match. A match brought forward leaves
 *  its round as no match. Every other match waiting for a new date (no kickoff time) is postponed
 *  from its round, or its own gameweek, as it stands. */
export async function gapsOf(ctx: QueryCtx, clubCode: number, played: ReadonlySet<number | null>): Promise<{ postponed: PostponedRow[]; noMatch: number[] }> {
  const begun = [...(await recordedGameweeksOf(ctx, await heldKickoffs(ctx))).keys()].filter((gameweek) => !played.has(gameweek)).toSorted((one, other) => other - one);
  const read = await Promise.all(
    begun.map(async (gameweek): Promise<PostponedRow | number | null> => {
      const own = (await roundFixtures(ctx, gameweek, WHY)).find((fixture) => playsIn(fixture, clubCode));
      if (own !== undefined && own.gameweek === gameweek) return null;
      if (own !== undefined && (own.gameweek === null || own.gameweek > gameweek)) return { fixture: own, gameweek };
      return (await gameweekFixtures(ctx, gameweek, WHY)).some((fixture) => playsIn(fixture, clubCode)) ? null : gameweek;
    }),
  );
  const postponed = read.filter((each): each is PostponedRow => each !== null && typeof each === "object");
  const placed = new Set(postponed.map(({ fixture }) => fixture.code));
  const waiting = (await waitingFixtures(ctx, clubCode)).filter(({ code }) => !placed.has(code));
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
