import { describe, expect, test } from "vitest";
import { STARTER_COUNT } from "../../../convex/lineup/lineup";
import { heldCell, sameCell, sameShape } from "../../../convex/lineup/pitch";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import { A, codesInOrder, leagueWithAnn } from "../../support/convex/annsDraft.harness";
import { KEEPER_CELL } from "../../support/convex/lineup.harness";

// Picks while Ann's row is a lineup she saved before (spec/05 `S05.49`; #4495), which the draft's end
// replaces (`S05.106`; stillToDraft.test.ts): an undone one leaves her saved row at once, so it never
// holds a twelfth man; a striker doesn't lock her into the one shape with a wide striker's slot; and in a classic league (spec/22 `S22.8`, `S22.9`) a pick starts
// while his line has room, whatever places the others hold.

describe("an undone pick after a mid-draft save (S05.49, #4495)", () => {
  for (const by of ["herself", "commissioner"] as const) {
    test(`S05.49 the undone man, by ${by === "herself" ? "her own" : "the commissioner's"} undo, leaves her saved row at once, and it ends on eleven of her squad`, async () => {
      const league = await leagueWithAnn();
      await league.annDrafts(A.raya, A.saliba, A.saka);
      await league.annGivesAnotherRole(A.saka, ["W"]);
      await league.annPicksAndUndoes(A.caicedo, by);
      const afterUndo = await league.storedRow();
      expect([...codesInOrder(afterUndo.starters), ...afterUndo.bench]).not.toContain(A.caicedo);

      await league.annDrafts(A.haaland, A.gabriel, A.porro, A.rice, A.isak, A.robinson, A.bruno, A.gordon, A.enzo, A.watkins, A.pickford, A.mbeumo);
      const row = await league.storedRow();
      const squad = await league.squad();
      expect(row.starters).toHaveLength(STARTER_COUNT);
      expect([...row.starters.map(({ playerCode }) => playerCode), ...row.bench].every((code) => squad.includes(code))).toBe(true);
      expect((await league.lineup()).starters).toHaveLength(STARTER_COUNT);
    });
  }
});

describe("a striker drafted after a mid-draft save (S05.49, #4495)", () => {
  test("S05.49 takes a slot in the formation she stands in, so the wide men and full-backs drafted after him all start", async () => {
    const league = await leagueWithAnn();
    await league.annDrafts(A.raya, A.saliba, A.rice);
    await league.annGivesAnotherRole(A.rice, ["CM"]);
    await league.annDrafts(A.haaland, A.saka, A.porro, A.gordon, A.robinson);

    const { starters, bench } = await league.lineup();
    expect(codesInOrder(starters)).toEqual(codesInOrder([A.raya, A.saliba, A.rice, A.haaland, A.saka, A.porro, A.gordon, A.robinson].map((playerCode) => ({ playerCode }))));
    expect(bench).toEqual([]);
  });
});

describe("a slot she saved empty mid-draft, nobody picked for it since (S05.94, #4835)", () => {
  /** The slot Ann's row holds empty in goal, among those she saved empty. */
  const keepersSlotHeldEmpty = async (league: Awaited<ReturnType<typeof leagueWithAnn>>) => {
    const { starters, savedGaps = [] } = await league.storedRow();
    return starters.some((starter) => sameCell(starter, KEEPER_CELL) && savedGaps.includes(starter.playerCode));
  };
  /** Her outfield men but the last, whose pick would end the draft. */
  const OUTFIELD_REST = [A.haaland, A.gabriel, A.porro, A.rice, A.isak, A.robinson, A.bruno] as const;

  test("S05.94 stays empty through the picks after it", async () => {
    const league = await leagueWithAnn({ squadSize: STARTER_COUNT - 1 });
    await league.annDrafts(A.saliba, A.saka);
    await league.annGivesAnotherRole(A.saka, ["W"]);
    await league.annDrafts(...OUTFIELD_REST);
    expect((await league.lineup()).starters).toHaveLength(OUTFIELD_REST.length + 2);
    expect(await keepersSlotHeldEmpty(league)).toBe(true);
  });

  test("S05.94 is empty again once a keeper picked into it is undone", async () => {
    const league = await leagueWithAnn({ squadSize: STARTER_COUNT - 1 });
    await league.annDrafts(A.saliba, A.saka);
    await league.annGivesAnotherRole(A.saka, ["W"]);
    await league.annPicksAndUndoes(A.pickford, "herself");
    await league.annDrafts(...OUTFIELD_REST);
    expect(await keepersSlotHeldEmpty(league)).toBe(true);
  });

  test("S05.94 goes with the formation when a pick moves her into another, and she never holds more than eleven slots", async () => {
    const league = await leagueWithAnn();
    await league.annDrafts(A.haaland, A.isak);
    await league.annGivesAnotherRole(A.isak, ["ST"]);
    await league.annDrafts(A.watkins);

    const { starters, savedGaps } = await league.storedRow();
    expect(codesInOrder(starters.filter(({ playerCode }) => playerCode > 0))).toEqual(codesInOrder([A.haaland, A.isak, A.watkins].map((playerCode) => ({ playerCode }))));
    expect(starters).toHaveLength(STARTER_COUNT);
    expect(savedGaps).toHaveLength(STARTER_COUNT - 3);
    expect(FIRST_PRESETS.some(({ cells }) => sameShape(cells, starters.map(heldCell)))).toBe(true);
  });
});

