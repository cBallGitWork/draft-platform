import { beforeEach, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { ANN, actingAs, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { ARSENAL, insertClubs, insertPlayers, SAKA } from "../../support/convex/footballRows.harness";

// The card's portrait (spec/12, S12.7): Sportmonks' photo of him where it has one, off
// his own row (#3467), and none once the admin turns photos off (S12.46).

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

const sendPhoto = (photo?: string) =>
  t.mutation(internal.football.matches.footballRows.upsertPlayers, {
    competition: PREMIER_LEAGUE,
    rows: [{ playerId: SAKA.playerId, name: SAKA.name, fullName: SAKA.fullName, clubId: ARSENAL.clubId, ...(photo && { photo }) }],
  });
const photoOnCard = async () =>
  (await (await actingAs(t, ANN)).query(api.playerCard.playerCard.card, { leagueId, playerId: SAKA.playerId, now: NOW }))!.photo;

test("S12.7: the card carries the photo Sportmonks sends of him", async () => {
  await sendPhoto(PHOTO);
  expect(await photoOnCard()).toBe(PHOTO);
});

test("S12.7: no photo where Sportmonks has none, or takes it back", async () => {
  expect(await photoOnCard()).toBeNull();
  await sendPhoto(PHOTO);
  await sendPhoto();
  expect(await photoOnCard()).toBeNull();
});

test("S12.46: with photos turned off, every card has none, so it shows his shirt", async () => {
  await sendPhoto(PHOTO);
  await t.mutation(internal.admin.platformSettings.setSettings, { showPlayerPhotos: false });
  expect(await photoOnCard()).toBeNull();
});
