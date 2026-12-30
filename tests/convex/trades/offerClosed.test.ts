import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { draftStarted } from "../../support/convex/draft.harness";
import { leagueWithPeople } from "../../support/convex/leagueDeletion.harness";
import { actingAs, addManager, ANN, BOB, CAT, DAN } from "../../support/convex/leagues.harness";
import { passNextDeadline } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";
import { noDraft } from "../../support/convex/waivers.harness";

// Whether the offer a Trades address names has closed (#4634): Trades says "That offer has closed."
// only then (#4465), never for a trade still in review that the reader can't act on, nor for an
// offer of another league left in the address after a switch.

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
  await w.tradesAre({ review: "vote", deadline: null });
});

const closedFor = async (email: string, offerId: Id<"tradeOffers"> | string, leagueId = w.leagueId) =>
  (await actingAs(w.t, email)).query(api.trades.tradeScreen.offerClosed, { leagueId, offerId });

describe("whether an offer an address names has closed (S16.2)", () => {
  test("S16.2: an open offer hasn't; once rejected it has", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    expect(await closedFor(BOB, offerId)).toBe(false);
    await w.reject(BOB, offerId);
    expect(await closedFor(BOB, offerId)).toBe(true);
  });

  test("S16.2: a trade still in review hasn't, though a voter in Away mode has no vote on it", async () => {
    // Dan takes a fourth team, so Cat still votes while he is away.
    await noDraft(w.t, w.leagueId);
    const dansTeam = await addManager(w.t, w.leagueId, DAN);
    await draftStarted(w.t, w.leagueId, w.teams);
    await (await actingAs(w.t, DAN)).mutation(api.lineup.autoTeam.set, { leagueId: w.leagueId, teamId: dansTeam, on: true });
    const offerId = await w.annTradesForSaka();
    expect(await w.toReview(CAT)).not.toEqual([]);
    expect(await w.toReview(DAN)).toEqual([]);
    expect(await closedFor(DAN, offerId)).toBe(false);
  });

  test("S16.2: an unanswered offer past its deadline has, before the timed job clears it", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await passNextDeadline(w.t);
    expect((await w.offers()).map(({ _id }) => _id)).toContain(offerId);
    expect(await closedFor(BOB, offerId)).toBe(true);
  });

  test("S16.1 S16.2: another league's open offer, asked for in this one, hasn't", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    const otherLeague = await leagueWithPeople(w.t, "Work League");
    expect(await closedFor(ANN, offerId, otherLeague)).toBe(false);
  });

  test("S16.2: a garbled offer in the address, or another table's id, reads as closed", async () => {
    expect(await closedFor(BOB, "abc")).toBe(true);
    expect(await closedFor(BOB, w.leagueId)).toBe(true);
  });
});
