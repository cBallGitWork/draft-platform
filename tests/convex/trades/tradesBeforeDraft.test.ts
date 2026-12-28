import { beforeEach, describe, expect, test } from "vitest";
import { offerRefusals } from "../../../convex/trades/tradeOffers";
import { ANN, BOB } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, PALMER, RICE, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";

// No player trades until the draft is over (S08.7): before it starts as well as while it is live,
// though the commissioner has put players on teams by hand. A pick trade is the one trade before
// the draft starts (spec/04; tradePicks.test.ts's "a pick swap").

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

/** The league's draft back to not started, its squads still the commissioner's. */
const draftNotStarted = () =>
  w.t.run(async (ctx) => {
    const draft = await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", w.leagueId)).unique();
    await ctx.db.patch("drafts", draft!._id, { started: undefined });
  });

describe("before the draft starts (S08.7)", () => {
  test("S08.7: a player offer, a counter and an accept are refused", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await draftNotStarted();
    await expectRefused(w.offer(ANN, w.catsTeam, [], [RICE]), offerRefusals.beforeDraft);
    await expectRefused(w.counter(BOB, offerId, [PALMER], [ANNS_FIRST_DROP]), offerRefusals.beforeDraft);
    await expectRefused(w.accept(BOB, offerId), offerRefusals.beforeDraft);
  });

  test("S08.7: once the draft is over, a player trade goes through", async () => {
    await w.annTradesForSaka();
    expect(await w.offers()).toEqual([expect.objectContaining({ review: expect.anything() })]);
  });
});
