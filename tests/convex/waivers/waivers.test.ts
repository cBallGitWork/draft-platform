import { beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import { claimRefusals } from "../../../convex/waivers/waiverClaims";
import { dropRefusals } from "../../../convex/waivers/waivers";
import { WAIVER_MS } from "../../../convex/waivers/waiverLimits";
import { playerLeaves } from "../../support/convex/draftLists.harness";
import { changeRules, HELD_FIRST_RULES, rulesWith } from "../../support/convex/leagueRules.harness";
import { actingAs, adminCreatesLeague, COMMISSIONER, eventsIn, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB, TEAM_1 } from "../../support/convex/leagues.harness";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { holdPlayers, nameOf, passNextDeadline, SQUAD, squadMoves } from "../../support/convex/lineupSquad.harness";
import { cardActionOf, waiversOf } from "../../support/convex/screenReads.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { NEXT, runTimeAt, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import { FIRST_RUN_WITHIN_MS } from "../../../convex/waivers/waiverTimes";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";

// A manager's drop and a player's waiver state (#1197, spec/08 Waivers and free agency): a drop
// goes on waivers for at least 24 hours; a free agent picked up and dropped before the next
// deadline goes straight back to the free agents; no drop from the deadline until the gameweek's
// last match is over; a player new to the Premier League once the draft is over goes on waivers,
// as do those nobody drafts when the league says so; each drop files a Mail letter.

const DROPPED = SQUAD[SQUAD.length - 1];
/** A player the test holds itself, none of waiverLeague's Saka, Palmer and Rice. */
const FREE_AGENT = 9004;

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
let bobsTeam: Id<"teams">;

let w: WaiverLeague;
const lastEvent = async () => (await eventsIn(t, leagueId)).at(-1);

beforeEach(async () => {
  w = await waiverLeague();
  ({ t, leagueId, annsTeam, bobsTeam } = w);
});

describe("a drop", () => {
  test("puts the player on waivers for 24 hours, out of the squad, and tells the league in Mail", async () => {
    const at = Date.now();
    await w.drop(ANN, DROPPED);

    expect(await w.stateOf(DROPPED)).toEqual({ kind: "onWaivers", claimableFrom: at + WAIVER_MS });
    expect(WAIVER_MS).toBe(DAY_MS);
    expect(await lastEvent()).toMatchObject({ kind: "playerDropped", playerCode: DROPPED, teamId: annsTeam, toWaivers: true, by: ANN });
    expect(await w.lettersTo(BOB)).toContainEqual({
      subject: `${TEAM_1} dropped ${nameOf(DROPPED)}`,
      body: `${displayNameOf(ANN)} dropped ${nameOf(DROPPED)} from ${TEAM_1}. He's released, and bids on him settle in at least 24 hours.`, // one-home-ok: pins the whole letter a manager reads
    });
    const squad = await t.run((ctx) => ctx.db.query("squadPlayers").withIndex("by_teamId", (q) => q.eq("teamId", annsTeam)).collect());
    expect(squad.map(({ playerCode }) => playerCode)).not.toContain(DROPPED);
  });

  test("S15.3: of a player who has left the Premier League says so in the letter, never that bids on him settle", async () => {
    await playerLeaves(t, DROPPED);
    await w.drop(ANN, DROPPED);

    expect(await w.lettersTo(BOB)).toContainEqual({
      subject: `${TEAM_1} dropped ${nameOf(DROPPED)}`,
      body: `${displayNameOf(ANN)} dropped ${nameOf(DROPPED)} from ${TEAM_1}. Left the Premier League.`, // one-home-ok: pins the whole letter a manager reads
    });
  });

  test("is refused for a player in another team's squad, or in none", async () => {
    await expectRefused(w.drop(BOB, DROPPED), dropRefusals.notYours(nameOf(DROPPED)));
    await holdPlayers(t, [FREE_AGENT]);
    await expectRefused(w.drop(ANN, FREE_AGENT), dropRefusals.notYours(nameOf(FREE_AGENT)));
  });
});

describe("the churn rule", () => {
  /** FREE_AGENT on Bob's team as a free agent pickup makes him, now. */
  const pickedUp = async () => {
    await holdPlayers(t, [FREE_AGENT]);
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: bobsTeam, playerCode: FREE_AGENT, pickedUpAt: Date.now() }));
  };

  test("a free agent picked up and dropped before the next deadline goes straight back to the free agents", async () => {
    await pickedUp();
    await w.drop(BOB, FREE_AGENT);

    expect(await w.stateOf(FREE_AGENT)).toEqual({ kind: "freeAgent" });
    expect(await lastEvent()).toMatchObject({ kind: "playerDropped", playerCode: FREE_AGENT, toWaivers: false });
  });

  test("covers only the team that picked him up: moved by the commissioner, his new team's drop sends him to waivers (#1479, S08.6)", async () => {
    await pickedUp();
    await (await squadMoves(t, leagueId, COMMISSIONER)).move(FREE_AGENT, annsTeam);
    await w.drop(ANN, FREE_AGENT);

    expect(await w.stateOf(FREE_AGENT)).toEqual({ kind: "onWaivers", claimableFrom: Date.now() + WAIVER_MS });
  });

  test("once he has been in the squad for a deadline, a drop sends him to waivers", async () => {
    await pickedUp();
    await passNextDeadline(t);
    await w.matchIs(NEXT, "fullTime");
    await w.drop(BOB, FREE_AGENT);

    expect(await w.stateOf(FREE_AGENT)).toEqual({ kind: "onWaivers", claimableFrom: Date.now() + WAIVER_MS });
  });

  describe("S08.45: Drop's question says where the drop sends him (#4516)", () => {
    const cardOn = async (email: string, playerCode: number) => cardActionOf(await actingAs(t, email), leagueId, playerCode, Date.now());

    test("back to the free agents for a man signed since the last deadline, as the drop does", async () => {
      await pickedUp();
      expect(await cardOn(BOB, FREE_AGENT)).toMatchObject({ kind: "drop", goes: "freeAgent" });
      await w.drop(BOB, FREE_AGENT);
      expect(await w.stateOf(FREE_AGENT)).toEqual({ kind: "freeAgent" });
    });

    test("onto waivers for a man held over a deadline, as the drop does", async () => {
      await pickedUp();
      await passNextDeadline(t);
      await w.matchIs(NEXT, "fullTime");
      expect(await cardOn(BOB, FREE_AGENT)).toMatchObject({ kind: "drop", goes: "waivers" });
      await w.drop(BOB, FREE_AGENT);
      expect(await w.stateOf(FREE_AGENT)).toMatchObject({ kind: "onWaivers" });
    });

    test("onto waivers for a man moved in by the commissioner, as the drop does (S08.6)", async () => {
      await pickedUp();
      await (await squadMoves(t, leagueId, COMMISSIONER)).move(FREE_AGENT, annsTeam);
      expect(await cardOn(ANN, FREE_AGENT)).toMatchObject({ kind: "drop", goes: "waivers" });
    });

    test("S15.3: to nobody for a man who has left the Premier League", async () => {
      await playerLeaves(t, DROPPED);
      expect(await cardOn(ANN, DROPPED)).toMatchObject({ kind: "drop", goes: "gone" });
    });
  });
});

