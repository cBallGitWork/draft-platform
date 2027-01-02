import { expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { DAY_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { offerRefusals } from "../../../convex/trades/tradeOffers";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { actingAs, ANN, BOB, CAT, COMMISSIONER } from "../../support/convex/leagues.harness";
import { waiversOf } from "../../support/convex/screenReads.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { PALMER, RICE, tradeLeague } from "../../support/convex/trades.harness";
import { ANNS_FIRST_DROP, ANNS_SECOND_DROP, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// A league is one season's (Craig, 12 Nov 2026, on #1437): once its last gameweek is over, next
// season's matches loading under the same gameweek numbers never put it back in the waiver lock
// nor lift its trade deadline, as its table and matchups already hold (#4826).

/** Next season's matches are coded from here, so they never share a code with this season's. */
const NEXT_SEASON_CODES = 1000;

/** The league's last gameweek played out: on to a day after its kickoff, every deadline up to it
 *  recorded and its match at full time. */
async function seasonPlayedOut(w: WaiverLeague): Promise<void> {
  const last = await w.t.run(async (ctx) => (await ctx.db.query("fixtures").collect()).find(({ fixtureId }) => fixtureId === PL_GAMEWEEKS)!);
  vi.setSystemTime(last.kickoff! + DAY_MS);
  await w.t.run((ctx) => recordPassedDeadlines(ctx));
  await w.matchIs(PL_GAMEWEEKS, "fullTime");
}

/** The football sync moves on to next season: its first and last gameweeks' matches held, a year
 *  on and not yet played, and this season's marked dropped, as upsertFixtures and markDropped
 *  leave them. */
const nextSeasonLoads = (w: WaiverLeague) =>
  w.t.run(async (ctx) => {
    const held = await ctx.db.query("fixtures").collect();
    for (const fixture of held) await ctx.db.patch("fixtures", fixture._id, { droppedAt: Date.now() });
    for (const gameweek of [1, PL_GAMEWEEKS]) {
      const { kickoff } = held.find((fixture) => fixture.gameweek === gameweek)!;
      await ctx.db.insert("fixtures", { fixtureId: NEXT_SEASON_CODES + gameweek, gameweek, homeClubId: 1, awayClubId: 2, kickoff: kickoff! + 52 * WEEK_MS });
    }
  });

test("S08.14 S08.18 S08.31: a finished league's bids, drops, signings and a run made now stay open once next season's matches load, its bid order as it was", async () => {
  const w = await waiverLeague();
  await seasonPlayedOut(w);
  await w.drop(ANN, ANNS_FIRST_DROP);
  await w.claim(BOB, ANNS_FIRST_DROP);
  const order = async () => (await waiversOf(await actingAs(w.t, ANN), w.leagueId)).teams;
  const before = await order();

  await nextSeasonLoads(w);
  expect(await order()).toEqual(before);

  vi.setSystemTime(Date.now() + DAY_MS + MINUTE_MS);
  await w.runWaivers();
  expect(await w.stateOf(ANNS_FIRST_DROP)).toMatchObject({ kind: "owned", teamId: w.bobsTeam });
  await w.drop(ANN, ANNS_SECOND_DROP);
  await w.pickUp(CAT, SAKA);
  expect(await w.stateOf(SAKA)).toMatchObject({ kind: "owned", teamId: w.catsTeam });
  await (await actingAs(w.t, COMMISSIONER)).mutation(api.waivers.waiverRunNow.runNow, { leagueId: w.leagueId });
});

test("S08.9: a trade deadline at a finished league's last gameweek stays passed once next season's matches load", async () => {
  const w = await tradeLeague();
  await w.tradesAre({ review: "none", deadline: PL_GAMEWEEKS });
  await seasonPlayedOut(w);
  await expectRefused(w.offer(CAT, w.bobsTeam, [RICE], [PALMER]), offerRefusals.tradeDeadline);

  await nextSeasonLoads(w);
  await expectRefused(w.offer(CAT, w.bobsTeam, [RICE], [PALMER]), offerRefusals.tradeDeadline);
});
