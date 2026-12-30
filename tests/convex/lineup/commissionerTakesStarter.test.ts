import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Lineup } from "../../../convex/lineup/lineup";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { setLines } from "../../support/convex/footballRows.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, COMMISSIONER } from "../../support/convex/leagues.harness";
import { availabilityIs, FOUR_FOUR_TWO, sent } from "../../support/convex/lineupSquad.harness";
import { ANNS_FIRST_DROP, NEXT, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// S05.92: a starter the commissioner releases, or moves to another team, hands his slot to the first
// sub at once, as a manager's own drop does (S05.79, ../../../convex/shared/signedIn.ts
// `lineupAfterDrop`). Ann's bench all play centre midfield (lineupSquad.harness `holdPlayers`).

const slotIn = (area: string, lane?: string) => FOUR_FOUR_TWO.starters.find((starter) => starter.area === area && (lane === undefined || starter.lane.endsWith(lane)))!;
const IN_MIDFIELD = slotIn("midfield", "entre").playerCode;
const IN_GOAL = slotIn("goalkeeper").playerCode;
const UP_FRONT = slotIn("attack").playerCode;
const [FIRST_SUB] = FOUR_FOUR_TWO.bench;
const cellsOf = (starters: Lineup["starters"]) => starters.map(({ playerCode, area, lane }) => ({ playerCode, area, lane }));
/** The 4-4-2's cells with the first sub where `gone` stood. */
const firstSubFor = (gone: number) => cellsOf(FOUR_FOUR_TWO.starters).map((cell) => (cell.playerCode === gone ? { ...cell, playerCode: FIRST_SUB } : cell));

let w: WaiverLeague;
const lineupOfAnn = (gameweek = NEXT) => w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, gameweek));
beforeEach(async () => {
  w = await waiverLeague();
  await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: sent(FOUR_FOUR_TWO) });
});

const byCommissioner = () => actingAs(w.t, COMMISSIONER);
const ways = [
  ["released", async (playerCode: number) => (await byCommissioner()).mutation(api.squads.squads.release, { leagueId: w.leagueId, playerCode })],
  ["moved to Bob", async (playerCode: number) => (await byCommissioner()).mutation(api.squads.squads.move, { leagueId: w.leagueId, playerCode, teamId: w.bobsTeam })],
] as const;

describe.each(ways)("S05.92 a man the commissioner %s", (_, takeAway) => {
  test("S05.92 from the eleven hands his slot to the first sub at once", async () => {
    await takeAway(IN_MIDFIELD);

    const lineup = await lineupOfAnn();
    expect(cellsOf(lineup.starters)).toEqual(firstSubFor(IN_MIDFIELD));
    expect(lineup).toMatchObject({ bench: FOUR_FOUR_TWO.bench.slice(1), vacated: [] });
  });

  test("S05.95 from the eleven hands his slot to a fit sub ahead of an injured one first on the bench", async () => {
    const [, secondSub] = FOUR_FOUR_TWO.bench;
    await availabilityIs(w.t, FIRST_SUB, "out", "Knee Injury", "injury");
    await takeAway(IN_MIDFIELD);

    const lineup = await lineupOfAnn();
    expect(cellsOf(lineup.starters)).toEqual(cellsOf(FOUR_FOUR_TWO.starters).map((cell) => (cell.playerCode === IN_MIDFIELD ? { ...cell, playerCode: secondSub } : cell)));
    expect(lineup.bench).toEqual(FOUR_FOUR_TWO.bench.filter((code) => code !== secondSub));
  });

  test("S05.92 from the eleven leaves his slot empty when no sub can come in legally", async () => {
    // Nobody on Ann's bench keeps goal.
    await takeAway(IN_GOAL);

    const lineup = await lineupOfAnn();
    expect(lineup.bench).toEqual(FOUR_FOUR_TWO.bench);
    expect(lineup.vacated.map(({ playerCode }) => playerCode)).toEqual([IN_GOAL]);
  });

  test("S05.92 from the bench changes nothing in the eleven", async () => {
    await takeAway(ANNS_FIRST_DROP);

    const lineup = await lineupOfAnn();
    expect(cellsOf(lineup.starters)).toEqual(cellsOf(FOUR_FOUR_TWO.starters));
    expect(lineup.bench).toEqual(FOUR_FOUR_TWO.bench.filter((code) => code !== ANNS_FIRST_DROP));
  });

  test("S05.92 once a gameweek has begun leaves its locked eleven alone and hands his slot on from the next", async () => {
    await w.gameweekEnds(NEXT);
    const locked = await lineupOfAnn();
    await takeAway(IN_MIDFIELD);

    expect(await lineupOfAnn()).toEqual(locked);
    expect(cellsOf((await lineupOfAnn(NEXT + 1)).starters)).toEqual(firstSubFor(IN_MIDFIELD));
  });

  test("S05.92 in a classic league hands his slot to the first sub while the eleven stays valid", async () => {
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, classic: true }));
    await w.t.run((ctx) => setLines(ctx));
    // A striker out and a centre mid on: 4-4-2 becomes 4-5-1.
    await takeAway(UP_FRONT);

    const lineup = await lineupOfAnn();
    expect(cellsOf(lineup.starters)).toEqual(firstSubFor(UP_FRONT));
    expect(lineup.bench).toEqual(FOUR_FOUR_TWO.bench.slice(1));
  });
});
