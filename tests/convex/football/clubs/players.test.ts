import { expect, test } from "vitest";
import { PREMIER_LEAGUE } from "../../../../convex/shared/competitions";
import { clubById, clubOf, findClubById, hasLeft, heldPlayerById } from "../../../../convex/football/clubs/players";
import { HULL, withHullEverton } from "../../../support/convex/matchStats.harness";

// The club reads every module shares (football/clubs/players.ts): one club by its code, found or not, and
// a club's row as a screen names it.

/** A club code no club holds. */
const NO_CLUB = 999_999;

/** A player code no player holds. */
const NO_PLAYER = 999_999;

/** A player the test holds. */
const HELD_PLAYER = 7;

test("a club is found by its id, an id no club holds finds nothing, and clubById throws for it", async () => {
  const t = await withHullEverton();
  const found = await t.run(async (ctx) => ({ held: await findClubById(ctx, HULL), missing: await findClubById(ctx, NO_CLUB) }));
  expect(found.held).toMatchObject({ clubId: HULL, name: "Hull City" });
  expect(found.missing).toBeNull();
  await expect(t.run((ctx) => clubById(ctx, NO_CLUB))).rejects.toThrow(`No club with id ${NO_CLUB} is held`);
});

test("a club as a screen names it is exactly its code, name and short name", async () => {
  const t = await withHullEverton();
  const club = await t.run(async (ctx) => clubOf(await clubById(ctx, HULL)));
  expect(club).toStrictEqual({ clubId: HULL, name: "Hull City", shortName: "HUL" });
});

test("heldPlayerById returns the held player, and throws exactly the caller's words for an id the sync doesn't hold", async () => {
  const t = await withHullEverton();
  const { held, found } = await t.run(async (ctx) => {
    const id = await ctx.db.insert("players", { playerId: HELD_PLAYER, name: "Ndiaye", fullName: "Iliman Ndiaye", clubId: HULL });
    const held = (await ctx.db.get("players", id))!;
    return { held, found: await heldPlayerById(ctx, HELD_PLAYER, "unused") };
  });
  expect(found).toStrictEqual(held);
  const missing = `player ${NO_PLAYER} is nowhere`;
  await expect(t.run((ctx) => heldPlayerById(ctx, NO_PLAYER, missing))).rejects.toThrow(new Error(missing));
});

test("a man the feed has dropped has left the Premier League, as one at another competition's club has, and one it still sends hasn't", () => {
  expect(hasLeft({ droppedAt: 1 })).toBe(true);
  expect(hasLeft({ droppedAt: undefined, competition: PREMIER_LEAGUE + 1 })).toBe(true);
  expect(hasLeft({ droppedAt: undefined, competition: PREMIER_LEAGUE })).toBe(false);
});