describe("the lock", () => {
  test("refuses a drop from the deadline until the gameweek's last match is over", async () => {
    await passNextDeadline(t);
    await expectRefused(w.drop(ANN, DROPPED), dropRefusals.locked, "before the match");
    await w.matchIs(NEXT, "live");
    await expectRefused(w.drop(ANN, DROPPED), dropRefusals.locked, "during it");

    await w.matchIs(NEXT, "fullTime");
    await w.drop(ANN, DROPPED);
    expect((await w.stateOf(DROPPED)).kind).toBe("onWaivers");
  });
});

describe("players no team holds", () => {
  test("a player who never joined a team is a free agent; one on a team says which", async () => {
    await holdPlayers(t, [FREE_AGENT]);
    expect(await w.stateOf(FREE_AGENT)).toEqual({ kind: "freeAgent" });
    expect(await w.stateOf(DROPPED)).toEqual({ kind: "owned", teamId: annsTeam, teamName: teamNumbered(1) });
  });

  test("a player new to the Premier League once the draft is over goes on waivers for the next run", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Still to draft");
    await t.mutation(internal.football.matches.footballRows.upsertPlayers, { competition: PREMIER_LEAGUE, rows: [{ code: FREE_AGENT, name: "New", fullName: "New Man", clubCode: 1 }] });

    expect(await w.stateOf(FREE_AGENT)).toEqual({ kind: "onWaivers", claimableFrom: Date.now() });
    const elsewhere = await t.run((ctx) =>
      ctx.db.query("waiverPlayers").withIndex("by_leagueId_and_playerCode", (q) => q.eq("leagueId", otherLeague).eq("playerCode", FREE_AGENT)).unique(),
    );
    expect(elsewhere).toBeNull();
  });

  describe("a player coming back to the Premier League (#1489, S08.8)", () => {
    const row = (code: number) => ({ code, name: "Back", fullName: "Back Again", clubCode: 1 });
    /** The feed stops sending the player, then sends him again. */
    const leavesAndComesBack = async (code: number) => {
      await t.run(async (ctx) => {
        const held = await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", code)).unique();
        if (held === null) throw new Error(`player ${code} isn't held`);
        await ctx.db.patch("players", held._id, { droppedAt: Date.now() - DAY_MS });
      });
      await t.mutation(internal.football.matches.footballRows.upsertPlayers, { competition: PREMIER_LEAGUE, rows: [row(code)] });
    };

    test("goes on waivers for the next run, like a first-time arrival", async () => {
      await holdPlayers(t, [FREE_AGENT]);
      await leavesAndComesBack(FREE_AGENT);

      expect(await w.stateOf(FREE_AGENT)).toEqual({ kind: "onWaivers", claimableFrom: Date.now() });
    });

    test("stays with a team still holding him", async () => {
      await leavesAndComesBack(DROPPED);

      expect(await w.stateOf(DROPPED)).toEqual({ kind: "owned", teamId: annsTeam, teamName: teamNumbered(1) });
    });

    test("keeps a later waiver time he already has", async () => {
      await w.drop(ANN, DROPPED);
      const before = await w.stateOf(DROPPED);
      await leavesAndComesBack(DROPPED);

      expect(await w.stateOf(DROPPED)).toEqual(before);
    });

    test("sent again with no gap stays a free agent", async () => {
      await holdPlayers(t, [FREE_AGENT]);
      await t.mutation(internal.football.matches.footballRows.upsertPlayers, { competition: PREMIER_LEAGUE, rows: [row(FREE_AGENT)] });

      expect(await w.stateOf(FREE_AGENT)).toEqual({ kind: "freeAgent" });
    });
  });

  test("a dropped player assigned to a team again is off waivers", async () => {
    await w.drop(ANN, DROPPED);
    await (await squadMoves(t, leagueId, COMMISSIONER)).assign(DROPPED, bobsTeam);

    expect(await t.run((ctx) => ctx.db.query("waiverPlayers").collect())).toEqual([]);
  });
});

