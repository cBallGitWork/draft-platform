import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { availabilityOf, flagOf } from "../../../convex/shared/playerAvailability";
import { refusals } from "../../../convex/shared/leagueAccess";
import { syncWith } from "../../support/convex/seasonSync.harness";
import { actingAs } from "../../support/convex/leagues.harness";
import { heldPlayerById } from "../../../convex/football/clubs/players";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { clubIn, CLUB_ID, PLAYER_ID, recordedOpening } from "../../support/recorded/season.payloads";
import { expectRefused, freshConvex, type TestConvex } from "../../support/convex/test.harness";

// A player's availability (spec/06, Availability): the feed's, read through the six-hourly sync
// from the recorded season, and the admin's over it (spec/15). Sportmonks sends no doubts: a man is out
// injured or suspended, or available (#1420).

const { saka: SAKA, haaland: HAALAND, saliba: SALIBA, sessegnon: SESSEGNON } = PLAYER_ID;

async function synced(): Promise<TestConvex> {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  return t;
}

const heldAvailability = (t: TestConvex, code: number) => t.run((ctx) => availabilityOf(ctx, code));

test.each([
  ["in no sideline", SAKA, "available"],
  ["injured", SALIBA, "out"],
  ["suspended", SESSEGNON, "out"],
] as const)("a player Sportmonks sends %s is as it says", async (_what, code, expected) => {
  const t = await synced();

  expect(await heldAvailability(t, code)).toEqual({ availability: expected, feed: expected, set: null, setKind: null });
});

test("the admin's setting wins over the feed's, through the next sync, and clearing it brings the feed's back", async () => {
  const t = await synced();
  const admin = await asAdmin(t);

  await admin.mutation(api.availability.availability.set, { playerId: SALIBA, availability: "available" });
  await syncWith(t, recordedOpening());
  expect(await heldAvailability(t, SALIBA)).toEqual({ availability: "available", feed: "out", set: "available", setKind: null });

  await admin.mutation(api.availability.availability.set, { playerId: SALIBA, availability: "doubtful" });
  expect((await heldAvailability(t, SALIBA))?.availability).toBe("doubtful");

  await admin.mutation(api.availability.availability.set, { playerId: SALIBA, availability: null });
  expect(await heldAvailability(t, SALIBA)).toEqual({ availability: "out", feed: "out", set: null, setKind: null });
});

/** What every screen shows of him (S12.8). */
const flagShown = (t: TestConvex, code: number) => t.run(async (ctx) => flagOf(ctx, await heldPlayerById(ctx, code, `no player ${code}`)));

test.each([
  ["available, with no reason", SAKA, { availability: "available", availabilityReason: null, sidelineKind: null }],
  ["out, with his injury", SALIBA, { availability: "out", availabilityReason: "Back injury", sidelineKind: "injury" }],
  ["out, with his ban", SESSEGNON, { availability: "out", availabilityReason: "Suspended - Expected back 7 Nov", sidelineKind: "suspension" }],
] as const)("S12.8: a screen shows a man %s", async (_what, code, expected) => {
  expect(await flagShown(await synced(), code)).toEqual(expected);
});

test("S12.8: the admin's doubtful shows, with the feed's reason where it has one, and stays through a sync", async () => {
  const t = await synced();
  const admin = await asAdmin(t);
  const { availabilityReason } = await flagShown(t, SALIBA);
  for (const code of [SAKA, SALIBA]) await admin.mutation(api.availability.availability.set, { playerId: code, availability: "doubtful" });
  await syncWith(t, recordedOpening());

  expect(await flagShown(t, SAKA)).toEqual({ availability: "doubtful", availabilityReason: null, sidelineKind: null });
  expect(await flagShown(t, SALIBA)).toEqual({ availability: "doubtful", availabilityReason, sidelineKind: null });
});

test("S12.8: a man the admin sets available carries no reason, though the feed still has him out", async () => {
  const t = await synced();
  await (await asAdmin(t)).mutation(api.availability.availability.set, { playerId: SALIBA, availability: "available" });
  expect(await flagShown(t, SALIBA)).toEqual({ availability: "available", availabilityReason: null, sidelineKind: null });
});

