import { beforeEach, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PREMIER_LEAGUE } from "../../../convex/football/sportmonks/sportmonks";
import type { Position } from "../../../convex/positions/positionTables";
import { saveSetting } from "../../../convex/shared/platformSettingRows";
import { ANN, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, insertClubs, insertPlayerLinks, insertPlayers, sportmonksIdOf } from "../../support/convex/footballRows.harness";

// The card's portrait (spec/12, S12.7): Sportmonks' photo of him where it has one, found through
// his link to FPL's code until the players switch, and none once the admin turns photos off (S12.46).

const SAKA = { code: 1001, name: "Saka", fullName: "Bukayo Saka", clubCode: ARSENAL.code, positions: ["W"] as Position[] };
const PHOTO = "https://cdn.sportmonks.com/images/soccer/players/8/501001.png";
const NOW = Date.parse("2026-09-01T12:00:00Z");

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, [SAKA]);
  });
});

const holdSportmonksMan = (code: number, photo?: string) =>
  t.run((ctx) => ctx.db.insert("sportmonksPlayers", { code, name: SAKA.name, fullName: SAKA.fullName, clubCode: ARSENAL.code, competition: PREMIER_LEAGUE, ...(photo && { photo }) }));
const photoOnCard = async (playerCode = SAKA.code) =>
  (await (await actingAs(t, ANN)).query(api.playerCard.playerCard.card, { leagueId, playerCode, now: NOW }))!.photo;

test("S12.7: the card carries Sportmonks' photo of him, found through his link to FPL's code", async () => {
  await t.run((ctx) => insertPlayerLinks(ctx, [SAKA]));
  await holdSportmonksMan(sportmonksIdOf(SAKA), PHOTO);
  expect(await photoOnCard()).toBe(PHOTO);
});

test("S12.7: once players are on Sportmonks' ids, his own code finds his photo", async () => {
  const code = sportmonksIdOf(SAKA);
  await t.run(async (ctx) => {
    await insertPlayers(ctx, [{ ...SAKA, code }]);
    await saveSetting(ctx, "playerKey", "sportmonksId");
  });
  await holdSportmonksMan(code, PHOTO);
  expect(await photoOnCard(code)).toBe(PHOTO);
});

test("S12.7: no photo where Sportmonks has none, or no link places him", async () => {
  expect(await photoOnCard()).toBeNull();
  await t.run((ctx) => insertPlayerLinks(ctx, [SAKA]));
  await holdSportmonksMan(sportmonksIdOf(SAKA));
  expect(await photoOnCard()).toBeNull();
});

test("S12.46: with photos turned off, every card has none, so it shows his shirt", async () => {
  await t.run((ctx) => insertPlayerLinks(ctx, [SAKA]));
  await holdSportmonksMan(sportmonksIdOf(SAKA), PHOTO);
  await t.mutation(internal.admin.platformSettings.setSettings, { showPlayerPhotos: false });
  expect(await photoOnCard()).toBeNull();
});
