import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { shortlistedReleasedLetter } from "../../../convex/scouting/shortlistWords";
import { SHORTLIST_MOST } from "../../../convex/scouting/shortlist";
import { shortlistRefusals } from "../../../convex/scouting/shortlistWords";
import { refusals } from "../../../convex/shared/leagueAccess";
import { ADMIN, COMMISSIONER, MANAGERS, actingAs, addManager, addManagers, adminCreatesLeague, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB, CAT, freshLeague } from "../../support/convex/leagues.harness";
import { startingName } from "../../../convex/mail/letterWords";
import { ARSENAL, CHELSEA, GONE, PALMER, SAKA, UNHELD, insertClubs, insertDroppedPlayer, insertPlayers } from "../../support/convex/footballRows.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// The shortlist (#374, spec/19 The shortlist): a manager's own list of players for the season, per
// league, private to the team; and the Mail letter to each manager whose shortlist holds a player
// when he is released (spec/16).

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB, CAT] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [{ ...SAKA, positions: ["W"] }, { ...PALMER, positions: ["CAM"] }]);
    await insertDroppedPlayer(ctx, GONE, Date.now());
  });
});

const as = async (email: string, league = leagueId) => {
  const person = await actingAs(t, email);
  return {
    add: (playerId: number) => person.mutation(api.scouting.shortlist.add, { leagueId: league, playerId }),
    remove: (playerId: number) => person.mutation(api.scouting.shortlist.remove, { leagueId: league, playerId }),
    mine: () => person.query(api.scouting.shortlist.mine, { leagueId: league }),
    letters: () => person.query(api.mail.mail.letters, {}),
  };
};
const namesOn = async (email: string, league = leagueId) => (await (await as(email, league)).mine())?.map((player) => player.name);

describe("a manager's own shortlist", () => {
  test("starts empty", async () => {
    expect(await namesOn(ANN)).toEqual([]);
  });

  test("a player added is on it, by name, with his club and who owns him", async () => {
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: teams[1], playerId: PALMER.playerId }));
    const ann = await as(ANN);
    await ann.add(SAKA.playerId);
    await ann.add(PALMER.playerId);
    expect(await ann.mine()).toEqual([
      { playerId: PALMER.playerId, name: "Palmer", fullName: "Cole Palmer", club: CHELSEA, positions: ["CAM"], ownerTeamName: teamNumbered(2), gone: false, onWaivers: null },
      { playerId: SAKA.playerId, name: "Saka", fullName: "Bukayo Saka", club: ARSENAL, positions: ["W"], ownerTeamName: null, gone: false, onWaivers: null },
    ]);
  });

  test("a released player on it is on waivers, from when a run may take him; an owned one isn't", async () => {
    const claimableFrom = Date.UTC(2026, 10, 11, 14);
    await t.run(async (ctx) => {
      await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[1], playerId: PALMER.playerId });
      await ctx.db.insert("waiverPlayers", { leagueId, playerId: SAKA.playerId, claimableFrom });
    });
    const ann = await as(ANN);
    await ann.add(SAKA.playerId);
    await ann.add(PALMER.playerId);
    expect((await ann.mine())?.map(({ name, onWaivers }) => [name, onWaivers])).toEqual([["Palmer", null], ["Saka", { claimableFrom }]]);
  });

  test("a player added twice is on it once", async () => {
    const ann = await as(ANN);
    await ann.add(SAKA.playerId);
    await ann.add(SAKA.playerId);
    expect(await namesOn(ANN)).toEqual(["Saka"]);
  });

  test("a player removed is off it; removing one not on it changes nothing", async () => {
    const ann = await as(ANN);
    await ann.add(SAKA.playerId);
    await ann.add(PALMER.playerId);
    await ann.remove(SAKA.playerId);
    await ann.remove(SAKA.playerId);
    expect(await namesOn(ANN)).toEqual(["Palmer"]);
  });

  test("a player who leaves the Premier League after he was added stays on it, marked gone", async () => {
    await (await as(ANN)).add(SAKA.playerId);
    await t.run(async (ctx) => {
      const saka = await ctx.db
        .query("players")
        .withIndex("by_playerId", (q) => q.eq("playerId", SAKA.playerId))
        .unique();
      await ctx.db.patch("players", saka!._id, { droppedAt: Date.now() });
    });
    expect((await (await as(ANN)).mine())?.[0]).toMatchObject({ name: "Saka", gone: true });
  });

  test(`holds at most ${SHORTLIST_MOST}`, async () => {
    await t.run(async (ctx) => {
      for (let code = 1; code <= SHORTLIST_MOST; code++) {
        await ctx.db.insert("players", { playerId: code, name: `Player ${code}`, fullName: `Player ${code}`, clubId: ARSENAL.clubId });
        await ctx.db.insert("shortlistPlayers", { leagueId, teamId: teams[0], playerId: code });
      }
    });
    await expectRefused((await as(ANN)).add(SAKA.playerId), shortlistRefusals.full(SHORTLIST_MOST));
  });

  test.each([
    ["no such player", UNHELD, refusals.noPlayer],
    ["a player who has left the Premier League", GONE.playerId, shortlistRefusals.playerGone("Gone")],
  ])("refuses %s", async (_what, code, refusal) => {
    await expectRefused((await as(ANN)).add(code), refusal);
  });
});