describe("the player card's action (#1200)", () => {
  const actionOn = async (email: string, playerCode: number, now = Date.now()) => cardActionOf(await actingAs(t, email), leagueId, playerCode, now);
  const annsSquad = () => [...SQUAD].map((playerCode) => ({ playerCode, playerName: nameOf(playerCode) })).sort((one, other) => one.playerName.localeCompare(other.playerName));

  test("is a drop for the manager's own player, and nothing for another team's", async () => {
    expect(await actionOn(ANN, DROPPED)).toEqual({ kind: "drop", shut: false, goes: "waivers" });
    expect(await actionOn(BOB, DROPPED)).toEqual({ kind: "none" });
  });

  test("is a pickup for a free agent, with the manager's squad by name to name who goes", async () => {
    await holdPlayers(t, [FREE_AGENT]);
    expect(await actionOn(ANN, FREE_AGENT)).toEqual({ kind: "pickUp", squad: annsSquad(), full: false, shut: false });
    expect(await actionOn(BOB, FREE_AGENT)).toEqual({ kind: "pickUp", squad: [], full: false, shut: false });
  });

  test("is nothing for an unowned player who has left the Premier League: he is no free agent (#1469)", async () => {
    await holdPlayers(t, [FREE_AGENT]);
    await playerLeaves(t, FREE_AGENT);
    expect(await actionOn(ANN, FREE_AGENT)).toEqual({ kind: "none" });
  });

  test("S15.3: is nothing for a player on waivers who has left the Premier League, as a bid on him is refused", async () => {
    await playerLeaves(t, DROPPED);
    await w.drop(ANN, DROPPED);
    expect(await w.stateOf(DROPPED)).toMatchObject({ kind: "onWaivers" });
    await expectRefused(w.claim(BOB, DROPPED), claimRefusals.playerGone(nameOf(DROPPED)));
    expect(await actionOn(BOB, DROPPED)).toEqual({ kind: "none" });
  });

  test("is a claim for a player on waivers, saying the run that can first take him", async () => {
    await w.drop(ANN, DROPPED);
    const action = await actionOn(BOB, DROPPED);
    const { claimableFrom } = (await w.stateOf(DROPPED)) as { claimableFrom: number };
    expect(action).toEqual({ kind: "claim", firstRun: expect.objectContaining({ at: expect.any(Number) }), squad: [], full: false, shut: false, closed: false, order: "reverseStandings", wonBid: false, bids: [], promised: [] });
    const firstRunAt = (action as { firstRun: { at: number } }).firstRun.at;
    expect(firstRunAt).toBeGreaterThanOrEqual(claimableFrom);
    expect(firstRunAt).toBeLessThan(claimableFrom + 7 * DAY_MS);
    // Once that run has gone by without taking him, the card names the next (#1467).
    const later = (await actionOn(BOB, DROPPED, firstRunAt + FIRST_RUN_WITHIN_MS)) as { firstRun: { at: number } };
    expect(later.firstRun.at).toBeGreaterThan(firstRunAt);
  });

  test("S08.32: a claim holds his own team's bids on that player, first first, each with who it drops, and nobody else's", async () => {
    const [firstToGo, thenToGo, otherOnWaivers] = SQUAD;
    await w.drop(ANN, DROPPED);
    await w.drop(ANN, otherOnWaivers);
    const first = await w.claim(ANN, DROPPED, firstToGo);
    await w.claim(ANN, otherOnWaivers);
    const then = await w.claim(ANN, DROPPED, thenToGo);
    expect(await actionOn(ANN, DROPPED)).toMatchObject({
      kind: "claim",
      bids: [
        { claimId: first, dropName: nameOf(firstToGo) },
        { claimId: then, dropName: nameOf(thenToGo) },
      ],
    });
    expect(await actionOn(BOB, DROPPED)).toMatchObject({ kind: "claim", bids: [] });
  });

  test("S08.32: a claim says the league's bid order, and whether a bid his team won still holds it at the back", async () => {
    await w.drop(ANN, DROPPED);
    // Bob's team won a claim at a run after gameweek 4 ended, and none has since.
    await t.run((ctx) => ctx.db.insert("waiverOrders", { leagueId, winners: [bobsTeam], gameweek: NEXT - 1, ranAt: Date.now() - DAY_MS }));
    expect(await actionOn(BOB, DROPPED)).toMatchObject({ kind: "claim", order: "reverseStandings", wonBid: true });
    expect(await actionOn(ANN, DROPPED)).toMatchObject({ kind: "claim", order: "reverseStandings", wonBid: false });
    // Under reverse table order the win counts only until the next gameweek ends.
    await w.gameweekEnds(NEXT);
    expect(await actionOn(BOB, DROPPED)).toMatchObject({ kind: "claim", wonBid: false });
  });

  test("S03.11, S08.32: a changed bid order shows on a claim only from the next deadline, as the runs settle by it", async () => {
    await w.drop(ANN, DROPPED);
    await changeRules(t, leagueId, rulesWith({ waivers: { ...HELD_FIRST_RULES.waivers, order: "rotating" } }));
    expect(await actionOn(BOB, DROPPED)).toMatchObject({ kind: "claim", order: "reverseStandings" });
    await passNextDeadline(t);
    expect(await actionOn(BOB, DROPPED)).toMatchObject({ kind: "claim", order: "rotating" });
  });

  test("S08.32, S03.11: a changed bid order shows on the card before the deadline once his first run falls after it, while Claims keeps the type its list is in", async () => {
    const bob = await actingAs(t, BOB);
    const { teams, windowShuts } = await waiversOf(bob, leagueId);
    const deadline = windowShuts!.at;
    vi.setSystemTime(deadline - HOUR_MS);
    await w.drop(ANN, DROPPED);
    await changeRules(t, leagueId, rulesWith({ waivers: { ...HELD_FIRST_RULES.waivers, order: "rotating" } }));

    const action = await actionOn(BOB, DROPPED);
    expect(action).toMatchObject({ kind: "claim", order: "rotating" });
    expect((action as { firstRun: { at: number } }).firstRun.at).toBeGreaterThan(deadline);
    const claims = await waiversOf(bob, leagueId);
    expect(claims.runs[0].at).toBeGreaterThan(deadline);
    expect(claims).toMatchObject({ type: "reverseStandings", teams });
  });

  test("S08.32, S03.11: Claims names the order in force, and the card the order of the run that can first take him, when a deadline falls between", async () => {
    const bob = await actingAs(t, BOB);
    const { runs, windowShuts } = await waiversOf(bob, leagueId);
    // The week's last run before the deadline is still to come, but his 24 hours end after it.
    vi.setSystemTime(runs[1].at - HOUR_MS);
    await w.drop(ANN, DROPPED);
    await changeRules(t, leagueId, rulesWith({ waivers: { ...HELD_FIRST_RULES.waivers, order: "rotating" } }));

    expect(runs[1].at).toBeLessThan(windowShuts!.at);
    expect(await waiversOf(bob, leagueId)).toMatchObject({ type: "reverseStandings" });
    expect(await actionOn(BOB, DROPPED)).toMatchObject({ kind: "claim", order: "rotating" });
  });

  test("S08.34, S03.11: changed run times show from the next deadline, on the card and in Claims, and those in force until it", async () => {
    const bob = await actingAs(t, BOB);
    const { runs, windowShuts } = await waiversOf(bob, leagueId);
    const [firstRun, lastRun] = runs.map(({ at }) => at);
    const deadline = windowShuts!.at;
    expect(lastRun).toBeLessThan(deadline);
    vi.setSystemTime(firstRun - HOUR_MS);
    await w.onWaivers([FREE_AGENT], firstRun);
    await holdPlayers(t, [FREE_AGENT]);
    // An hour after the deadline, days before the times in force would next run.
    const newRun = deadline + HOUR_MS;
    await changeRules(t, leagueId, rulesWith({ waivers: { ...HELD_FIRST_RULES.waivers, runs: [runTimeAt(newRun)] } }));

    // Before the deadline the runs are those managers were shown.
    expect(await actionOn(BOB, FREE_AGENT)).toMatchObject({ kind: "claim", firstRun: { at: firstRun, skippedIf: null } });
    // Past the last of them, his first run is the changed time's, after the deadline.
    expect(await actionOn(BOB, FREE_AGENT, lastRun + FIRST_RUN_WITHIN_MS)).toMatchObject({ kind: "claim", firstRun: { at: newRun, skippedIf: NEXT } });
    expect((await waiversOf(bob, leagueId)).runs.map(({ at }) => at)).toEqual([firstRun, lastRun, newRun]);
    expect((await waiversOf(bob, leagueId, lastRun + FIRST_RUN_WITHIN_MS)).runs.map(({ at }) => at)).toEqual([newRun]);
  });

  test("is nothing for the commissioner, who runs no team", async () => {
    await holdPlayers(t, [FREE_AGENT]);
    expect(await actionOn(COMMISSIONER, FREE_AGENT)).toEqual({ kind: "none" });
  });
});
