import { beforeEach, describe, expect, test } from "vitest";
import { offerRefusals } from "../../../convex/trades/tradeOffers";
import { actingAs, ANN, BOB } from "../../support/convex/leagues.harness";
import { nameOf } from "../../support/convex/lineupSquad.harness";
import { tradesOf } from "../../support/convex/screenReads.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, PALMER, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";

// A player with no position in a trade (spec/08, S08.37; Craig, 2 and 10 Dec 2026, on #2801):
// hidden from the trade screen, never greyed out; an offer naming him is refused, and an open offer
// made before he lost his position can't be accepted, each saying why; his squad keeps him.

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

const squadShown = async (email: string, teamId: TradeLeague["bobsTeam"]) => {
  const { teams } = await tradesOf(await actingAs(w.t, email), w.leagueId);
  return teams.find((team) => team.teamId === teamId)!.players.map(({ playerId }) => playerId);
};

describe("a player with no position (S08.37)", () => {
  test("S08.37: is hidden from the trade screen, to his own manager and the others, but stays in his squad", async () => {
    await w.losesPosition(SAKA);
    expect(await squadShown(ANN, w.bobsTeam)).toEqual([PALMER]);
    expect(await squadShown(BOB, w.bobsTeam)).toEqual([PALMER]);
    expect(await w.squadIds(w.bobsTeam)).toContain(SAKA);
  });

  test("S08.37: can't be offered, on either side", async () => {
    await w.losesPosition(SAKA);
    await expectRefused(w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]), offerRefusals.noPosition(nameOf(SAKA)));
    await expectRefused(w.offer(BOB, w.annsTeam, [SAKA], [ANNS_FIRST_DROP]), offerRefusals.noPosition(nameOf(SAKA)));
    expect(await w.offers()).toEqual([]);
  });

  test("S08.37: an offer made before he lost his position can't be accepted, saying why", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await w.losesPosition(SAKA);
    await expectRefused(w.accept(BOB, offerId), offerRefusals.noPosition(nameOf(SAKA)));
    expect((await w.offers())[0].review).toBeUndefined();
    expect(await w.squadIds(w.bobsTeam)).toContain(SAKA);
  });

  test("S08.37: can't be put in a counter", async () => {
    const { offerId } = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [PALMER]);
    await w.losesPosition(SAKA);
    await expectRefused(w.counter(BOB, offerId, [SAKA], [ANNS_FIRST_DROP]), offerRefusals.noPosition(nameOf(SAKA)));
  });
});
