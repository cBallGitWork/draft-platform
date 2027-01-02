import { expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { SM_STATE } from "../../../convex/football/feed/sportmonksIds";
import { heldPlayerById } from "../../../convex/football/clubs/players";
import { clubsPlayingIn, fixtureById } from "../../../convex/football/matches/fixtures";
import { flagOf, markOf } from "../../../convex/shared/playerAvailability";
import { syncWith } from "../../support/convex/seasonSync.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { freshConvex, type TestConvex } from "../../support/convex/test.harness";
import { FIXTURE_ID, matchIn, PLAYER_ID, recordedOpening } from "../../support/recorded/season.payloads";

// The one mark a player carries (S05.57), split by reason (S05.59): read from the recorded season's
// feed rows and fixtures, the admin's setting over the feed's. In the recorded gameweek Arsenal play
// Coventry; Manchester City and Sessegnon's Fulham have no match.

const { saka: SAKA, haaland: HAALAND, saliba: SALIBA, sessegnon: SESSEGNON } = PLAYER_ID;

async function openingSynced(): Promise<TestConvex> {
  const t = freshConvex();
  await syncWith(t, recordedOpening());
  return t;
}

/** His mark in the gameweek Arsenal v Coventry is in. */
const markIn = (t: TestConvex, code: number) =>
  t.run(async (ctx) => {
    const { gameweek } = (await fixtureById(ctx, FIXTURE_ID.arsenalVCoventry))!;
    return markOf(ctx, await heldPlayerById(ctx, code, `no player ${code}`), await clubsPlayingIn(ctx, gameweek!));
  });

test.each([
  ["injured, with his injury, as Sportmonks has him", SALIBA, { mark: "injured", reason: "Back injury" }],
  ["suspended, with his ban, his club's blank week beaten by it", SESSEGNON, { mark: "suspended", reason: "Suspended - Expected back 7 Nov" }],
  ["no game, his club having no match", HAALAND, { mark: "noGame", reason: null }],
  ["nothing, fit with a match", SAKA, { mark: null, reason: null }],
] as const)("S05.57: a man read from the feed is %s", async (_what, code, expected) => {
  expect(await markIn(await openingSynced(), code)).toEqual(expected);
});

test("S05.57: the admin's setting wins over the feed's, and his out or doubt beats no game", async () => {
  const t = await openingSynced();
  const admin = await asAdmin(t);
  await admin.mutation(api.availability.availability.set, { playerId: SALIBA, availability: "available" });
  await admin.mutation(api.availability.availability.set, { playerId: SAKA, availability: "doubtful" });
  await admin.mutation(api.availability.availability.set, { playerId: HAALAND, availability: "out" });
  await admin.mutation(api.availability.availability.set, { playerId: SESSEGNON, availability: "doubtful" });

  expect(await markIn(t, SALIBA)).toEqual({ mark: null, reason: null });
  expect(await markIn(t, SAKA)).toEqual({ mark: "doubtful", reason: null });
  expect(await markIn(t, HAALAND)).toEqual({ mark: "injured", reason: null });
  expect(await markIn(t, SESSEGNON)).toEqual({ mark: "doubtful", reason: "Suspended - Expected back 7 Nov" });
});

test("S06.16: the admin's pick gives his mark whatever the feed says, and the feed's reason only where it is for the same thing", async () => {
  const t = await openingSynced();
  const admin = await asAdmin(t);
  await admin.mutation(api.availability.availability.set, { playerId: SALIBA, availability: "out", sidelineKind: "suspension" });
  await admin.mutation(api.availability.availability.set, { playerId: SESSEGNON, availability: "out", sidelineKind: "injury" });
  await admin.mutation(api.availability.availability.set, { playerId: HAALAND, availability: "out", sidelineKind: "suspension" });
  await admin.mutation(api.availability.availability.set, { playerId: SAKA, availability: "out", sidelineKind: "injury" });

  // Saliba is injured by the feed, Sessegnon suspended: each reads the admin's pick, never the feed's other reason.
  expect(await markIn(t, SALIBA)).toEqual({ mark: "suspended", reason: null });
  expect(await markIn(t, SESSEGNON)).toEqual({ mark: "injured", reason: null });
  expect(await markIn(t, HAALAND)).toEqual({ mark: "suspended", reason: null });
  expect(await markIn(t, SAKA)).toEqual({ mark: "injured", reason: null });
  expect(await t.run(async (ctx) => flagOf(ctx, await heldPlayerById(ctx, SALIBA, "no Saliba")))).toEqual({ availability: "out", availabilityReason: null, sidelineKind: "suspension" });

  await admin.mutation(api.availability.availability.set, { playerId: SESSEGNON, availability: "out", sidelineKind: "suspension" });
  expect(await markIn(t, SESSEGNON)).toEqual({ mark: "suspended", reason: "Suspended - Expected back 7 Nov" });
});

test("S06.16: a man set plain out before the admin could pick reads injured, without a ban's reason", async () => {
  const t = await openingSynced();
  await t.run(async (ctx) => {
    await ctx.db.insert("availabilitySettings", { playerId: SESSEGNON, availability: "out" });
    await ctx.db.insert("availabilitySettings", { playerId: SALIBA, availability: "out" });
  });

  expect(await markIn(t, SESSEGNON)).toEqual({ mark: "injured", reason: null });
  expect(await markIn(t, SALIBA)).toEqual({ mark: "injured", reason: "Back injury" });
});

test("S05.57: a match called off turns his club's men to no game at once", async () => {
  const t = await openingSynced();
  const calledOff = recordedOpening();
  matchIn(calledOff, FIXTURE_ID.arsenalVCoventry).state_id = SM_STATE.postponed;
  const gameweek = await t.run(async (ctx) => (await fixtureById(ctx, FIXTURE_ID.arsenalVCoventry))!.gameweek!);
  await syncWith(t, calledOff);

  expect(await t.run(async (ctx) => markOf(ctx, await heldPlayerById(ctx, SAKA, "no Saka"), await clubsPlayingIn(ctx, gameweek)))).toEqual({ mark: "noGame", reason: null });
});
