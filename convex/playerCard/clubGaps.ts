import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { hasLeft } from "../football/clubs/players";
import { fixtureByCode, gameweekFixtures, heldFixturesSeason, playsIn, roundFixtures, seasonFixtures } from "../football/matches/fixtures";
import { kickedOffStarts } from "../gameweeks/leagueDeadlines";
import { finishedSeasonOf } from "../gameweeks/passedDeadlines";
import { takeAllOrThrow } from "../shared/cappedRead";
import { premierLeagueOnly } from "../shared/competitions";
import { playerRecords } from "../stats/seasonRecords";

// The player card's game log keeps a row for each gameweek his club had no match in (spec/12, The
// player card: "A postponed or blank gameweek keeps its row, saying so"; #4164): a match postponed
// out of its round stands in that round, dated again or not, and a gameweek with none says so. His
// club is the one he was at that week, off his own match records (#4407).

/** The most postponed matches waiting for a date the card reads: a season has a handful. More
 *  throws, never a silent cut. Claude's choice, not yet Craig's. */
const POSTPONED_MOST = 100;

const WHY = "a player card's game log would miss a row";
/** What reading only some of his records would cut short (`playerRecords`). */
const CUT_SHORT = "game log's missed weeks";

/** A postponed match of his club and the gameweek its row stands in, null where no feed gave its
 *  round and it has no gameweek. */
type PostponedRow = { fixture: Doc<"fixtures">; gameweek: number | null };

/** One of his match records, as `clubsByGameweek` reads it: its match's gameweek, and the club his
 *  record says he was at. */
type ClubRecord = { gameweek: number | null; clubCode?: number };

/** The league's season as the card reads it: its gameweeks under way or over, each with its first
 *  kickoff, a round's matches, a gameweek's, a club's still waiting for a date, and a player's
 *  records in it. */
type SeasonReads = {
  begun: Map<number, number>;
  round: (round: number) => Promise<Doc<"fixtures">[]>;
  gameweek: (gameweek: number) => Promise<Doc<"fixtures">[]>;
  waiting: (clubCode: number) => Promise<Doc<"fixtures">[]>;
  records: (playerCode: number) => Promise<ClubRecord[]>;
};

/** The season the feed sends, or once the league's is over its own, all dropped since, never a
 *  later season's under the same numbers (`finishedSeasonOf`, #4348, #4393). A finished season's
 *  matches are those with a kickoff in it, so none of them is read as waiting for a date. */
