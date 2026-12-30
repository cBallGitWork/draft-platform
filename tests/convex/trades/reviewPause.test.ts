import { beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { REVIEW_MS } from "../../../convex/trades/tradeLimits";
import { refusals } from "../../../convex/shared/leagueAccess";
import { deletes, undoes } from "../../support/convex/leagueDeletion.harness";
import { COMMISSIONER, ANN, BOB, CAT, TEAM_1, TEAM_2, TEAM_3 } from "../../support/convex/leagues.harness";
import { elapse, expectRefused, pendingJobs } from "../../support/convex/test.harness";
import { offerClosedLetter } from "../../../convex/mail/tradeLetterWords";
import { playerSoldAbroad } from "../../support/convex/draftLists.harness";
import { nameOf } from "../../support/convex/lineupSquad.harness";
import { HOUR_MS } from "../../../convex/shared/time";
import { ANNS_FIRST_DROP, RICE, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";

// A trade's review while its league is frozen for deletion (#1493): the clock stops, and after an
// undo the review carries on with the time that was left (Craig, 11 Nov 2026: "The clock stops").

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

const undo = () => undoes(w.t, COMMISSIONER, w.leagueId);
const reviewOf = async () => (await w.offers())[0]?.review;

describe("a trade in review while its league is frozen (#1493)", () => {
  test("veto: it doesn't go through while frozen, and after an undo the commissioner has the time that was left", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await w.accept(BOB, offerId);
    const acceptedAt = Date.now();
    await elapse(w.t, HOUR_MS);
    await deletes(w.t, COMMISSIONER, w.leagueId);
    await expectRefused(w.block(COMMISSIONER, offerId), refusals.beingDeleted);

    // The review's 24 hours are up while the league is frozen: nothing moves.
    await elapse(w.t, acceptedAt + REVIEW_MS + HOUR_MS / 2 - Date.now());
    expect((await w.offers()).map(({ _id }) => _id)).toEqual([offerId]);
    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);

    await undo();
    expect((await reviewOf())?.endsAt).toBe(Date.now() + REVIEW_MS - HOUR_MS);

    // 22 hours on, there's still time to block it, and it is blocked.
    await elapse(w.t, 22 * HOUR_MS);
    await w.block(COMMISSIONER, offerId);
    expect(await w.offers()).toEqual([]);
    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
  });

  test("unblocked, it goes through once the time that was left is up, not before", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await w.accept(BOB, offerId);
    await elapse(w.t, 2 * HOUR_MS);
    await deletes(w.t, COMMISSIONER, w.leagueId);
    await elapse(w.t, 3 * HOUR_MS);
    await undo();

    await elapse(w.t, REVIEW_MS - 2 * HOUR_MS - 1);
    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
    await elapse(w.t, 2);
    expect(await w.offers()).toEqual([]);
    expect(await w.squadCodes(w.annsTeam)).toContain(SAKA);
  });

  test("vote: the votes cast before the freeze still count after the undo", async () => {
    await w.tradesAre({ review: "vote", deadline: null });
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await w.accept(BOB, offerId);
    await w.against(CAT, offerId);
    await elapse(w.t, 2 * HOUR_MS);
    await deletes(w.t, COMMISSIONER, w.leagueId);
    await expectRefused(w.takeBack(CAT, offerId), refusals.beingDeleted);
    // The review's 24 hours are up while the league is frozen.
    await elapse(w.t, REVIEW_MS - HOUR_MS);
    expect((await reviewOf())?.reviewer).toEqual({ kind: "vote", against: [CAT], asked: [CAT] });

    await undo();
    const endsAt = (await reviewOf())!.endsAt;
    expect(endsAt).toBe(Date.now() + REVIEW_MS - 2 * HOUR_MS);
    // As the scheduler fires it: blocking cancels the job running it, which convex-test refuses.
    vi.setSystemTime(endsAt);
    await w.t.mutation(internal.trades.tradeReview.finish, { offerId });
    expect(await w.offers()).toEqual([]);
    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
    expect(await w.squadCodes(w.catsTeam)).toContain(RICE);
  });
});

describe("a player who leaves the Premier League while his league is frozen (#4350)", () => {
  test("on undo, his trade in review and his open offer are cancelled, both managers told, before the clock restarts (S08.25)", async () => {
    await w.offer(CAT, w.bobsTeam, [RICE], [SAKA]);
    await w.annTradesForSaka();
    await deletes(w.t, COMMISSIONER, w.leagueId);
    await playerSoldAbroad(w.t, SAKA);
    // The sync leaves a frozen league alone, so both still stand.
    expect(await w.offers()).toHaveLength(2);

    await undo();

    expect(await w.offers()).toEqual([]);
    expect(await pendingJobs(w.t, internal.trades.tradeReview.finish)).toEqual([]);
    for (const [from, to, fromTeamName, gives] of [
      [ANN, BOB, TEAM_1, ANNS_FIRST_DROP],
      [CAT, BOB, TEAM_3, RICE],
    ] as const) {
      const cancelled = offerClosedLetter(
        { fromTeamName, toTeamName: TEAM_2, gives: [nameOf(gives)], gets: [nameOf(SAKA)], note: null },
        { why: "leftPremierLeague", playerName: nameOf(SAKA) },
      );
      for (const email of [from, to]) expect(await w.lettersTo(email)).toContainEqual(cancelled);
    }
    expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
    expect(await w.squadCodes(w.annsTeam)).toContain(ANNS_FIRST_DROP);
    expect(await w.squadCodes(w.catsTeam)).toContain(RICE);
  });
});

describe("an open offer while its league is frozen (#1493)", () => {
  test("one due at a deadline waits, and closes at the first check after an undo", async () => {
    await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await w.gameweekEnds(5);
    await deletes(w.t, COMMISSIONER, w.leagueId);
    await w.closeDue();
    expect(await w.offers()).toHaveLength(1);

    await undo();
    await w.closeDue();
    expect(await w.offers()).toEqual([]);
  });
});
