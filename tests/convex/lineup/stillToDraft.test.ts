import { describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { LINEUP_DUE_BEFORE_DEADLINE_MS } from "../../../convex/lineup/lineupLimits";
import { STARTER_COUNT } from "../../../convex/lineup/lineup";
import { lineupRefusals } from "../../../convex/lineup/lineupWords";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { HOUR_MS } from "../../../convex/shared/time";
import { A, codesInOrder, leagueWithAnn } from "../../support/convex/annsDraft.harness";
import { draftStarted, LIVE_DRAFT_ROUNDS, savedOutsideTheDraft } from "../../support/convex/draft.harness";
import { holdGameweeks, KICKS_OFF_IN, NEXT } from "../../support/convex/leagueRules.harness";
import { actingAs, addManager, ADMIN, ANN, COMMISSIONER, DAN, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { holdSquad, SAKA } from "../../support/convex/lineupSquad.harness";
import { handFilledLeague } from "../../support/convex/notDrafting.harness";
import { flaggedStartersOf, tacticsOf } from "../../support/convex/screenReads.harness";
import { expectRefused } from "../../support/convex/test.harness";

// Tactics stays shut until the league's draft is done (spec/05 `S05.106`; Craig, 1 Jan 2027: "why are
// we picking formations before a team is lined up"): no team to pick and no save before it and
// during it, then the eleven picked from the squad he drafted.

/** What Tactics shows `email`: shut, or open to set. */
const tacticsKind = async (t: TestConvex, leagueId: Id<"leagues">, email = ANN) => (await tacticsOf(await actingAs(t, email), leagueId))?.kind;
/** `email` saves his lineup as it stands, as opening Tactics and pressing a role would. */
const savesNobody = async (t: TestConvex, leagueId: Id<"leagues">, email = ANN) =>
  (await actingAs(t, email)).mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: [], bench: [] } });

/** Ann's squad of eleven, which fills a 4-4-2. Bob has the draft's last pick. */
const ELEVEN = [A.raya, A.saliba, A.saka, A.haaland, A.gabriel, A.porro, A.rice, A.isak, A.robinson, A.bruno, A.gordon] as const;

describe("before and during the draft", () => {
  test("S05.106 with no draft started and every squad empty, Tactics is shut and a save is refused", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) });
    expect(await tacticsKind(t, leagueId)).toBe("stillToDraft");
    // My team's header still names the gameweek and its deadline.
    expect(await tacticsOf(await actingAs(t, ANN), leagueId)).toEqual({ kind: "stillToDraft", gameweek: NEXT, deadline: expect.any(Number) });
    await expectRefused(savesNobody(t, leagueId), lineupRefusals.stillToDraft);
    expect(await t.run((ctx) => ctx.db.query("lineups").collect())).toEqual([]);
  });

  test("S05.106 mid-draft, Tactics is shut and a save is refused, her picks left as they stand", async () => {
    const league = await leagueWithAnn();
    await league.annDrafts(A.raya, A.saliba);
    const before = await league.storedRow();
    expect(await tacticsKind(league.t, league.leagueId)).toBe("stillToDraft");
    const { starters, bench } = await league.lineup();
    await expectRefused((await league.as(ANN)).mutation(api.lineup.lineups.save, { leagueId: league.leagueId, lineup: { starters, bench } }), lineupRefusals.stillToDraft);
    expect(await league.storedRow()).toEqual(before);
  });

  test("S05.106 a paused draft is still a draft", async () => {
    const league = await leagueWithAnn();
    await league.annDrafts(A.raya);
    await league.pause();
    expect(await tacticsKind(league.t, league.leagueId)).toBe("stillToDraft");
  });
});