describe("private to the team", () => {
  test("another manager can't see it: each team's is its own", async () => {
    await (await as(ANN)).add(SAKA.playerId);
    await (await as(BOB)).add(PALMER.playerId);
    expect(await namesOn(ANN)).toEqual(["Saka"]);
    expect(await namesOn(BOB)).toEqual(["Palmer"]);
    expect(await namesOn(CAT)).toEqual([]);
  });

  test("Bob removing Saka takes him off only Bob's", async () => {
    await (await as(ANN)).add(SAKA.playerId);
    await (await as(BOB)).add(SAKA.playerId);
    await (await as(BOB)).remove(SAKA.playerId);
    expect(await namesOn(ANN)).toEqual(["Saka"]);
    expect(await namesOn(BOB)).toEqual([]);
  });

  test("it is per league: Ann's in another league is a different list", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Another League");
    await addManagers(t, otherLeague, [ANN]);
    await (await as(ANN)).add(SAKA.playerId);
    expect(await namesOn(ANN, otherLeague)).toEqual([]);
  });

  test("a new manager taking the team starts with it empty, and never sees the old one (S19.7)", async () => {
    await (await as(ANN)).add(SAKA.playerId);
    await (await as(BOB)).add(SAKA.playerId);
    await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });
    await addManager(t, leagueId, MANAGERS[3], teams[0]);

    expect(await namesOn(MANAGERS[3])).toEqual([]);
    expect(await namesOn(BOB)).toEqual(["Saka"]);
  });

  test.each([COMMISSIONER, ADMIN])("%s, running no team, has none, and can't add to one", async (email) => {
    expect(await (await as(email)).mine()).toBeNull();
    await expectRefused((await as(email)).add(SAKA.playerId), refusals.runsNoTeam);
    await expectRefused((await as(email)).remove(SAKA.playerId), refusals.runsNoTeam);
  });

  test("someone outside the league is refused", async () => {
    const outsider = MANAGERS[4];
    await expectRefused((await as(outsider)).mine(), refusals.notInLeague);
    await expectRefused((await as(outsider)).add(SAKA.playerId), refusals.notInLeague);
  });
});

describe("a shortlisted player released", () => {
  const release = async (by = COMMISSIONER) => {
    await (await actingAs(t, COMMISSIONER)).mutation(api.squads.squads.assign, { leagueId, playerId: SAKA.playerId, teamId: teams[2] });
    await (await actingAs(t, by)).mutation(api.squads.squads.release, { leagueId, playerId: SAKA.playerId });
  };
  const subject = shortlistedReleasedLetter("Saka", teamNumbered(3), COMMISSIONER).subject;
  const shortlistLetters = async (email: string) => (await (await as(email)).letters()).filter((letter) => letter.subject === subject);

  test("files a letter to each manager whose shortlist holds him, and to no one else", async () => {
    await (await as(ANN)).add(SAKA.playerId);
    await (await as(BOB)).add(SAKA.playerId);
    await release();
    expect(await shortlistLetters(ANN)).toEqual([
      expect.objectContaining({ ...shortlistedReleasedLetter("Saka", teamNumbered(3), startingName(COMMISSIONER)),leagueName: expect.any(String), read: false }),
    ]);
    expect(await shortlistLetters(BOB)).toHaveLength(1);
    expect(await shortlistLetters(CAT)).toEqual([]);
    expect(await shortlistLetters(COMMISSIONER)).toEqual([]);
  });

  test("names the admin as the admin", async () => {
    await (await as(ANN)).add(SAKA.playerId);
    await release(ADMIN);
    const adminSubject = shortlistedReleasedLetter("Saka", teamNumbered(3), "The admin");
    expect((await (await as(ANN)).letters()).find((letter) => letter.subject === adminSubject.subject)).toMatchObject(adminSubject);
  });

  test("he stays on the shortlist", async () => {
    await (await as(ANN)).add(SAKA.playerId);
    await release();
    expect(await namesOn(ANN)).toEqual(["Saka"]);
  });

  test("no shortlist holding him, no shortlist letter", async () => {
    await release();
    for (const email of [ANN, BOB, CAT]) expect(await shortlistLetters(email)).toEqual([]);
  });
});
