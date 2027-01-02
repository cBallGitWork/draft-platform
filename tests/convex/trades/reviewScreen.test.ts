import { beforeEach, describe, expect, test } from "vitest";
import { REVIEW_MS } from "../../../convex/trades/tradeLimits";
import { draftStarted } from "../../support/convex/draft.harness";
import { addManager, COMMISSIONER, MANAGERS, ANN, BOB, CAT } from "../../support/convex/leagues.harness";
import { nameOf } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";
import { noDraft } from "../../support/convex/waivers.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// The Offers tab's To review group (#383; Craig, 10 Nov 2026; S08.2, S08.4): the trades in review the caller
// reviews, what he may do to each, and only his own vote, never the count.

const DAN = MANAGERS[3];

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

const annTradesForSaka = () => w.annTradesForSaka("Fancy it?");

describe("under a commissioner veto", () => {
  test("the commissioner, with no team of his own, sees the trade to Block, both sides and when the review ends", async () => {
    const offerId = await annTradesForSaka();

    expect(await w.toReview(COMMISSIONER)).toEqual([
      expect.objectContaining({
        offerId,
        fromTeamName: teamNumbered(1),
        toTeamName: teamNumbered(2),
        gives: [expect.objectContaining({ playerId: ANNS_FIRST_DROP, name: nameOf(ANNS_FIRST_DROP) })],
        gets: [expect.objectContaining({ playerId: SAKA })],
        picks: null,
        note: "Fancy it?",
        reviewEndsAt: Date.now() + REVIEW_MS,
        draft: null,
        yours: "block",
      }),
    ]);
  });

  test("nobody else reviews it, the two in it included", async () => {
    await annTradesForSaka();
    for (const email of [ANN, BOB, CAT]) expect(await w.toReview(email)).toEqual([]);
  });

  test("an open offer isn't in review", async () => {
    await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    expect(await w.toReview(COMMISSIONER)).toEqual([]);
  });
});

describe("under a league vote", () => {
  beforeEach(async () => {
    await w.tradesAre({ review: "vote", deadline: null });
    await noDraft(w.t, w.leagueId);
    await addManager(w.t, w.leagueId, DAN);
    await draftStarted(w.t, w.leagueId, w.teams);
  });

  test("each voter sees Against, then Take back once he has voted, and never anyone else's vote", async () => {
    const offerId = await annTradesForSaka();
    expect((await w.toReview(CAT)).map(({ yours }) => yours)).toEqual(["against"]);

    await w.against(CAT, offerId);
    expect((await w.toReview(CAT)).map(({ yours }) => yours)).toEqual(["takeBack"]);
    expect((await w.toReview(DAN)).map(({ yours }) => yours)).toEqual(["against"]);
    expect(await w.toReview(COMMISSIONER)).toEqual([]);
    expect(await w.toReview(ANN)).toEqual([]);
  });
});

describe("every trade in review, for League settings (S08.30)", () => {
  test("S08.30: under a veto, the commissioner sees the trade, its teams and its end, and it opens, as he reviews it", async () => {
    const offerId = await annTradesForSaka();

    expect(await w.inReview(COMMISSIONER)).toEqual([
      { offerId, fromTeamName: teamNumbered(1), toTeamName: teamNumbered(2), reviewEndsAt: Date.now() + REVIEW_MS, draft: null, opens: true },
    ]);
  });

  test("S08.30: under a vote, the commissioner with no team sees it too, though it doesn't open, as he has no vote", async () => {
    await w.tradesAre({ review: "vote", deadline: null });
    await noDraft(w.t, w.leagueId);
    await addManager(w.t, w.leagueId, DAN);
    await draftStarted(w.t, w.leagueId, w.teams);
    const offerId = await annTradesForSaka();

    expect(await w.inReview(COMMISSIONER)).toEqual([expect.objectContaining({ offerId, opens: false })]);
  });

  test("S08.30: an open offer isn't in review", async () => {
    await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);

    expect(await w.inReview(COMMISSIONER)).toEqual([]);
  });
});
