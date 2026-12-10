import { beforeEach, expect, test } from "vitest";
import { ANN, BOB, CAT, MANAGER_GOES, managerGoes, TEAM_1 } from "../../support/convex/leagues.harness";
import { ANNS_FIRST_DROP, PALMER, RICE, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";

// spec/13, Leaving, S13.3 (Craig, 14 Nov 2026, on #2202): a manager removed or leaving mid-season has
// his trade offers, sent and received, cancelled, and the other side gets a Mail letter. The rest of
// S13.3 is tested where it lives: his claims withdrawn in tests/convex/waivers/waiverClaims.test.ts,
// his lineup kept legal by the auto team in tests/convex/lineup/autoTeam.test.ts ("a team with no manager").

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

test.each(MANAGER_GOES)("a manager %s mid-season: his offers, sent and received, close with a letter to the other side; others stay open (S13.3, S25.9)", async (how) => {
  await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
  await w.offer(CAT, w.annsTeam, [RICE], []);
  const { offerId: othersOffer } = await w.offer(CAT, w.bobsTeam, [RICE], [PALMER]);
  await managerGoes(w.t, how, w.leagueId, w.annsTeam, ANN);

  expect((await w.offers()).map(({ _id }) => _id)).toEqual([othersOffer]);
  for (const email of [BOB, CAT]) {
    expect(await w.lettersTo(email)).toContainEqual(expect.objectContaining({ body: expect.stringMatching(new RegExp(`^${TEAM_1} is now in Away mode`)) }));
  }
});
