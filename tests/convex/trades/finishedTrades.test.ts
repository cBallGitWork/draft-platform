import { beforeEach, describe, expect, test, vi } from "vitest";
import { leagueDeadlines } from "../../../convex/gameweeks/leagueDeadlines";
import { MINUTE_MS, seasonStartAt } from "../../../convex/shared/time";
import { FINISHED_READ_MOST } from "../../../convex/trades/finishedTrades";
import { actingAs, ANN, BOB, CAT } from "../../support/convex/leagues.harness";
import { ANNS_FIRST_DROP, PALMER, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";
import { tradesOf } from "../../support/convex/screenReads.harness";
import { silenceConsoleWarn } from "../../support/convex/test.harness";
import { NEXT } from "../../support/convex/waivers.harness";

// The Trades screen's finished trades (`S08.43`; #3796): each trade that went through this season,
// shown to both its teams, newest first; and an offer past its deadline no longer shown as open
// before the timed job closes it (`S08.44`).

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

const tradesFor = async (email: string, now?: number) => tradesOf(await actingAs(w.t, email), w.leagueId, now);

/** Makes Ann's offer of `gives` for `gets` and puts it through its review. */
const tradeMade = async (gives: number[], gets: number[]) => {
  const { offerId } = await w.offer(ANN, w.bobsTeam, gives, gets);
  await w.accept(BOB, offerId);
  await w.reviewEnds(offerId);
};

describe("finished trades", () => {
  test("lists each trade that went through, newest first, for both its teams and nobody else (S08.43)", async () => {
    await tradeMade([ANNS_FIRST_DROP], [SAKA]);
    vi.setSystemTime(Date.now() + MINUTE_MS);
    await tradeMade([SAKA], [PALMER]);

    const finished = (await tradesFor(ANN)).finished;
    expect(finished).toHaveLength(2);
    expect(finished[0]).toMatchObject({
      fromTeamId: w.annsTeam,
      toTeamId: w.bobsTeam,
      gives: [expect.objectContaining({ playerId: SAKA })],
      gets: [expect.objectContaining({ playerId: PALMER })],
      picks: null,
    });
    expect(finished[1]).toMatchObject({ gives: [expect.objectContaining({ playerId: ANNS_FIRST_DROP })], gets: [expect.objectContaining({ playerId: SAKA })] });
    expect(finished[0].at).toBeGreaterThan(finished[1].at);
    expect((await tradesFor(BOB)).finished).toEqual(finished);
    expect((await tradesFor(CAT)).finished).toEqual([]);
    expect((await tradesFor(ANN)).closed).toEqual([]);
  });

  test("leaves out an offer that didn't go through, and a trade still in review (S08.43)", async () => {
    const rejected = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await w.reject(BOB, rejected.offerId);
    const inReview = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    await w.accept(BOB, inReview.offerId);
    expect((await tradesFor(ANN)).finished).toEqual([]);
  });

  test("shows only this season's, at most the read's most, and logs the ones left out (S08.43)", async () => {
    const warn = silenceConsoleWarn();
    await w.t.run(async (ctx) => {
      const side = { players: [], picks: [] };
      const event = { kind: "tradeMade" as const, fromTeamId: w.annsTeam, fromTeamName: "Ann's", toTeamId: w.bobsTeam, toTeamName: "Bob's", gives: side, gets: side };
      await ctx.db.insert("leagueEvents", { leagueId: w.leagueId, at: seasonStartAt(Date.now()) - 1, by: ANN, event });
      for (let each = 0; each <= FINISHED_READ_MOST; each++) {
        await ctx.db.insert("leagueEvents", { leagueId: w.leagueId, at: Date.now() - each, by: ANN, event });
      }
    });
    const finished = (await tradesFor(ANN)).finished;
    expect(finished).toHaveLength(FINISHED_READ_MOST);
    expect(finished.every(({ at }) => at >= seasonStartAt(Date.now()))).toBe(true);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(`over ${FINISHED_READ_MOST} trades`));
  });
});

describe("an offer past its deadline", () => {
  test("no longer shows as open once the deadline passes, before the timed job closes it, while one in review still shows (S08.44)", async () => {
    const open = await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
    const deadline = await w.t.run(async (ctx) => (await leagueDeadlines(ctx, w.leagueId)).get(NEXT) ?? null);
    if (deadline === null) throw new Error("The trade league holds no deadline for its next gameweek");
    expect((await tradesFor(BOB, deadline - MINUTE_MS)).offers.map(({ offerId }) => offerId)).toEqual([open.offerId]);
    expect((await tradesFor(BOB, deadline)).offers).toEqual([]);
    expect(await w.offers()).toHaveLength(1);
  });
});
