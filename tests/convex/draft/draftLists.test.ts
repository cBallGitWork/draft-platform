import { beforeEach, describe, expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { DRAFT_LIST_MOST } from "../../../convex/draft/draftLimits";
import { api } from "../../../convex/_generated/api";
import { draftListRefusals, listsOf } from "../../../convex/draft/draftLists";
import { refusals } from "../../../convex/shared/leagueAccess";
import { draftStarted, LIVE_DRAFT_ROUNDS } from "../../support/convex/draft.harness";
import { listsAs, listsLeague, manyPlayers, namesOn as namesIn, playerLeaves } from "../../support/convex/draftLists.harness";
import { ARSENAL, CHELSEA, GONE, ODEGAARD, PALMER, SAKA, UNHELD } from "../../support/convex/footballRows.harness";
import { ADMIN, COMMISSIONER, MANAGERS, actingAs, addManager, addManagers, adminCreatesLeague, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// A manager's draft queue and do-not-draft list (#1092, spec/04 The queue and the ranking): the
// team's, private to it, no player on both, 250 each, and changeable between picks once the draft
// has started, a drafted player staying listed. The shortlist feeding the queue: shortlistQueue.test.ts.

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
beforeEach(async () => {
  ({ t, leagueId, teams } = await listsLeague());
});

const as = (email: string, league = leagueId) => listsAs(t, league, email);
const namesOn = (email: string, league = leagueId) => namesIn(t, league, email);

describe("a manager's own queue", () => {
  test("starts empty, as does his do-not-draft list", async () => {
    expect(await namesOn(ANN)).toEqual({ queue: [], doNotDraft: [] });
  });

  test("a player added goes to the bottom, with his club and who owns him", async () => {
    const ann = await as(ANN);
    await ann.queue(SAKA.playerId);
    await ann.queue(PALMER.playerId);
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: teams[1], playerId: PALMER.playerId }));
    expect((await ann.mine())?.queue).toEqual([
      { playerId: SAKA.playerId, name: "Saka", fullName: "Bukayo Saka", club: ARSENAL, ownerTeamName: null, gone: false, position: "W" },
      { playerId: PALMER.playerId, name: "Palmer", fullName: "Cole Palmer", club: CHELSEA, ownerTeamName: teamNumbered(2), gone: false, position: "CAM" },
    ]);
  });

  test("a player added twice keeps his first place", async () => {
    const ann = await as(ANN);
    for (const code of [SAKA.playerId, PALMER.playerId, SAKA.playerId]) await ann.queue(code);
    expect((await namesOn(ANN))?.queue).toEqual(["Saka", "Palmer"]);
  });

  test("is reordered by moving a player to a place, the rest shifting", async () => {
    const ann = await as(ANN);
    for (const code of [SAKA.playerId, PALMER.playerId, ODEGAARD.playerId]) await ann.queue(code);
    await ann.move(ODEGAARD.playerId, 1);
    expect((await namesOn(ANN))?.queue).toEqual(["Ødegaard", "Saka", "Palmer"]);
    await ann.move(ODEGAARD.playerId, 3);
    expect((await namesOn(ANN))?.queue).toEqual(["Saka", "Palmer", "Ødegaard"]);
    await ann.move(PALMER.playerId, 2);
    expect((await namesOn(ANN))?.queue).toEqual(["Saka", "Palmer", "Ødegaard"]);
  });

  test.each([0, 3, 1.5])("refuses a move to place %s, which isn't in it", async (place) => {
    const ann = await as(ANN);
    for (const code of [SAKA.playerId, PALMER.playerId]) await ann.queue(code);
    await expectRefused(ann.move(SAKA.playerId, place), draftListRefusals.noPlace(2));
    expect((await namesOn(ANN))?.queue).toEqual(["Saka", "Palmer"]);
  });

  // The hidden player ranked first, between the others, and last: the manager sees the other three.
  test.each([0, 1, 3])("S04.34 counts places as he sees them, a player with no position hidden at place %s of it", async (hiddenAt) => {
    const [hidden, ...seen] = await manyPlayers(t, 4);
    const queue = [...seen.slice(0, hiddenAt), hidden, ...seen.slice(hiddenAt)];
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("playerPositions").withIndex("by_playerId", (q) => q.eq("playerId", hidden)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { set: [] });
      await ctx.db.insert("draftLists", { leagueId, teamId: teams[0], queue, doNotDraft: [] });
    });
    const ann = await as(ANN);
    const seenNow = async () => (await ann.mine())?.queue.map(({ playerId }) => playerId);
    const [first, second, third] = seen;

    await ann.move(first, 2);
    expect(await seenNow()).toEqual([second, first, third]);
    await ann.move(first, 3);
    expect(await seenNow()).toEqual([second, third, first]);
    await ann.move(first, 1);
    expect(await seenNow()).toEqual([first, second, third]);
    await expectRefused(ann.move(first, 4), draftListRefusals.noPlace(3));
    expect((await t.run((ctx) => listsOf(ctx, teams[0])))?.queue).toHaveLength(4);
  });

  test("refuses moving a player not in it", async () => {
    const ann = await as(ANN);
    await expectRefused(ann.move(SAKA.playerId, 1), draftListRefusals.notQueued("Saka"));
    await ann.queue(PALMER.playerId);
    await expectRefused(ann.move(SAKA.playerId, 1), draftListRefusals.notQueued("Saka"));
    await expectRefused(ann.move(UNHELD, 1), refusals.noPlayer);
  });

  test("refuses a player added by hand who is already on a team, saying he's taken (S04.26)", async () => {
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: teams[1], playerId: PALMER.playerId }));
    await expectRefused((await as(ANN)).queue(PALMER.playerId), draftListRefusals.taken("Palmer", teamNumbered(2)));
    expect((await namesOn(ANN))?.queue).toEqual([]);
  });

  test("a player removed is off it, the rest keeping their order; removing one not on it changes nothing", async () => {
    const ann = await as(ANN);
    for (const code of [SAKA.playerId, PALMER.playerId, ODEGAARD.playerId]) await ann.queue(code);
    await ann.unqueue(PALMER.playerId);
    await ann.unqueue(PALMER.playerId);
    expect((await namesOn(ANN))?.queue).toEqual(["Saka", "Ødegaard"]);
  });
});