describe("once the draft is done", () => {
  test("S05.106 S05.49 Tactics opens on eleven of her squad, and she can save it", async () => {
    const league = await leagueWithAnn({ squadSize: STARTER_COUNT });
    await league.annDrafts(...ELEVEN);
    await league.bobsTurns();
    expect(await tacticsKind(league.t, league.leagueId)).toBe("open");
    const { starters, bench } = await league.lineup();
    expect(codesInOrder(starters)).toEqual([...ELEVEN].sort((one, other) => one - other));
    await expect((await league.as(ANN)).mutation(api.lineup.lineups.save, { leagueId: league.leagueId, lineup: { starters, bench } })).resolves.toBe(NEXT);
  });

  test("S05.106 a formation and instructions she saved before it don't get in the way: none are kept, and the eleven is the one a first lineup picks", async () => {
    const plain = await leagueWithAnn({ squadSize: STARTER_COUNT });
    await plain.annDrafts(...ELEVEN);
    await plain.bobsTurns();
    const picked = await plain.lineup();

    const league = await leagueWithAnn({ squadSize: STARTER_COUNT });
    await league.annDrafts(A.haaland);
    const held = await league.lineup();
    await league.annSaves({ starters: held.starters, bench: held.bench, instructions: { attacking: "playOutFromTheBack", defensive: "pressHigh" } });
    expect((await league.storedRow()).instructions).toBeDefined();
    await league.annDrafts(...ELEVEN.filter((code) => code !== A.haaland));
    await league.bobsTurns();

    const row = await league.storedRow();
    expect(row.instructions).toBeUndefined();
    expect(row.firstLineup).toBeUndefined();
    expect(row.savedGaps).toBeUndefined();
    const { starters, bench } = await league.lineup();
    expect(starters).toHaveLength(STARTER_COUNT);
    expect({ starters, bench }).toEqual({ starters: picked.starters, bench: picked.bench });
  });

  test("S05.106 S22.8 a classic league is shut until its draft ends, then opens with a valid eleven by its lines", async () => {
    const league = await leagueWithAnn({ classic: true, squadSize: STARTER_COUNT + 1 });
    expect(await tacticsKind(league.t, league.leagueId)).toBe("stillToDraft");
    await league.annDrafts(A.haaland, A.isak, A.watkins);
    await expectRefused(savesNobody(league.t, league.leagueId), lineupRefusals.stillToDraft);
    // One saved of three strikers before makes way for an eleven by the lines.
    const held = await league.lineup();
    await league.annSaves({ starters: held.starters, bench: held.bench });
    await league.annDrafts(A.raya, A.saliba, A.saka, A.gabriel, A.porro, A.rice, A.robinson, A.bruno, A.gordon);
    await league.bobsTurns();

    expect(await tacticsKind(league.t, league.leagueId)).toBe("open");
    const { starters, bench } = await league.lineup();
    expect(starters).toHaveLength(STARTER_COUNT);
    expect(bench).toHaveLength(1);
    // The save checks the eleven against every line's minimum and maximum.
    await expect((await league.as(ANN)).mutation(api.lineup.lineups.save, { leagueId: league.leagueId, lineup: { starters, bench } })).resolves.toBe(NEXT);
  });

  test("S05.106 a manager who takes over a team after the draft finds its Tactics open", async () => {
    const league = await leagueWithAnn({ squadSize: STARTER_COUNT });
    await league.annDrafts(...ELEVEN);
    await league.bobsTurns();
    const annsTeam = league.teams[0];
    await (await league.as(COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId: league.leagueId, teamId: annsTeam });
    await addManager(league.t, league.leagueId, DAN, annsTeam);
    expect(await tacticsKind(league.t, league.leagueId, DAN)).toBe("open");
  });

  test("S05.106 a league reset to before its draft is shut again", async () => {
    vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
    const league = await leagueWithAnn({ squadSize: STARTER_COUNT });
    await league.annDrafts(...ELEVEN);
    await league.bobsTurns();
    await (await league.as(ADMIN)).mutation(api.admin.testMode.resetLeague, { leagueId: league.leagueId });
    await league.pass(0);
    expect(await tacticsKind(league.t, league.leagueId)).toBe("stillToDraft");
  });
});

describe("squads filled by hand, with no draft", () => {
  test("S05.106 Tactics is open, and stays so once the commissioner says the league isn't drafting", async () => {
    const w = await handFilledLeague();
    await holdGameweeks(w.t, { next: NEXT });
    await w.fillTheRest();
    expect(await tacticsKind(w.t, w.leagueId)).toBe("open");
    await (await actingAs(w.t, COMMISSIONER)).mutation(api.draft.notDrafting.markNotDrafting, { leagueId: w.leagueId });
    expect(await tacticsKind(w.t, w.leagueId)).toBe("open");
  });
});

describe("nothing sends him to Tactics before then", () => {
  const withSakaOut = async () => {
    const league = await leagueWithAnn();
    await league.annDrafts(A.raya, A.saka);
    await league.t.run(async (ctx) => {
      const saka = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", A.saka)).unique())!;
      await ctx.db.patch("players", saka._id, { droppedAt: Date.now() });
    });
    return league;
  };

  test("S05.106 S12.82 Continue has no lineup step", async () => {
    const { t, leagueId } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) });
    vi.advanceTimersByTime(KICKS_OFF_IN - LINEUP_DUE_BEFORE_DEADLINE_MS);
    expect(await (await actingAs(t, ANN)).query(api.lineup.lineupDue.isDue, { leagueId })).toBeNull();
  });

  test("S05.106 no starter is flagged as needing him, on Home or in Mail, though one in his picks is out", async () => {
    const league = await withSakaOut();
    const ann = await league.as(ANN);
    expect(await flaggedStartersOf(ann, league.leagueId, Date.now())).toEqual([]);
    // The same squad in a league that isn't drafting does flag him.
    await savedOutsideTheDraft(league.t, league.leagueId, async () => expect(await flaggedStartersOf(ann, league.leagueId, Date.now())).not.toEqual([]));
  });

  test("S05.106 a deadline letter filed while squads were filled by hand stops needing him once the league drafts", async () => {
    const { t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT, kicksOffIn: HOUR_MS * 6 }) });
    await holdSquad(t, leagueId, annsTeam, [SAKA]);
    await t.mutation(internal.mail.deadlineLetter.fileLeague, { leagueId });
    const needsHim = async () => (await (await actingAs(t, ANN)).query(api.mail.mail.letters, { leagueId })).filter(({ kind }) => kind === "deadline").map(({ needsYou }) => needsYou);
    expect(await needsHim()).toEqual([true]);
    await draftStarted(t, leagueId, [annsTeam], LIVE_DRAFT_ROUNDS);
    expect(await needsHim()).toEqual([false]);
  });
});