test("the feed's availability moves under the admin's setting, which still wins", async () => {
  const t = await synced();
  await (await asAdmin(t)).mutation(api.availability.availability.set, { playerId: SAKA, availability: "doubtful" });

  const injured = recordedOpening();
  clubIn(injured, CLUB_ID.arsenal).sidelined!.push({ id: 1, player_id: SAKA, category: "injury", completed: false });
  await syncWith(t, injured);

  expect(await heldAvailability(t, SAKA)).toEqual({ availability: "doubtful", feed: "out", set: "doubtful", setKind: null });
});

test("the Availability tab lists every player set by hand, by name, with his club, positions, the feed's and the admin's", async () => {
  const t = await synced();
  const admin = await asAdmin(t);
  await admin.mutation(api.availability.availability.set, { playerId: SALIBA, availability: "doubtful" });
  await admin.mutation(api.availability.availability.set, { playerId: HAALAND, availability: "out" });

  const rows = await admin.query(api.availability.availability.setByHand, {});
  expect(rows.map(({ playerId, feed, set }) => [playerId, feed, set])).toEqual([
    [HAALAND, "available", "out"],
    [SALIBA, "out", "doubtful"],
  ]);
  expect(rows[0]).toMatchObject({ name: "Haaland", clubShortName: "MCI", clubName: "Man City" });
  expect(rows[0].positions).toEqual([]);
  await admin.mutation(api.positions.playerPositions.setPosition, { playerId: HAALAND, position: "ST" });
  expect((await admin.query(api.availability.availability.setByHand, {}))[0].positions).toEqual(["ST"]);
  expect(await admin.query(api.availability.availability.forAdmin, { playerId: SAKA })).toMatchObject({ playerId: SAKA, name: "Saka", clubShortName: "ARS", clubName: "Arsenal", feed: "available", set: null });
});

test("the Availability tab says what the feed has keeping a man out, and nothing for one it has fit", async () => {
  const t = await synced();
  const admin = await asAdmin(t);
  const feedKind = async (code: number) => (await admin.query(api.availability.availability.forAdmin, { playerId: code })).feedKind;
  expect(await feedKind(SALIBA)).toBe("injury");
  expect(await feedKind(SESSEGNON)).toBe("suspension");
  expect(await feedKind(SAKA)).toBeNull();
});

test("clearing a player the admin never set changes nothing", async () => {
  const t = await synced();

  await (await asAdmin(t)).mutation(api.availability.availability.set, { playerId: HAALAND, availability: null });

  expect(await heldAvailability(t, HAALAND)).toEqual({ availability: "available", feed: "available", set: null, setKind: null });
});

test("S06.16: the auto team reads a man the admin marks injured or suspended as out, and a kind goes with out alone", async () => {
  const t = await synced();
  const admin = await asAdmin(t);
  await admin.mutation(api.availability.availability.set, { playerId: SAKA, availability: "out", sidelineKind: "injury" });
  await admin.mutation(api.availability.availability.set, { playerId: HAALAND, availability: "out", sidelineKind: "suspension" });

  expect(await heldAvailability(t, SAKA)).toEqual({ availability: "out", feed: "available", set: "out", setKind: "injury" });
  expect(await heldAvailability(t, HAALAND)).toEqual({ availability: "out", feed: "available", set: "out", setKind: "suspension" });
  await expect(admin.mutation(api.availability.availability.set, { playerId: SAKA, availability: "doubtful", sidelineKind: "injury" })).rejects.toThrow("Only a player set out has an injury or suspension");

  await admin.mutation(api.availability.availability.set, { playerId: HAALAND, availability: "doubtful" });
  expect(await heldAvailability(t, HAALAND)).toEqual({ availability: "doubtful", feed: "available", set: "doubtful", setKind: null });
});

test("a player the site doesn't hold has no availability to read or set", async () => {
  const t = await synced();
  const admin = await asAdmin(t);

  expect(await heldAvailability(t, 1)).toBeNull();
  await expect(admin.mutation(api.availability.availability.set, { playerId: 1, availability: "out" })).rejects.toThrow("No player with id 1 is held");
});

test("only the admin sets a player's availability", async () => {
  const t = await synced();
  await asAdmin(t);

  await expectRefused((await actingAs(t, "manager@example.com")).mutation(api.availability.availability.set, { playerId: SAKA, availability: "out" }), refusals.notAdmin);
  expect((await heldAvailability(t, SAKA))?.set).toBeNull();
});