describe("a manager's own do-not-draft list", () => {
  test("holds the players added, by name; one removed is off it", async () => {
    const ann = await as(ANN);
    for (const code of [SAKA.playerId, PALMER.playerId, PALMER.playerId]) await ann.rule(code);
    expect((await namesOn(ANN))?.doNotDraft).toEqual(["Palmer", "Saka"]);
    await ann.unrule(SAKA.playerId);
    await ann.unrule(SAKA.playerId);
    expect(await namesOn(ANN)).toEqual({ queue: [], doNotDraft: ["Palmer"] });
  });

  test("no player is on both: adding him to one takes him off the other", async () => {
    const ann = await as(ANN);
    for (const code of [SAKA.playerId, PALMER.playerId, ODEGAARD.playerId]) await ann.queue(code);
    await ann.rule(PALMER.playerId);
    expect(await namesOn(ANN)).toEqual({ queue: ["Saka", "Ødegaard"], doNotDraft: ["Palmer"] });
    await ann.queue(PALMER.playerId);
    expect(await namesOn(ANN)).toEqual({ queue: ["Saka", "Ødegaard", "Palmer"], doNotDraft: [] });
  });
});

describe("both lists", () => {
  test("can be changed between picks once the draft has started, and a drafted player stays listed", async () => {
    const ann = await as(ANN);
    await ann.queue(SAKA.playerId);
    await draftStarted(t, leagueId, teams, LIVE_DRAFT_ROUNDS);
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: teams[1], playerId: SAKA.playerId }));
    await ann.queue(PALMER.playerId);
    await ann.queue(ODEGAARD.playerId);
    await ann.move(ODEGAARD.playerId, 1);
    await ann.unqueue(PALMER.playerId);
    await ann.rule(PALMER.playerId);
    expect(await namesOn(ANN)).toEqual({ queue: ["Ødegaard", "Saka"], doNotDraft: ["Palmer"] });
    expect((await ann.mine())?.queue[1]).toMatchObject({ name: "Saka", ownerTeamName: teamNumbered(2) });
  });

  test("a player who leaves the Premier League after he was added stays, marked gone", async () => {
    await (await as(ANN)).queue(SAKA.playerId);
    await playerLeaves(t, SAKA.playerId);
    expect((await (await as(ANN)).mine())?.queue[0]).toMatchObject({ name: "Saka", gone: true });
  });

  test.each(["queue", "doNotDraft"] as const)(`the %s holds at most ${DRAFT_LIST_MOST}, the other list apart`, async (list) => {
    const codes = await manyPlayers(t, DRAFT_LIST_MOST);
    await t.run((ctx) => ctx.db.insert("draftLists", { leagueId, teamId: teams[0], queue: [], doNotDraft: [], [list]: codes }));
    const ann = await as(ANN);
    const add = list === "queue" ? ann.queue : ann.rule;
    await expectRefused(add(SAKA.playerId), draftListRefusals.full(list));
    await add(codes[0]);
    await (list === "queue" ? ann.rule : ann.queue)(SAKA.playerId);
    expect((await ann.mine())?.[list]).toHaveLength(DRAFT_LIST_MOST);
  });

  test.each([
    ["no such player", UNHELD, refusals.noPlayer],
    ["a player who has left the Premier League", GONE.playerId, draftListRefusals.playerGone("Gone")],
  ])("refuse %s", async (_what, code, refusal) => {
    await expectRefused((await as(ANN)).queue(code), refusal);
    await expectRefused((await as(ANN)).rule(code), refusal);
    expect(await namesOn(ANN)).toEqual({ queue: [], doNotDraft: [] });
  });
});

