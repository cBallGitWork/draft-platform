import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { TradeRules } from "../../../convex/rules/leagueRulesShape";
import { HELD_FIRST_RULES, holdGameweeks, NEXT, rulesIn, rulesRevision } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { actingAs, COMMISSIONER, eventsIn, type TestConvex, freshLeague } from "../../support/convex/leagues.harness";

// The trades' League settings (spec/03, spec/08; #383): who reviews an accepted trade, a
// commissioner veto by default, and a trade deadline, off by default (Craig, 6 Nov 2026).

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ before: (t) => holdGameweeks(t, { next: NEXT }) }));
});

const read = async () => (await actingAs(t, COMMISSIONER)).query(api.rules.leagueSettings.settings, { leagueId });
const change = async (trades: TradeRules) => {
  const settings = (await read())!.part;
  return (await actingAs(t, COMMISSIONER)).mutation(api.rules.leagueSettings.changeSettings, {
    leagueId,
    settings: { ...settings, trades },
    revision: await rulesRevision(t, leagueId),
  });
};

describe("the trades' settings", () => {
  test("a new league reviews trades by a commissioner veto and has no trade deadline (Craig, 6 Nov 2026)", async () => {
    expect((await read())?.part.trades).toEqual({ review: "veto", deadline: null });
  });

  test("saves a league vote and a trade deadline from the next gameweek, with a letter", async () => {
    await change({ review: "vote", deadline: 30 });

    expect((await rulesIn(t, leagueId, NEXT)).trades).toEqual({ review: "vote", deadline: 30 });
    expect((await rulesIn(t, leagueId, NEXT - 1)).trades).toEqual({ review: "veto", deadline: null });
    expect((await eventsIn(t, leagueId)).at(-1)).toMatchObject({ kind: "rulesChanged", changed: ["trades"] });
  });

  test("S16.5, S16.10: its letter says what changed from what to what, and opens League settings on Trades (#3798)", async () => {
    await change({ review: "vote", deadline: 30 });

    const letter = await t.run(async (ctx) => (await ctx.db.query("letters").collect()).at(-1)!);
    const lines = "\n\nTrade review changes from a veto by the commissioner to a vote of the league.\nThe trade deadline changes from no deadline to after gameweek 30."; // one-home-ok: pins the exact words a manager reads
    expect(letter.body).toContain(lines);
    expect(letter.link).toEqual({ to: "settings", leagueId, tab: "trades" });
  });

  test.each([0, 39, 30.5])("refuses a trade deadline of gameweek %s, and saves nothing", async (deadline) => {
    await expectRefused(change({ review: "veto", deadline }), `The trade deadline's gameweek must be a whole number from 1 to 38, not ${deadline}.`);
    expect(await rulesIn(t, leagueId, NEXT)).toEqual(HELD_FIRST_RULES);
  });

  test("rules saved before trades were a rule read the first rules', and a change to another setting writes none", async () => {
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("leagueRules").collect()) {
        const { trades: _trades, ...older } = row.rules!;
        await ctx.db.patch("leagueRules", row._id, { rules: older });
      }
    });
    expect((await read())?.part.trades).toEqual({ review: "veto", deadline: null });

    const settings = (await read())!.part;
    await (await actingAs(t, COMMISSIONER)).mutation(api.rules.leagueSettings.changeSettings, {
      leagueId,
      settings: { ...settings, gamesPerGameweek: 2 },
      revision: await rulesRevision(t, leagueId),
    });
    expect((await rulesIn(t, leagueId, NEXT)).trades).toBeUndefined();
  });
});
