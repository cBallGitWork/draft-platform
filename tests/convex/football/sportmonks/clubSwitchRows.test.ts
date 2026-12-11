// The clubs switch's list of every saved place holding a club code, the rewrite of a row onto
// Sportmonks' ids, and the clubs saved data holds with no link (#3160): clubs move onto Sportmonks'
// ids with the players (S20.34), and the switch waits on no link (S20.38). The players' list:
// playerSwitchRows.test.ts.

import { expect, test } from "vitest";
import { internal } from "../../../../convex/_generated/api";
import { CLUB_CODE_PLACES, rowOnSportmonksClubIds, sportmonksClubIds, type ClubCodeTable } from "../../../../convex/football/sportmonks/clubSwitchRows";
import { clubSwitchLeague as seededLeague, expectEveryClubOnSportmonksIds, tableAndColours } from "../../../support/convex/clubSwitch.harness";
import { MADE_UP_CODES, SLOW_TEST, type TestConvex } from "../../../support/convex/test.harness";

const clubSwitch = internal.football.sportmonks.clubSwitchRows;

/** Every row of every listed place rewritten onto Sportmonks' club ids, as the switch will. */
async function rewriteEveryPlace(t: TestConvex) {
  await t.run(async (ctx) => {
    const ids = await sportmonksClubIds(ctx);
    for (const table of Object.keys(CLUB_CODE_PLACES) as ClubCodeTable[]) {
      for (const { _id, _creationTime, ...row } of await ctx.db.query(table).collect()) await ctx.db.replace(_id, rowOnSportmonksClubIds(table, row, ids) as never);
    }
  });
}

test("S20.34: every listed place moves onto Sportmonks' club ids, with the colours and the Premier League table as they were", SLOW_TEST, async () => {
  const league = await seededLeague();
  const before = await tableAndColours(league.t);
  expect([before.table.rows.length, before.colours.length]).toEqual([20, 20]);

  await rewriteEveryPlace(league.t);

  await expectEveryClubOnSportmonksIds(league, before);
});

test("S20.38: a club code with no Sportmonks link moves onto the stand-in it is given, and one given neither stops the rewrite rather than keeping its FPL code", () => {
  expect(rowOnSportmonksClubIds("fixtures", { code: 1, homeClubCode: 3, awayClubCode: 8 }, new Map([[3, 9003], [8, -1]]))).toEqual({ code: 1, homeClubCode: 9003, awayClubCode: -1 });
  expect(() => rowOnSportmonksClubIds("fixtures", { code: 1, homeClubCode: 3, awayClubCode: 8 }, new Map([[3, 9003]]))).toThrow(
    "FPL club code 8 in fixtures has no Sportmonks link or stand-in",
  );
});

test("S20.35: the unlinked clubs list a club saved data holds with no link, and never a linked one", SLOW_TEST, async () => {
  const { t, arsenal } = await seededLeague();
  await t.run(async (ctx) => {
    const link = await ctx.db
      .query("sportmonksFplLinks")
      .withIndex("by_kind_and_fplCode", (q) => q.eq("kind", "club").eq("fplCode", arsenal))
      .unique();
    await ctx.db.delete(link!._id);
    await ctx.db.insert("clubColours", { code: MADE_UP_CODES, primary: "#000000", secondary: "#ffffff", pattern: "plain" });
  });

  const unlinked = await t.query(clubSwitch.unlinkedClubs, {});

  const name = await t.run(async (ctx) => (await ctx.db.query("clubs").withIndex("by_code", (q) => q.eq("code", arsenal)).unique())!.name);
  expect(unlinked).toEqual([
    { fplCode: arsenal, name },
    { fplCode: MADE_UP_CODES, name: null },
  ]);
});