describe("private to the team", () => {
  test("another manager can't see or change them: each team's are its own", async () => {
    await (await as(ANN)).queue(SAKA.playerId);
    await (await as(ANN)).rule(PALMER.playerId);
    const bob = await as(BOB);
    expect(await namesOn(BOB)).toEqual({ queue: [], doNotDraft: [] });
    await bob.unqueue(SAKA.playerId);
    await bob.unrule(PALMER.playerId);
    await expectRefused(bob.move(SAKA.playerId, 1), draftListRefusals.notQueued("Saka"));
    expect(await namesOn(ANN)).toEqual({ queue: ["Saka"], doNotDraft: ["Palmer"] });
  });

  test("a manager who leaves keeps them for auto-pick while the team is vacated; whoever takes it next starts empty (S04.15)", async () => {
    await (await as(ANN)).queue(SAKA.playerId);
    await (await as(ANN)).rule(PALMER.playerId);
    await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });
    const vacatedLists = await t.run((ctx) => listsOf(ctx, teams[0]));
    expect(vacatedLists).toMatchObject({ queue: [SAKA.playerId], doNotDraft: [PALMER.playerId] });
    await addManager(t, leagueId, MANAGERS[2], teams[0]);
    expect(await namesOn(MANAGERS[2])).toEqual({ queue: [], doNotDraft: [] });
    expect(await t.run((ctx) => listsOf(ctx, teams[0]))).toBeNull();
  });

  test("they are per league: Ann's in another league are different lists", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Another League");
    await addManagers(t, otherLeague, [ANN]);
    await (await as(ANN)).queue(SAKA.playerId);
    expect(await namesOn(ANN, otherLeague)).toEqual({ queue: [], doNotDraft: [] });
  });

  test.each([COMMISSIONER, ADMIN])("%s, running no team, gets nothing, and can't change them", async (email) => {
    await (await as(ANN)).queue(SAKA.playerId);
    const runner = await as(email);
    expect(await runner.mine()).toBeNull();
    await expectRefused(runner.queue(SAKA.playerId), refusals.runsNoTeam);
    await expectRefused(runner.rule(SAKA.playerId), refusals.runsNoTeam);
    await expectRefused(runner.unqueue(SAKA.playerId), refusals.runsNoTeam);
    await expectRefused(runner.move(SAKA.playerId, 1), refusals.runsNoTeam);
  });

  test("someone outside the league is refused", async () => {
    const outsider = await as(MANAGERS[4]);
    await expectRefused(outsider.mine(), refusals.notInLeague);
    await expectRefused(outsider.queue(SAKA.playerId), refusals.notInLeague);
  });
});
