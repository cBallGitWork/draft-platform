import { beforeEach, describe, expect, test } from "vitest";
import { MOST_IN_SQUAD } from "../../../convex/leagues/leagueLimits";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import { refusals } from "../../../convex/shared/leagueAccess";
import { squadFullRefusal } from "../../../convex/trades/tradeSquads";
import { ANN, COMMISSIONER } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, PALMER, RICE, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";

// The squad limits New offer's ticks would push either squad past, before the offer is sent (#4514;
// spec/08 S08.21, spec/15 S15.8): the same warnings the offer answers with once made
// (tradeOffers.test.ts), never refused while he is still ticking.

let w: TradeLeague;
beforeEach(async () => {
  w = await tradeLeague();
});

describe("an offer's ticks", () => {
  test("S08.21: warn of the limits the offer of them would, both teams', his first", async () => {
    const ticked = await w.ticks(ANN, w.catsTeam, [], [RICE]);
    expect(ticked).toEqual([
      { teamId: w.annsTeam, teamName: teamNumbered(1), warnings: [] },
      { teamId: w.catsTeam, teamName: teamNumbered(3), warnings: [{ kind: "underMinimum", players: 0, minimum: 11 }, { kind: "underAreaMinimum", area: "midfield", players: 0, minimum: 3 }] },
    ]);
    expect((await w.offer(ANN, w.catsTeam, [], [RICE])).warnings).toEqual(ticked);
  });

  test("S08.21: leave out a tick no longer in its squad, as New offer does", async () => {
    // Saka is Bob's, not Ann's, and Rice is Cat's, not Bob's: as if each had just left.
    expect(await w.ticks(ANN, w.bobsTeam, [ANNS_FIRST_DROP, SAKA], [PALMER, RICE])).toEqual(
      await w.ticks(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [PALMER]),
    );
  });

  test(`S15.8, S15.9: a ${MOST_IN_SQUAD + 1}th man ticked is warned of, not refused, though the offer is`, async () => {
    const { t, leagueId } = w;
    const annHas = await t.run(async (ctx) => (await ctx.db.query("squadPlayers").collect()).filter(({ teamId }) => teamId === w.annsTeam).length);
    await t.run(async (ctx) => {
      for (let code = 0; code < MOST_IN_SQUAD - annHas; code++) {
        await ctx.db.insert("squadPlayers", { leagueId, teamId: w.annsTeam, playerCode: 900000 + code });
      }
    });
    const [mine] = await w.ticks(ANN, w.bobsTeam, [], [SAKA]);
    expect(mine.warnings).toContainEqual(expect.objectContaining({ kind: "overMaximum", players: MOST_IN_SQUAD + 1 }));
    await expectRefused(w.offer(ANN, w.bobsTeam, [], [SAKA]), squadFullRefusal);
  });

  test("S08.21: are read only by a manager in the league", async () => {
    await expectRefused(w.ticks(COMMISSIONER, w.bobsTeam, [], [SAKA]), refusals.runsNoTeam);
  });
});
