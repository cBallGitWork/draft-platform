import { describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { refusals } from "../../../convex/shared/leagueAccess";
import { ADMIN, actingAs } from "../../support/convex/leagues.harness";
import { ARSENAL, insertClubs } from "../../support/convex/footballRows.harness";
import { FIRST_THRESHOLDS } from "../../../convex/positions/positionChanges";
import type { Start } from "../../../convex/positions/positions";
import { DAY_MS } from "../../../convex/shared/time";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { movedToFullBack } from "../../support/convex/positionStarts.harness";
import { asAdmin, heldPositions, newcastleMen, startsWaitForApproval, synced, syncPositionsWith } from "../../support/convex/positionsSync.harness";
import { BRENTFORD_CODE, NEWCASTLE, PLAYER, recordedPositions, SHEET } from "../../support/recorded/positions.payloads";
import { expectRefused, freshConvex } from "../../support/convex/test.harness";

test("S06.22 positions from real starts count at once, unconfirmed, until the admin turns it off", async () => {
  const t = await synced();
  expect(await heldPositions(t, PLAYER.barnes)).toEqual({ W: "starts?" });
  await startsWaitForApproval(t);
  expect(await heldPositions(t, PLAYER.barnes)).toEqual({ W: "label?" });
});

test("until the admin approves them, a player's starts are proposals and he plays on his label, unconfirmed", async () => {
  const t = await synced();
  await startsWaitForApproval(t);

  const barnes = await (await asAdmin(t)).query(api.positions.playerPositions.ofPlayer, { playerId: PLAYER.barnes });

  expect(barnes.proposals).toEqual(["W"]);
  expect(await heldPositions(t, PLAYER.barnes)).toEqual({ W: "label?" }); // "Left Wing"
  expect(await heldPositions(t, PLAYER.joelinton)).toEqual({ CM: "label?" }); // "Central Midfield"
});

test("approving a player confirms what his starts give him, and drops his label", async () => {
  const t = await synced();

  await (await asAdmin(t)).mutation(api.positions.playerPositions.approvePlayer, { playerId: PLAYER.joelinton });

  expect(await heldPositions(t, PLAYER.joelinton)).toEqual({ CM: "starts" });
  expect((await (await asAdmin(t)).query(api.positions.playerPositions.ofPlayer, { playerId: PLAYER.joelinton })).proposals).toEqual([]);
});

test("approving a club approves each of its men and no other club's, and one with too few starts keeps his label, confirmed", async () => {
  const t = await synced();
  expect(await heldPositions(t, PLAYER.kelleher)).toEqual({ GK: "label?" });

  const approved = await (await asAdmin(t)).mutation(api.positions.playerPositions.approveClub, { clubId: NEWCASTLE.code });

  expect(approved).toBe(newcastleMen().length);
  expect(await heldPositions(t, PLAYER.barnes)).toEqual({ W: "starts" });
  expect(await heldPositions(t, PLAYER.thiaw)).toEqual({ CB: "starts" });
  expect(await heldPositions(t, PLAYER.hall)).toEqual({ FB: "label" }); // two starts at full back
  expect(await heldPositions(t, PLAYER.kelleher)).toEqual({ GK: "label?" }); // another club's, untouched
});

test("the admin's panel on a man says where his starts put him, the most first, with the newest match there and its gameweek", async () => {
  const t = await synced();
  const starts = movedToFullBack(FIRST_THRESHOLDS.flagAfter);
  await t.run(async (ctx) => {
    const row = await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", PLAYER.barnes)).unique();
    await ctx.db.patch("playerPositions", row!._id, { starts });
    const newest = { homeClubId: NEWCASTLE.code, awayClubId: BRENTFORD_CODE, kickoff: 8 * DAY_MS };
    await ctx.db.insert("fixtures", { ...newest, fixtureId: 8, gameweek: 13, competition: PREMIER_LEAGUE });
  });
  const barnes = await (await asAdmin(t)).query(api.positions.playerPositions.ofPlayer, { playerId: PLAYER.barnes });
  expect(barnes.starts).toEqual([
    { position: "CB", starts: 5, last: { kickoff: 5 * DAY_MS, gameweek: null } }, // no match held
    { position: "FB", starts: 3, last: { kickoff: 8 * DAY_MS, gameweek: 13 } },
  ]);
  expect(barnes).toMatchObject({ label: "Left Wing", unplacedArea: null });
});

test("a new signing with no starts plays on his label, unconfirmed until the admin approves him", async () => {
  const t = await synced();
  expect(await heldPositions(t, PLAYER.steur)).toEqual({ CM: "label?" }); // "Central Midfield"

  await (await asAdmin(t)).mutation(api.positions.playerPositions.approvePlayer, { playerId: PLAYER.steur });

  expect(await heldPositions(t, PLAYER.steur)).toEqual({ CM: "label" });
});

test("with positions counting at once, starts count unconfirmed until approved", async () => {
  const t = await synced();

  await (await asAdmin(t)).mutation(api.positions.positionSettings.setApproveMode, { approveMode: "countAtOnce" });

  expect(await heldPositions(t, PLAYER.barnes)).toEqual({ W: "starts?" });
  expect((await (await asAdmin(t)).query(api.positions.playerPositions.ofPlayer, { playerId: PLAYER.barnes })).proposals).toEqual(["W"]);
});

test("the admin's corrections survive a recount: SS he marks stays, and a position he removes stays off", async () => {
  const t = freshConvex();
  const payloads = recordedPositions();
  for (const round of Object.values(payloads.schedules).flat().flatMap((stage) => stage.rounds!)) {
    round.fixtures = round.fixtures!.filter(({ id }) => id !== SHEET.newcastleLateNov);
  }
  await syncPositionsWith(t, payloads);
  await (await asAdmin(t)).mutation(api.positions.playerPositions.approvePlayer, { playerId: PLAYER.woltemade });
  await (await asAdmin(t)).mutation(api.positions.playerPositions.setPosition, { playerId: PLAYER.woltemade, position: "SS" });
  await (await asAdmin(t)).mutation(api.positions.playerPositions.removePosition, { playerId: PLAYER.woltemade, position: "ST" });

  await syncPositionsWith(t, recordedPositions()); // his fourth start up front arrives

  expect(await heldPositions(t, PLAYER.woltemade)).toEqual({ SS: "admin" });
  expect((await (await asAdmin(t)).query(api.positions.playerPositions.ofPlayer, { playerId: PLAYER.woltemade })).proposals).toEqual([]);
});

test("a position the admin sets stays until he removes it, and setting it again undoes a removal", async () => {
  const t = await synced();
  await (await asAdmin(t)).mutation(api.positions.playerPositions.approvePlayer, { playerId: PLAYER.thiaw });

  await (await asAdmin(t)).mutation(api.positions.playerPositions.setPosition, { playerId: PLAYER.thiaw, position: "FB" });
  expect(await heldPositions(t, PLAYER.thiaw)).toEqual({ CB: "starts", FB: "admin" });

  await (await asAdmin(t)).mutation(api.positions.playerPositions.removePosition, { playerId: PLAYER.thiaw, position: "FB" });
  expect(await heldPositions(t, PLAYER.thiaw)).toEqual({ CB: "starts" });

  await (await asAdmin(t)).mutation(api.positions.playerPositions.setPosition, { playerId: PLAYER.thiaw, position: "FB" });
  expect(await heldPositions(t, PLAYER.thiaw)).toEqual({ CB: "starts", FB: "admin" });
});

test("a player no feed has named has no positions until the admin sets one", async () => {
  const t = freshConvex();
  const unknown = 999_999;
  expect(await heldPositions(t, unknown)).toEqual({});

  await (await asAdmin(t)).mutation(api.positions.playerPositions.setPosition, { playerId: unknown, position: "GK" });

  expect(await heldPositions(t, unknown)).toEqual({ GK: "admin" });
});

describe("the admin's queue (#87)", () => {
  test("#87 Done: a new signing appears with his label, until the admin confirms it", async () => {
    const t = await synced();
    const admin = await asAdmin(t);
    expect((await admin.query(api.positions.playerPositions.queue, {})).newSignings).toContainEqual({
      playerId: PLAYER.steur,
      name: expect.any(String),
      fullName: expect.any(String),
      clubId: NEWCASTLE.code,
      positions: ["CM"],
      label: "Central Midfield",
    });

    await admin.mutation(api.positions.playerPositions.approvePlayer, { playerId: PLAYER.steur });

    expect((await admin.query(api.positions.playerPositions.queue, {})).newSignings.map((each) => each.playerId)).not.toContain(PLAYER.steur);
  });

  test("so is a man with too few starts at any place to have a position from them, who plays on his label", async () => {
    const t = await synced();
    expect((await (await asAdmin(t)).query(api.positions.playerPositions.queue, {})).newSignings).toContainEqual(
      expect.objectContaining({ playerId: PLAYER.hall, label: "Left Back" }),
    );
  });

  test("a man who has left the Premier League is in neither list", async () => {
    const t = await synced();
    await t.run(async (ctx) => {
      for (const code of [PLAYER.steur, PLAYER.barnes]) {
        const player = await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique();
        await ctx.db.patch("players", player!._id, { droppedAt: Date.now() });
      }
    });
    const { newSignings, waiting } = await (await asAdmin(t)).query(api.positions.playerPositions.queue, {});
    expect(waiting.map((each) => each.playerId)).not.toContain(PLAYER.barnes);
    expect(newSignings.map((each) => each.playerId)).not.toContain(PLAYER.steur);
  });

  test("a man whose positions row has no player held is in neither list, and the queue still loads", async () => {
    const t = await synced();
    await t.run(async (ctx) => {
      for (const code of [PLAYER.steur, PLAYER.barnes]) {
        const player = await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", code)).unique();
        await ctx.db.delete("players", player!._id);
      }
    });
    const { newSignings, waiting } = await (await asAdmin(t)).query(api.positions.playerPositions.queue, {});
    expect(waiting.map((each) => each.playerId)).not.toContain(PLAYER.barnes);
    expect(newSignings.map((each) => each.playerId)).not.toContain(PLAYER.steur);
  });

  test("a man whose starts wait for approval is in it with what they'd give him, until approved", async () => {
    const t = await synced();
    await startsWaitForApproval(t);
    const admin = await asAdmin(t);
    expect((await admin.query(api.positions.playerPositions.queue, {})).waiting).toContainEqual(
      expect.objectContaining({ playerId: PLAYER.barnes, proposals: [{ position: "W", starts: expect.any(Number) }] }),
    );

    await admin.mutation(api.positions.playerPositions.approvePlayer, { playerId: PLAYER.barnes });

    expect((await admin.query(api.positions.playerPositions.queue, {})).waiting.map((each) => each.playerId)).not.toContain(PLAYER.barnes);
  });

  test("S06.1 a man with no position waits for his area, even one no feed has named, until it or a position is set", async () => {
    const t = await synced();
    const admin = await asAdmin(t);
    const barnes = await t.run((ctx) => ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", PLAYER.barnes)).unique());
    const { _id, _creationTime, ...asBarnes } = barnes!;
    const [setAnArea, givenAPosition, leftWaiting] = [901, 902, 903];
    await t.run(async (ctx) => {
      for (const code of [setAnArea, givenAPosition, leftWaiting]) await ctx.db.insert("players", { ...asBarnes, playerId: code });
    });
    const unplaced = async () => (await admin.query(api.positions.playerPositions.queue, {})).unplaced.map((each) => each.playerId);
    expect(await unplaced()).toEqual(expect.arrayContaining([setAnArea, givenAPosition, leftWaiting]));
    expect(await unplaced()).not.toContain(PLAYER.barnes);

    await admin.mutation(api.positions.unplacedAreas.setUnplacedArea, { playerId: setAnArea, area: "midfield" });
    await admin.mutation(api.positions.playerPositions.setPosition, { playerId: givenAPosition, position: "ST" });
    const still = await unplaced();
    expect(still).toContain(leftWaiting);
    expect(still).not.toContain(setAnArea);
    expect(still).not.toContain(givenAPosition);
  });

  test("S06.14 with positions counting at once, a new one is used and never waits, while one flagged or removed still comes to him", async () => {
    const t = await synced();
    const admin = await asAdmin(t);
    await admin.mutation(api.positions.positionSettings.setApproveMode, { approveMode: "countAtOnce" });
    const queueNow = () => admin.query(api.positions.playerPositions.queue, {});

    expect(await heldPositions(t, PLAYER.barnes)).toEqual({ W: "starts?" });
    expect((await queueNow()).waiting).toEqual([]);

    const barnesStarted = (starts: Start[]) =>
      t.run(async (ctx) => {
        const row = await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", PLAYER.barnes)).unique();
        await ctx.db.patch("playerPositions", row!._id, { starts });
      });
    await barnesStarted(movedToFullBack(FIRST_THRESHOLDS.flagAfter));
    expect(await queueNow()).toMatchObject({ waiting: [], flagged: [{ playerId: PLAYER.barnes, position: "CB" }], removed: [] });

    await barnesStarted(movedToFullBack(FIRST_THRESHOLDS.removeAfter));
    expect(await queueNow()).toMatchObject({ waiting: [], flagged: [], removed: [{ playerId: PLAYER.barnes, position: "CB" }] });
  });
});

test("everything here is the admin's alone: anyone else signed in is refused", async () => {
  const t = await synced();
  vi.stubEnv("ADMIN_EMAIL", ADMIN);
  const someone = await actingAs(t, "someone@example.com");
  const code = PLAYER.barnes;
  const before = await heldPositions(t, code);
  for (const call of [
    () => someone.query(api.positions.playerPositions.ofPlayer, { playerId: code }),
    () => someone.query(api.positions.playerPositions.queue, {}),
    () => someone.query(api.positions.playerPositions.find, { text: "Barnes" }),
    () => someone.mutation(api.positions.playerPositions.approvePlayer, { playerId: code }),
    () => someone.mutation(api.positions.playerPositions.approveClub, { clubId: NEWCASTLE.code }),
    () => someone.mutation(api.positions.playerPositions.setPosition, { playerId: code, position: "SS" }),
    () => someone.mutation(api.positions.playerPositions.removePosition, { playerId: code, position: "W" }),
    () => someone.mutation(api.positions.unplacedAreas.setUnplacedArea, { playerId: code, area: "defence" }),
    () => someone.mutation(api.positions.positionSettings.setApproveMode, { approveMode: "countAtOnce" }),
  ]) {
    await expectRefused(call(), refusals.notAdmin);
  }
  await expectRefused(t.query(api.positions.playerPositions.queue, {}), refusals.signedOut);
  expect(await heldPositions(t, code)).toEqual(before);
});

describe("finding a player to correct (#87)", () => {
  test("by name, with his positions now, never one who has left", async () => {
    const t = await synced();
    const admin = await asAdmin(t);
    await admin.mutation(api.positions.playerPositions.setPosition, { playerId: PLAYER.kelleher, position: "GK" });
    expect(await admin.query(api.positions.playerPositions.find, { text: "Kelleher" })).toEqual([
      expect.objectContaining({ playerId: PLAYER.kelleher, fullName: "Caoimhín Kelleher", positions: expect.arrayContaining([{ position: "GK", source: "admin", confirmed: true, flaggedElsewhere: null }]) }),
    ]);
    expect(await admin.query(api.positions.playerPositions.find, { text: "  " })).toEqual([]);

    await t.run(async (ctx) => {
      const player = await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", PLAYER.kelleher)).unique();
      await ctx.db.patch("players", player!._id, { droppedAt: Date.now() });
    });
    expect(await admin.query(api.positions.playerPositions.find, { text: "Kelleher" })).toEqual([]);
  });

  test("S15.20 by his name folded to plain letters, short or full: Ødegaard is found by 'Odegaard', 'odeg' and 'Ødegaard', and each typed word may start any of his, whatever the hyphen or apostrophe (#4508)", async () => {
    const t = await synced();
    const admin = await asAdmin(t);
    const club = await t.run(async (ctx) => (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", PLAYER.kelleher)).unique())!.clubId);
    await t.run(async (ctx) => {
      await ctx.db.insert("players", { playerId: 5100, name: "Ødegaard", fullName: "Martin Ødegaard", clubId: club, competition: PREMIER_LEAGUE });
      await ctx.db.insert("players", { playerId: 5101, name: "Dewsbury-Hall", fullName: "Kiernan Dewsbury-Hall", clubId: club, competition: PREMIER_LEAGUE });
      await ctx.db.insert("players", { playerId: 5102, name: "O'Brien", fullName: "Jake O'Brien", clubId: club, competition: PREMIER_LEAGUE });
    });
    const found = async (text: string) => (await admin.query(api.positions.playerPositions.find, { text })).map(({ playerId }) => playerId);
    const typed = [[5100, ["Odegaard", "odeg", "Ødegaard"]], [5101, ["Dewsbury Hall", "Dewsbury-Hall", "Kiernan Hall"]], [5102, ["O'Brien", "O’Brien"]]] as const;
    for (const [code, texts] of typed) for (const text of texts) expect(await found(text)).toEqual([code]);
  });

  test("the queue carries the clubs, by name, and how starts count", async () => {
    const t = await synced();
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL]);
      await ctx.db.insert("clubs", { clubId: 99, name: "Relegated", shortName: "REL", droppedAt: Date.now() });
    });
    const admin = await asAdmin(t);
    expect(await admin.query(api.positions.playerPositions.queue, {})).toMatchObject({
      clubs: [
        { clubId: 3, name: "Arsenal" },
        { clubId: BRENTFORD_CODE, name: "Brentford" },
        { clubId: NEWCASTLE.code, name: "Newcastle" },
      ],
      approveMode: "countAtOnce",
    });
    await startsWaitForApproval(t);
    expect((await admin.query(api.positions.playerPositions.queue, {})).approveMode).toBe("proposals");
  });
});
