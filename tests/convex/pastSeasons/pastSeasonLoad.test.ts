import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { PAST_ROWS_ADDED_MOST, PAST_ROWS_CLEARED } from "../../../convex/pastSeasons/pastSeasonLimits";
import { saveSetting } from "../../../convex/shared/platformSettingRows";
import { insertPlayerLinks, sportmonksIdOf } from "../../support/convex/footballRows.harness";
import { SAMPLE_SEASON, samplePlayers, sampleRows } from "../../support/convex/pastSeason.harness";
import { freshConvex } from "../../support/convex/test.harness";

const load = internal.pastSeasons.pastSeasonLoad;
const storedRows = (t: ReturnType<typeof freshConvex>) =>
  t.run(async (ctx) => (await ctx.db.query("pastPlayerMatchStats").collect()).map(({ _id, _creationTime, ...row }) => row));

test("the sample's rows load as the copy made them", async () => {
  const t = freshConvex();
  expect(await t.mutation(load.addRows, { rows: sampleRows() })).toBe(9);
  expect(await storedRows(t)).toEqual(sampleRows());
});

test("clearing a season deletes only its rows, a page at a time, saying when more are left", async () => {
  const t = freshConvex();
  const row = sampleRows()[0];
  await t.run(async (ctx) => {
    for (let index = 0; index < PAST_ROWS_CLEARED + 1; index++) await ctx.db.insert("pastPlayerMatchStats", row);
    await ctx.db.insert("pastPlayerMatchStats", { ...row, season: SAMPLE_SEASON - 1 });
  });
  expect(await t.mutation(load.clearSeason, { season: SAMPLE_SEASON })).toEqual({ deleted: PAST_ROWS_CLEARED, more: true });
  expect(await t.mutation(load.clearSeason, { season: SAMPLE_SEASON })).toEqual({ deleted: 1, more: false });
  expect((await storedRows(t)).map((each) => each.season)).toEqual([SAMPLE_SEASON - 1]);
});

const storedPlayers = (t: ReturnType<typeof freshConvex>) =>
  t.run(async (ctx) => (await ctx.db.query("pastSeasonPlayers").collect()).map(({ _id, _creationTime, ...player }) => player));

test("S14.16: the season's FPL players load as the copy made them, and clearing the season deletes only its own", async () => {
  const t = freshConvex();
  const players = samplePlayers();
  expect(await t.mutation(load.addPlayers, { players })).toBe(players.length);
  await t.mutation(load.addPlayers, { players: [{ ...players[0], season: SAMPLE_SEASON - 1 }] });
  expect(await t.mutation(load.clearSeasonPlayers, { season: SAMPLE_SEASON })).toEqual({ deleted: players.length, more: false });
  expect(await storedPlayers(t)).toEqual([{ ...players[0], season: SAMPLE_SEASON - 1 }]);
  const tooMany = Array.from({ length: PAST_ROWS_ADDED_MOST + 1 }, () => players[0]);
  await expect(t.mutation(load.addPlayers, { players: tooMany })).rejects.toThrow(`A batch of ${PAST_ROWS_ADDED_MOST + 1} rows is over`);
});

test("a batch over the most one call adds is refused whole", async () => {
  const t = freshConvex();
  const rows = Array.from({ length: PAST_ROWS_ADDED_MOST + 1 }, () => sampleRows()[0]);
  await expect(t.mutation(load.addRows, { rows })).rejects.toThrow(`A batch of ${PAST_ROWS_ADDED_MOST + 1} rows is over the ${PAST_ROWS_ADDED_MOST} one call adds`);
  expect(await storedRows(t)).toEqual([]);
});

test("S20.34 S20.37 on Sportmonks' ids, each man is saved on his, and a man no link places on his stand-in, listed till linked", async () => {
  const t = freshConvex();
  const rows = sampleRows();
  const players = samplePlayers();
  const [unplaced, ...placed] = [...new Set(rows.map((row) => row.playerCode))];
  await t.run(async (ctx) => {
    await insertPlayerLinks(ctx, placed.map((code) => ({ code })));
    await saveSetting(ctx, "playerKey", "sportmonksId");
  });

  const savedRows = await t.mutation(load.addRows, { rows });
  const savedPlayers = await t.mutation(load.addPlayers, { players });

  const standIns = new Map((await t.run((ctx) => ctx.db.query("unlinkedSavedPlayers").collect())).map(({ fplCode, standIn }) => [fplCode, standIn]));
  const keyOf = (code: number) => (placed.includes(code) ? sportmonksIdOf({ code }) : standIns.get(code));
  expect(standIns.get(unplaced)).toBeLessThan(0);
  expect(savedRows).toBe(rows.length);
  expect(await storedRows(t)).toEqual(rows.map((row) => ({ ...row, playerCode: keyOf(row.playerCode) })));
  expect(savedPlayers).toBe(players.length);
  expect(await storedPlayers(t)).toEqual(players.map((player) => ({ ...player, playerCode: keyOf(player.playerCode) })));
  const unlisted = players.map((player) => player.playerCode).filter((code) => !placed.includes(code));
  const listed = async () => (await t.run((ctx) => ctx.db.query("unlinkedSavedPlayers").collect())).map(({ fplCode }) => fplCode).sort();
  expect(await listed()).toEqual(unlisted.sort());
  expect(unlisted).toContain(unplaced);

  // No saved row holds their FPL codes, so the daily search finds nothing, yet they wait on the list till linked.
  await t.mutation(internal.football.sportmonks.savedPlayerCodes.noteUnlinked, { fplCodes: [], ranAt: 1 });
  expect(await listed()).toEqual(unlisted.sort());
  await t.run((ctx) => insertPlayerLinks(ctx, unlisted.map((code) => ({ code }))));
  await t.mutation(internal.football.sportmonks.savedPlayerCodes.noteUnlinked, { fplCodes: [], ranAt: 2 });
  expect(await listed()).toEqual([]);
});

test("S20.37 a man a past season's load puts on a stand-in keeps that season's name on the admin's unlinked list, and a second load keeps the same stand-in", async () => {
  const t = freshConvex();
  const players = samplePlayers();
  const [unplaced, ...placed] = players;
  await t.run(async (ctx) => {
    await insertPlayerLinks(ctx, placed.map(({ playerCode }) => ({ code: playerCode })));
    await saveSetting(ctx, "playerKey", "sportmonksId");
  });

  await t.mutation(load.addRows, { rows: sampleRows() });
  await t.mutation(load.addPlayers, { players });

  const listed = await t.query(internal.football.sportmonks.savedPlayerCodes.unlinkedSaved, {});
  expect(listed.find(({ fplCode }) => fplCode === unplaced.playerCode)?.name).toBe(unplaced.fullName);

  const standInOf = async () => (await t.run((ctx) => ctx.db.query("unlinkedSavedPlayers").collect())).find(({ fplCode }) => fplCode === unplaced.playerCode)?.standIn;
  const first = await standInOf();
  await t.mutation(load.addPlayers, { players: [{ ...unplaced, season: SAMPLE_SEASON - 1 }] });
  expect(await standInOf()).toBe(first);
  expect((await storedPlayers(t)).filter(({ playerCode }) => playerCode === first)).toHaveLength(2);
});
