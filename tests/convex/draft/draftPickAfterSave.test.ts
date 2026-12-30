import { describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Position } from "../../../convex/positions/positionTables";
import { STARTER_COUNT } from "../../../convex/lineup/lineup";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { rolesFor } from "../../../convex/lineup/roles";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, setLines, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { changeEveryRules, holdGameweeks, NEXT } from "../../support/convex/leagueRules.harness";
import { draftSteps } from "../../support/convex/draft.harness";
import { ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";

// Picks after Ann saves her lineup mid-draft (spec/05 `S05.49`; #4495): an undone one leaves her
// saved row at once, so it never holds a twelfth man; a striker doesn't lock her into the one shape
// with a wide striker's slot; and in a classic league (spec/22 `S22.8`, `S22.9`) a pick starts
// while his line has room, whatever places the others hold.

const player = (code: number, positions: Position[], club = ARSENAL): HeldPlayer => ({ code, name: `Player ${code}`, fullName: `Player ${code}`, clubCode: club.code, positions });
const ANNS = {
  raya: player(1, ["GK"]),
  saliba: player(2, ["CB"]),
  saka: player(3, ["W"]),
  caicedo: player(4, ["CDM"], CHELSEA),
  haaland: player(5, ["ST"], CHELSEA),
  gabriel: player(6, ["CB"]),
  porro: player(7, ["FB"]),
  rice: player(8, ["CM"]),
  isak: player(9, ["ST"]),
  robinson: player(10, ["FB"]),
  bruno: player(11, ["CM"]),
  gordon: player(12, ["W"]),
  enzo: player(13, ["CM"], CHELSEA),
  watkins: player(14, ["ST"]),
  pickford: player(15, ["GK"], CHELSEA),
  mbeumo: player(16, ["W"]),
  calvert: player(17, ["ST"]),
  white: player(18, ["CB"]),
};
const A = Object.fromEntries(Object.entries(ANNS).map(([name, { code }]) => [name, code])) as Record<keyof typeof ANNS, number>;
/** Bob's picks, all central midfielders at Chelsea, taken in turn when the snake reaches him. */
const BOBS_PICKS = Array.from({ length: 20 }, (_, index) => player(100 + index, ["CM"], CHELSEA));

async function leagueWithAnn({ classic = false } = {}) {
  const made = await freshLeague({ managers: [ANN, BOB], maxTeams: 2, classic });
  const { t, leagueId, teams } = made;
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [...Object.values(ANNS), ...BOBS_PICKS]);
    if (classic) await setLines(ctx);
  });
  await changeEveryRules(t, leagueId, (rules) => ({ ...rules, squad: { size: { minimum: 1, maximum: 18 }, minimumByArea: null, maxPerClub: null } }));
  await holdGameweeks(t, { next: NEXT });
  const steps = draftSteps(() => ({ t, leagueId }));
  await steps.start();
  let bobsNext = 0;
  const pickCount = async () => (await t.run((ctx) => ctx.db.query("draftPicks").collect())).length;
  /** Bob picks while the snake (Ann, Bob, Bob, Ann, Ann…) has him on the clock. */
  const bobsTurns = async () => {
    // Two teams: picks 2 and 3 of every four are Bob's.
    while ([1, 2].includes((await pickCount()) % 4)) await steps.pickAndWait(BOB, BOBS_PICKS[bobsNext++].code);
  };
  /** Ann drafts each in turn, Bob picking when it is his go. */
  const annDrafts = async (...codes: number[]) => {
    for (const code of codes) {
      await bobsTurns();
      await steps.pickAndWait(ANN, code);
    }
  };
  /** Ann picks `code` and undoes it in its 10 seconds, herself or by the commissioner. */
  const annPicksAndUndoes = async (code: number, by: "herself" | "commissioner") => {
    await bobsTurns();
    await steps.pick(ANN, code);
    if (by === "herself") await (await steps.as(ANN)).mutation(api.draft.pickWindow.undoMyPick, { leagueId });
    else await steps.commissionerUndo();
  };
  const lineup = () => t.run((ctx) => lineupInGameweek(ctx, leagueId, teams[0], NEXT));
  const storedRow = async () => (await t.run((ctx) => ctx.db.query("lineups").collect())).find((row) => row.teamId === teams[0])!;
  const squad = async () => (await t.run((ctx) => ctx.db.query("squadPlayers").collect())).filter((row) => row.teamId === teams[0]).map(({ playerCode }) => playerCode);
  /** Ann gives `code` another role on Tactics, which saves by itself: her lineup is her own now. */
  const annGivesAnotherRole = async (code: number, positions: Position[]) => {
    const held = await lineup();
    const cells = held.starters.map(({ area, lane }) => ({ area, lane }));
    const him = held.starters.find(({ playerCode }) => playerCode === code)!;
    const role = rolesFor(him, cells, positions).find(({ key }) => key !== him.role)!.key;
    const starters = held.starters.map((starter) => (starter.playerCode === code ? { ...starter, role } : starter));
    await (await steps.as(ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: { starters, bench: held.bench } });
  };
  return { ...made, ...steps, leagueId, annDrafts, annPicksAndUndoes, lineup, storedRow, squad, annGivesAnotherRole, as: steps.as };
}

const codesOf = (starters: readonly { playerCode: number }[]) => starters.map(({ playerCode }) => playerCode).sort((one, other) => one - other);

describe("an undone pick after a mid-draft save (S05.49, #4495)", () => {
  for (const by of ["herself", "commissioner"] as const) {
    test(`S05.49 the undone man, by ${by === "herself" ? "her own" : "the commissioner's"} undo, leaves her saved row at once, and it ends on eleven of her squad`, async () => {
      const league = await leagueWithAnn();
      await league.annDrafts(A.raya, A.saliba, A.saka);
      await league.annGivesAnotherRole(A.saka, ["W"]);
      await league.annPicksAndUndoes(A.caicedo, by);
      const afterUndo = await league.storedRow();
      expect([...codesOf(afterUndo.starters), ...afterUndo.bench]).not.toContain(A.caicedo);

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
    expect(codesOf(starters)).toEqual(codesOf([A.raya, A.saliba, A.rice, A.haaland, A.saka, A.porro, A.gordon, A.robinson].map((playerCode) => ({ playerCode }))));
    expect(bench).toEqual([]);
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
    await (await league.as(ANN)).mutation(api.lineup.lineups.save, { leagueId: league.leagueId, lineup: { starters, bench: [] } });
    return league;
  }

  test("S22.8 a defender, a central and an attacking midfielder drafted after it all start", async () => {
    const league = await thirdStrikerBroughtOn();
    await league.annDrafts(A.saliba, A.rice, A.saka);

    const { starters, bench } = await league.lineup();
    expect(codesOf(starters)).toEqual(codesOf([A.raya, A.haaland, A.isak, A.watkins, A.saliba, A.rice, A.saka].map((playerCode) => ({ playerCode }))));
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
    await (await league.as(ANN)).mutation(api.lineup.lineups.save, { leagueId: league.leagueId, lineup: { starters, bench: [] } });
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
    expect(codesOf(starters)).toContain(A.raya);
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
