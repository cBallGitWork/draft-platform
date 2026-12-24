import { expect, test } from "vitest";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { clubByCode, clubOf, findClubByCode, hasLeft, heldPlayerByCode } from "../../../convex/shared/players";
import schema from "../../../convex/schema";
import { EVERTON, HULL, HULL_EVERTON, withHullEverton } from "../../support/convex/matchStats.harness";

// The club reads every module shares (shared/players.ts): one club by its code, found or not, and
// a club's row as a screen names it.

/** A club code no club holds. */
const NO_CLUB = 999_999;

/** A player code no player holds. */
const NO_PLAYER = 999_999;

/** A player the test holds. */
const HELD_PLAYER = 7;

test("a club is found by its code, a code no club holds finds nothing, and clubByCode throws for it", async () => {
  const t = await withHullEverton();
  const found = await t.run(async (ctx) => ({ held: await findClubByCode(ctx, HULL), missing: await findClubByCode(ctx, NO_CLUB) }));
  expect(found.held).toMatchObject({ code: HULL, name: "Hull City" });
  expect(found.missing).toBeNull();
  await expect(t.run((ctx) => clubByCode(ctx, NO_CLUB))).rejects.toThrow(`No club with code ${NO_CLUB} is held`);
});

test("a club as a screen names it is exactly its code, name and short name", async () => {
  const t = await withHullEverton();
  const club = await t.run(async (ctx) => clubOf(await clubByCode(ctx, HULL)));
  expect(club).toStrictEqual({ code: HULL, name: "Hull City", shortName: "HUL" });
});

test("heldPlayerByCode returns the held player, and throws exactly the caller's words for a code the sync doesn't hold", async () => {
  const t = await withHullEverton();
  const { held, found } = await t.run(async (ctx) => {
    const id = await ctx.db.insert("players", { code: HELD_PLAYER, name: "Ndiaye", fullName: "Iliman Ndiaye", clubId: HULL });
    const held = (await ctx.db.get("players", id))!;
    return { held, found: await heldPlayerByCode(ctx, HELD_PLAYER, "unused") };
  });
  expect(found).toStrictEqual(held);
  const missing = `player ${NO_PLAYER} is nowhere`;
  await expect(t.run((ctx) => heldPlayerByCode(ctx, NO_PLAYER, missing))).rejects.toThrow(new Error(missing));
});

test("S20.43: a player's club, a match's clubs and a player's match are read by clubId, homeClubId, awayClubId, fixtureId and playerId", async () => {
  const t = await withHullEverton();
  const read = await t.run(async (ctx) => {
    await ctx.db.insert("players", { code: HELD_PLAYER, name: "Ndiaye", fullName: "Iliman Ndiaye", clubId: HULL, competition: PREMIER_LEAGUE });
    const stats = { started: true, played: true, arrived: true, stats: {}, state: "locked" as const, competition: PREMIER_LEAGUE, season: 2026, clubId: HULL };
    await ctx.db.insert("playerMatchStats", { ...stats, playerId: HELD_PLAYER, fixtureId: HULL_EVERTON });
    return {
      atHull: await ctx.db.query("players").withIndex("by_clubId_and_droppedAt", (q) => q.eq("clubId", HULL).eq("droppedAt", undefined)).collect(),
      match: await ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", HULL_EVERTON)).unique(),
      record: await ctx.db.query("playerMatchStats").withIndex("by_fixtureId_and_playerId", (q) => q.eq("fixtureId", HULL_EVERTON).eq("playerId", HELD_PLAYER)).unique(),
      card: await ctx.db.query("playerMatchStats").withIndex("by_playerId_and_competition_and_season", (q) => q.eq("playerId", HELD_PLAYER).eq("competition", PREMIER_LEAGUE).eq("season", 2026)).collect(),
    };
  });
  expect(read.atHull.map(({ code }) => code)).toEqual([HELD_PLAYER]);
  expect(read.match).toMatchObject({ homeClubId: HULL, awayClubId: EVERTON });
  expect(read.record).toMatchObject({ playerId: HELD_PLAYER, fixtureId: HULL_EVERTON, clubId: HULL });
  expect(read.card.map(({ fixtureId }) => fixtureId)).toEqual([HULL_EVERTON]);
});

test("S20.43: no saved table names a player, club or match key a code", () => {
  const exported = (schema as unknown as { export(): string }).export();
  expect(exported).not.toMatch(/(player|club|fixture)Code/i);
});

test("a man the feed has dropped has left the Premier League, as one at another competition's club has, and one it still sends hasn't", () => {
  expect(hasLeft({ droppedAt: 1 })).toBe(true);
  expect(hasLeft({ droppedAt: undefined, competition: PREMIER_LEAGUE + 1 })).toBe(true);
  expect(hasLeft({ droppedAt: undefined, competition: PREMIER_LEAGUE })).toBe(false);
});
