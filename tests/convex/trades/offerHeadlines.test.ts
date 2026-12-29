import { beforeEach, expect, test } from "vitest";
import { ANN, BOB } from "../../support/convex/leagues.harness";
import { nameOf } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, PALMER, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";

// An offer's Mail headline names what goes each way, the offering team's side first, as the
// approved Mail picture does ("Trade offer: Salah for Palmer and Kerkez"; #4517), so two offers
// between the same teams can be told apart without opening them.

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

test("two offers between the same teams have different headlines", async () => {
  await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
  await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [PALMER]);

  const offers = (await w.subjectsTo(BOB)).filter((subject) => subject.startsWith("Trade offer: "));
  expect(offers).toEqual(expect.arrayContaining([`Trade offer: ${nameOf(ANNS_FIRST_DROP)} for ${nameOf(SAKA)}`, `Trade offer: ${nameOf(ANNS_FIRST_DROP)} for ${nameOf(PALMER)}`]));
  expect(offers).toHaveLength(2);
});

test("a side giving nobody still reads as a sentence, open and closed", async () => {
  const { offerId } = await w.offer(ANN, w.bobsTeam, [], [SAKA]);
  await w.withdraw(ANN, offerId);

  const subjects = await w.subjectsTo(BOB);
  expect(subjects).toContain(`Trade offer: nothing for ${nameOf(SAKA)}`);
  expect(subjects).toContain(`Offer closed: nothing for ${nameOf(SAKA)}`);
});
