import { beforeEach, expect, test } from "vitest";
import { actingAs, ANN, BOB } from "../../support/convex/leagues.harness";
import { playerLeaves } from "../../support/convex/draftLists.harness";
import { tradesOf } from "../../support/convex/screenReads.harness";
import { ANNS_FIRST_DROP, PALMER, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";

// A man who has left the Premier League stays on his team, shown as "left" (spec/12 S12.4, spec/04
// S04.6; #4403): Trades says so of him in a squad on New offer and in an offer made after he went,
// so nobody trades for him unawares.

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

test("S12.4: the trades read says a man has left, in his squad and in an offer naming him", async () => {
  await playerLeaves(w.t, SAKA);
  await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);

  const { teams, offers } = await tradesOf(await actingAs(w.t, BOB), w.leagueId);
  const bobs = teams.find((team) => team.teamId === w.bobsTeam)!.players;
  expect(bobs.map(({ code, gone }) => ({ code, gone }))).toEqual(
    expect.arrayContaining([{ code: SAKA, gone: true }, { code: PALMER, gone: false }]),
  );
  expect(offers[0].gives.map(({ gone }) => gone)).toEqual([false]);
  expect(offers[0].gets.map(({ code, gone }) => ({ code, gone }))).toEqual([{ code: SAKA, gone: true }]);
});
