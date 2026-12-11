// The clubs switch (#3161): every saved club code moved once onto Sportmonks' ids and the `clubKey`
// setting turned last (S20.34); it waits on no link (S20.38), only a backup (S20.9). Which places
// hold club codes and how a row is rewritten: clubSwitchRows.test.ts.

import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { savedSetting } from "../../../convex/shared/platformSettingRows";
import { clubSwitchLeague, expectEveryClubOnSportmonksIds, tableAndColours } from "../../support/convex/clubSwitch.harness";
import { SLOW_TEST, type TestConvex } from "../../support/convex/test.harness";

const migration = internal.migrations.clubsOnSportmonksIds;
const BACKUP = { exportedTo: "clubs-switch-backup.zip" };

/** Every club the saved `clubs` list holds, by code. */
const savedClubs = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("clubs").collect()).map(({ code }) => code));

test("S20.34: every saved club code moves onto Sportmonks' ids, with the colours and the Premier League table as they were, and the setting turned", SLOW_TEST, async () => {
  const league = await clubSwitchLeague();
  const before = await tableAndColours(league.t);

  await league.t.action(migration.switchClubs, BACKUP);

  await expectEveryClubOnSportmonksIds(league, before);
  expect(await league.t.run((ctx) => savedSetting(ctx, "clubKey"))).toBe("sportmonksId");
  expect(await league.t.run((ctx) => ctx.db.query("clubSwitchRuns").collect())).toEqual([]);
});

test("S20.34: run again once done, the switch does nothing", SLOW_TEST, async () => {
  const league = await clubSwitchLeague();
  await league.t.action(migration.switchClubs, BACKUP);
  const once = await savedClubs(league.t);

  await league.t.action(migration.switchClubs, {});

  expect(await savedClubs(league.t)).toEqual(once);
});

test("S20.34: a run cut off part-way carries on from the page it reached", SLOW_TEST, async () => {
  const league = await clubSwitchLeague();
  const before = await tableAndColours(league.t);
  await league.t.mutation(migration.start, BACKUP);
  await league.t.mutation(migration.switchPage, {});

  await league.t.action(migration.switchClubs, {});

  await expectEveryClubOnSportmonksIds(league, before);
});

test("S20.38: a club no link places doesn't stop the switch: its rows move onto one stand-in, none keeps its FPL code, and it stays on the unlinked list", SLOW_TEST, async () => {
  const { t, arsenal } = await clubSwitchLeague();
  await t.run(async (ctx) => {
    const link = await ctx.db
      .query("sportmonksFplLinks")
      .withIndex("by_kind_and_fplCode", (q) => q.eq("kind", "club").eq("fplCode", arsenal))
      .unique();
    await ctx.db.delete(link!._id);
  });
  const name = await t.run(async (ctx) => (await ctx.db.query("clubs").withIndex("by_code", (q) => q.eq("code", arsenal)).unique())!.name);
  const arsenalMen = await t.run(async (ctx) => (await ctx.db.query("players").collect()).filter(({ clubCode }) => clubCode === arsenal).length);

  await t.action(migration.switchClubs, BACKUP);

  const standIns = await t.run((ctx) => ctx.db.query("switchStandIns").collect());
  expect(standIns.map(({ kind, fplCode, standIn }) => ({ kind, fplCode, standIn }))).toEqual([{ kind: "club", fplCode: arsenal, standIn: -1 }]);
  expect(await savedClubs(t)).toContain(-1);
  expect(await savedClubs(t)).not.toContain(arsenal);
  const clubsOfMen = await t.run(async (ctx) => (await ctx.db.query("players").collect()).map(({ clubCode }) => clubCode));
  expect(arsenalMen).toBeGreaterThan(0);
  expect(clubsOfMen.filter((code) => code === -1)).toHaveLength(arsenalMen);
  expect(clubsOfMen).not.toContain(arsenal);
  expect(await t.run((ctx) => savedSetting(ctx, "clubKey"))).toBe("sportmonksId");
  expect(await t.query(internal.football.sportmonks.clubSwitchRows.unlinkedClubs, {})).toEqual([{ fplCode: arsenal, name }]);
});

test("S20.9: the switch refuses to start without the backup taken first", SLOW_TEST, async () => {
  const { t } = await clubSwitchLeague();
  const fplCodes = await savedClubs(t);

  await expect(t.action(migration.switchClubs, {})).rejects.toThrow("Take a backup first");

  expect(await savedClubs(t)).toEqual(fplCodes);
  expect(await t.run((ctx) => ctx.db.query("clubSwitchRuns").collect())).toEqual([]);
});
