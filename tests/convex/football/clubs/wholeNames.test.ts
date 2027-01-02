// Who shows by his whole name on the draft board and the pitch (spec/04 S04.64): Sportmonks' common
// name marks him, and the admin's hand setting is over it, kept through the next load of the squads.

import { beforeEach, expect, test } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import { namesOf } from "../../../../convex/football/feed/sportmonks";
import { goesByWholeName } from "../../../../convex/football/clubs/players";
import { PREMIER_LEAGUE } from "../../../../convex/shared/competitions";
import { ARSENAL, insertClubs } from "../../../support/convex/footballRows.harness";
import { asAdmin } from "../../../support/convex/positionsSync.harness";
import { useSportmonks } from "../../../support/convex/sportmonks.harness";
import { freshConvex, type TestConvex } from "../../../support/convex/test.harness";

useSportmonks();
let t: TestConvex;
beforeEach(() => {
  t = freshConvex();
});

// Named as the recorded Premier League squads name them (tests/support/recorded/sportmonks-pl-season.json).
const HAALAND = { id: 154421, name: "Erling Braut Haaland", display_name: "Erling Haaland", common_name: "E. Haaland" };
const JESUS = { id: 31739, name: "Gabriel Fernando de Jesus", display_name: "Gabriel Jesus", common_name: "Gabriel Jesus" };

test("S04.64: Haaland, whose common name is an initial and surname, is cut; Gabriel Jesus, who goes by his whole name, is marked whole", () => {
  expect(namesOf(HAALAND).wholeName).toBeUndefined();
  expect(namesOf(JESUS)).toMatchObject({ name: "Gabriel Jesus", wholeName: true });
  expect(namesOf({ id: 1, name: "Kyogo Furuhashi", common_name: "Kyogo" })).toMatchObject({ name: "Kyogo", wholeName: true });
});

test("S04.64: a man Sportmonks sends no common name for is cut as now", () => {
  expect(namesOf({ id: 1, name: "Bukayo Saka", display_name: "Bukayo Saka" }).wholeName).toBeUndefined();
});

const { upsertPlayers } = internal.football.matches.footballRows;
const load = () => t.mutation(upsertPlayers, { competition: PREMIER_LEAGUE, rows: [{ playerId: JESUS.id, ...namesOf(JESUS), clubId: ARSENAL.clubId }] });
const shown = () => t.run(async (ctx) => goesByWholeName((await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", JESUS.id)).unique())!));

test("S04.64: the admin's hand setting beats the feed, survives the next load, and can be taken off", async () => {
  await t.run((ctx) => insertClubs(ctx, [ARSENAL]));
  await load();
  expect(await shown()).toBe(true);
  const admin = await asAdmin(t);

  await admin.mutation(api.football.clubs.wholeNames.setNameByHand, { playerId: JESUS.id, byHand: "cut" });
  await load();
  expect(await shown()).toBe(false);
  expect((await admin.query(api.positions.playerPositions.ofPlayer, { playerId: JESUS.id })).wholeName).toEqual({ feed: true, byHand: "cut" });

  await admin.mutation(api.football.clubs.wholeNames.setNameByHand, { playerId: JESUS.id, byHand: null });
  expect(await shown()).toBe(true);
});

test("S04.64: a whole name the feed no longer marks is cut at the next load", async () => {
  await t.run((ctx) => insertClubs(ctx, [ARSENAL]));
  await load();
  await t.mutation(upsertPlayers, { competition: PREMIER_LEAGUE, rows: [{ playerId: JESUS.id, ...namesOf({ ...JESUS, common_name: "G. Jesus" }), clubId: ARSENAL.clubId }] });
  expect(await shown()).toBe(false);
});