async function seasonReadsOf(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<SeasonReads> {
  const finished = await finishedSeasonOf(ctx, leagueId);
  if (finished === null) {
    const held = await heldFixturesSeason(ctx);
    return {
      begun: await kickedOffStarts(ctx),
      round: (round) => roundFixtures(ctx, round, WHY),
      gameweek: (gameweek) => gameweekFixtures(ctx, gameweek, WHY),
      waiting: (clubCode) => waitingFixtures(ctx, clubCode),
      records: async (playerCode) =>
        held === null ? [] : clubRecords(await playerRecords(ctx, playerCode, held, CUT_SHORT), async (code) => (await fixtureByCode(ctx, code))?.gameweek ?? null),
    };
  }
  const season = await seasonFixtures(ctx, finished, WHY);
  const gameweekOf = new Map(season.map((fixture) => [fixture.code, fixture.gameweek]));
  return {
    begun: await kickedOffStarts(ctx, finished),
    round: async (round) => season.filter((fixture) => fixture.round === round),
    gameweek: async (gameweek) => season.filter((fixture) => fixture.gameweek === gameweek),
    waiting: async () => [],
    records: async (playerCode) => clubRecords(await playerRecords(ctx, playerCode, finished, CUT_SHORT), async (code) => gameweekOf.get(code) ?? null),
  };
}

/** His records, each at its match's gameweek (`gameweekOf`), with the club it names. */
const clubRecords = (records: readonly Doc<"playerMatchStats">[], gameweekOf: (fixtureCode: number) => Promise<number | null>) =>
  Promise.all(records.map(async ({ fixtureCode, clubCode }) => ({ gameweek: await gameweekOf(fixtureCode), clubCode })));

/** The club he was at in a gameweek, or null where he was at none in the league. `LATEST` asks for
 *  the week after all of them, where a match with neither a round nor a gameweek stands. */
type ClubAt = (gameweek: number) => number | null;
const LATEST = Number.POSITIVE_INFINITY;

/** Whether a gameweek began after the sync first held him at his club now (`clubSince`), each
 *  gameweek not yet begun after it; null where it never dated his club. */
type MovedIn = (gameweek: number) => boolean;
const movedInOf = (clubSince: number | undefined, begun: ReadonlyMap<number, number>): MovedIn | null =>
  clubSince === undefined ? null : (gameweek) => (begun.get(gameweek) ?? LATEST) >= clubSince;

/** Whether a gameweek began before the sync saw him come to the league mid-season (`arrivedAt`,
 *  #4806); never for a man it never saw arrive, whatever clubs he moved between. */
type BeforeArrival = (gameweek: number) => boolean;
const beforeArrivalOf = (arrivedAt: number | undefined, begun: ReadonlyMap<number, number>): BeforeArrival => (gameweek) =>
  arrivedAt !== undefined && (begun.get(gameweek) ?? LATEST) < arrivedAt;

/** The club he was at in each gameweek, off the clubs on his match records this season (spec/14
 *  `S14.20`: each past match holds the club he was at that day; #4407): a week between two of his
 *  records is the earlier one's club, so a man who moves is his old club's until he plays for the
 *  new one, or until the sync first held him there (`movedIn`, #4503): from then on, his club now.
 *  A man the sync never saw arrive was at his first record's club from the season's start, a later
 *  move or not (#4806), or at his club now while he has no record and no date (#4638); one it saw
 *  arrive is at none in a week before he came and before his first record (`beforeArrival`). None
 *  after his last once he has left the league (`stillHere` false). A record kept before its club
 *  was (#502) counts for `clubCode`, his club now. */
function clubsByGameweek(records: readonly ClubRecord[], clubCode: number, stillHere: boolean, movedIn: MovedIn | null, beforeArrival: BeforeArrival): ClubAt {
  const held = records
    .flatMap(({ gameweek, clubCode: at }) => (gameweek === null ? [] : [{ gameweek, clubCode: at ?? clubCode }]))
    .toSorted((one, other) => one.gameweek - other.gameweek);
  const first = held.at(0);
  const last = held.at(-1);
  return (gameweek) => {
    if (stillHere && (movedIn === null ? first === undefined : movedIn(gameweek))) return clubCode;
    if (first === undefined || last === undefined) return null;
    if (gameweek < first.gameweek) return beforeArrival(gameweek) ? null : first.clubCode;
    if (gameweek > last.gameweek && !stillHere) return null;
    return held.findLast((record) => record.gameweek <= gameweek)?.clubCode ?? null;
  };
}

/** His postponed matches and the gameweeks his club had no match in, newest first, each week judged
 *  by the club he was at then (`clubsByGameweek`), a week at none left out. Each gameweek
 *  under way or over that `played` (the gameweeks of his matches) leaves out is read: that club's
 *  match the feed put in that round, if it sits in a later gameweek or none now, is postponed from
 *  it; with none there, nor in its gameweek, the club had no match. A match brought forward leaves
 *  its round as no match. Every other match waiting for a new date (no kickoff time) is postponed
 *  from its round, or its own gameweek, as it stands, where he was at that club then. Each read is
 *  of the league's season (`seasonReadsOf`). */
export async function gapsOf(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  player: Doc<"players">,
  played: ReadonlySet<number | null>,
): Promise<{ postponed: PostponedRow[]; noMatch: number[] }> {
  const reads = await seasonReadsOf(ctx, leagueId);
  const begunAt = reads.begun;
  const clubAt = clubsByGameweek(await reads.records(player.code), player.clubCode, !hasLeft(player), movedInOf(player.clubSince, begunAt), beforeArrivalOf(player.arrivedAt, begunAt));
  const begun = [...reads.begun.keys()].filter((gameweek) => !played.has(gameweek)).toSorted((one, other) => other - one);
  const read = await Promise.all(
    begun.map(async (gameweek): Promise<PostponedRow | number | null> => {
      const clubCode = clubAt(gameweek);
      if (clubCode === null) return null;
      const own = (await reads.round(gameweek)).find((fixture) => playsIn(fixture, clubCode));
      if (own !== undefined && own.gameweek === gameweek) return null;
      if (own !== undefined && (own.gameweek === null || own.gameweek > gameweek)) return { fixture: own, gameweek };
      return (await reads.gameweek(gameweek)).some((fixture) => playsIn(fixture, clubCode)) ? null : gameweek;
    }),
  );
  const postponed = read.filter((each): each is PostponedRow => each !== null && typeof each === "object");
  const placed = new Set(postponed.map(({ fixture }) => fixture.code));
  const clubs = new Set([...reads.begun.keys(), LATEST].map(clubAt).filter((each) => each !== null));
  const waitingAt = async (clubCode: number) =>
    (await reads.waiting(clubCode)).filter((fixture) => !placed.has(fixture.code) && clubAt(fixture.round ?? fixture.gameweek ?? LATEST) === clubCode);
  const waiting = (await Promise.all([...clubs].map(waitingAt))).flat();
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