describe("a classic pick after a man is brought on into an empty place (S22.8, S22.9, #4495)", () => {
  /** Ann's classic draft with Raya and three strikers, the third moved where Tactics's empty
   *  place stores a man brought on: the first free cell from the back, beside the keeper. All
   *  three start as drafted, FWD's maximum being three (`S22.8`, #4795). */
  async function thirdStrikerBroughtOn() {
    const league = await leagueWithAnn({ classic: true });
    await league.annDrafts(A.raya, A.haaland, A.isak, A.watkins);
    const held = await league.lineup();
    expect(held.bench).toEqual([]);
    const starters = [...held.starters.filter(({ playerCode }) => playerCode !== A.watkins), { playerCode: A.watkins, area: "goalkeeper", lane: "left" }];
    await league.annSaves({ starters, bench: [] });
    return league;
  }

  test("S22.8 a defender, a central and an attacking midfielder drafted after it all start", async () => {
    const league = await thirdStrikerBroughtOn();
    await league.annDrafts(A.saliba, A.rice, A.saka);

    const { starters, bench } = await league.lineup();
    expect(codesInOrder(starters)).toEqual(codesInOrder([A.raya, A.haaland, A.isak, A.watkins, A.saliba, A.rice, A.saka].map((playerCode) => ({ playerCode }))));
    expect(bench).toEqual([]);
  });

  test("S22.9 a fourth striker is benched, his line at its maximum", async () => {
    const league = await thirdStrikerBroughtOn();
    await league.annDrafts(A.calvert);

    const { starters, bench } = await league.lineup();
    expect(starters.map(({ playerCode }) => playerCode)).not.toContain(A.calvert);
    expect(bench).toEqual([A.calvert]);
  });
});

describe("a classic pick after a save of three strikers, a line drafted last (S22.8, S22.9, #4585)", () => {
  /** Ann's classic draft opening on three strikers, all three starting as drafted (`S22.8`,
   *  #4795), Watkins moved to the first free cell from the back, which saves. */
  async function threeStrikersSaved() {
    const league = await leagueWithAnn({ classic: true });
    await league.annDrafts(A.haaland, A.isak, A.watkins);
    const held = await league.lineup();
    expect(held.bench).toEqual([]);
    const starters = [...held.starters.filter(({ playerCode }) => playerCode !== A.watkins), { playerCode: A.watkins, area: "goalkeeper", lane: "left" }];
    await league.annSaves({ starters, bench: [] });
    return league;
  }
  const LINE_OF = new Map<number, string>([
    ...[A.raya, A.pickford].map((code) => [code, "GK"] as const),
    ...[A.saliba, A.gabriel, A.porro, A.robinson, A.white].map((code) => [code, "DEF"] as const),
    ...[A.rice, A.bruno, A.enzo].map((code) => [code, "CM"] as const),
    ...[A.saka, A.gordon, A.mbeumo].map((code) => [code, "AM"] as const),
    ...[A.haaland, A.isak, A.watkins].map((code) => [code, "FWD"] as const),
  ]);
  /** How many of the eleven start in each line. */
  const linesOf = (starters: readonly { playerCode: number }[]) => {
    const counts: Record<string, number> = {};
    for (const { playerCode } of starters) {
      const line = LINE_OF.get(playerCode)!;
      counts[line] = (counts[line] ?? 0) + 1;
    }
    return counts;
  };

  test("S22.9 a keeper drafted after nine outfield men starts, so the eleven has one in goal", async () => {
    const league = await threeStrikersSaved();
    await league.annDrafts(A.saliba, A.gabriel, A.porro, A.robinson, A.white, A.rice, A.bruno, A.enzo, A.saka, A.raya, A.pickford);

    const { starters, bench } = await league.lineup();
    expect(linesOf(starters)).toEqual({ GK: 1, DEF: 5, CM: 2, FWD: 3 });
    expect(codesInOrder(starters)).toContain(A.raya);
    expect(bench).toEqual([A.enzo, A.saka, A.pickford]);
  });

  test("S22.9 a central midfielder drafted last starts, his line short of its minimum", async () => {
    const league = await threeStrikersSaved();
    await league.annDrafts(A.raya, A.saliba, A.gabriel, A.porro, A.robinson, A.white, A.saka, A.gordon, A.mbeumo, A.rice);

    const { starters, bench } = await league.lineup();
    expect(linesOf(starters)).toEqual({ GK: 1, DEF: 5, AM: 1, CM: 1, FWD: 3 });
    expect(bench).toEqual([A.gordon, A.mbeumo]);
  });

  test("S22.9 defenders drafted last start, three of them to reach the line's minimum", async () => {
    const league = await threeStrikersSaved();
    await league.annDrafts(A.raya, A.rice, A.bruno, A.enzo, A.saka, A.gordon, A.mbeumo, A.saliba, A.gabriel, A.porro);

    const { starters, bench } = await league.lineup();
    expect(linesOf(starters)).toEqual({ GK: 1, CM: 3, AM: 1, DEF: 3, FWD: 3 });
    expect(bench).toEqual([A.gordon, A.mbeumo]);
  });
});
