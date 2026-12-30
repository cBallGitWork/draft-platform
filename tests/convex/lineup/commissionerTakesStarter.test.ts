import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Lineup } from "../../../convex/lineup/lineup";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { setLines } from "../../support/convex/footballRows.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { nobodyCameInLetter, subCameInLetter } from "../../../convex/lineup/lineupWords";
import { displayNameOf } from "../../../convex/mail/letterWords";
import { actingAs, ANN, BOB, COMMISSIONER, lettersCount, lettersTo, TEAM_1 } from "../../support/convex/leagues.harness";
import { availabilityIs, FOUR_FOUR_TWO, nameOf, sent } from "../../support/convex/lineupSquad.harness";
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

const ways = [
  ["released", async (playerCode: number, by = COMMISSIONER) => (await actingAs(w.t, by)).mutation(api.squads.squads.release, { leagueId: w.leagueId, playerCode })],
  ["moved to Bob", async (playerCode: number, by = COMMISSIONER) => (await actingAs(w.t, by)).mutation(api.squads.squads.move, { leagueId: w.leagueId, playerCode, teamId: w.bobsTeam })],
] as const;

/** The letter to Ann when `by` took `taken` off her team from `fromGameweek`: naming `sub`, or that
 *  nobody came in when he is null (S16.22, S16.23). */
const takenLetter = (taken: number, sub: number | null, fromGameweek = NEXT, by = COMMISSIONER) => {
  const starter = { by: displayNameOf(by), taken: nameOf(taken), teamName: TEAM_1, fromGameweek };
  return sub === null ? nobodyCameInLetter(starter) : subCameInLetter(starter, nameOf(sub));
};
/** The letters `email` was sent about a starter taken off a team, telling who came in or that nobody did. */
const isTakenLetter = ({ subject }: { subject: string }) => / comes in for /.test(subject);
const takenLettersTo = async (email: string) => (await lettersTo(w.t, email)).filter(isTakenLetter);

describe.each(ways)("S05.92 a man the commissioner %s", (_, takeAway) => {
  test("S16.22 from the eleven: Ann gets a letter naming the sub and the gameweek, beside the league's that everyone gets", async () => {
    await takeAway(IN_MIDFIELD);

    const [leagues] = (await lettersTo(w.t, BOB)).slice(-1);
    expect(await lettersTo(w.t, ANN)).toEqual(expect.arrayContaining([leagues, takenLetter(IN_MIDFIELD, FIRST_SUB)]));
    expect(await takenLettersTo(ANN)).toHaveLength(1);
    expect(await takenLettersTo(BOB)).toEqual([]);
    expect(await takenLettersTo(COMMISSIONER)).toEqual([]);
  });

  test("S16.22 from the bench files no letter about who came in", async () => {
    await takeAway(ANNS_FIRST_DROP);

    expect(await takenLettersTo(ANN)).toEqual([]);
  });

  test("S16.22 once a gameweek has begun, the letter names the next one", async () => {
    await w.gameweekEnds(NEXT);
    await takeAway(IN_MIDFIELD);

    expect(await takenLettersTo(ANN)).toEqual([takenLetter(IN_MIDFIELD, FIRST_SUB, NEXT + 1)]);
  });

  test("S16.22 in a classic league, the letter names the sub who keeps the eleven valid", async () => {
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, classic: true }));
    await w.t.run((ctx) => setLines(ctx));
    await takeAway(UP_FRONT);

    expect(await takenLettersTo(ANN)).toEqual([takenLetter(UP_FRONT, FIRST_SUB)]);
  });

  test("S16.23 from the eleven with no sub able to come in: Ann alone is told nobody comes in for her keeper", async () => {
    await takeAway(IN_GOAL);

    expect(await takenLettersTo(ANN)).toEqual([takenLetter(IN_GOAL, null)]);
    expect(await takenLettersTo(BOB)).toEqual([]);
    expect(await takenLettersTo(COMMISSIONER)).toEqual([]);
  });

  test("S16.23 a bench man taken when no sub could come in for a starter files neither letter", async () => {
    // Nobody on Ann's bench keeps goal, but the man taken sits on it.
    await takeAway(ANNS_FIRST_DROP);

    expect(await takenLettersTo(ANN)).toEqual([]);
  });

  test("S16.23 in a classic league with no sub to keep the eleven valid, Ann is told nobody comes in", async () => {
    await changeEveryRules(w.t, w.leagueId, (rules) => ({ ...rules, classic: true }));
    await w.t.run((ctx) => setLines(ctx));
    await takeAway(IN_GOAL);

    expect(await takenLettersTo(ANN)).toEqual([takenLetter(IN_GOAL, null)]);
  });

  test("S16.22 a team with no manager: nobody gets a letter about who came in", async () => {
    await (await actingAs(w.t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId: w.leagueId, teamId: w.annsTeam });
    const before = await lettersCount(w.t);
    await takeAway(IN_MIDFIELD);

    const filed = await w.t.run(async (ctx) => (await ctx.db.query("letters").collect()).slice(before));
    expect(filed.filter(isTakenLetter)).toEqual([]);
  });

  test("S16.22 Ann, made co-commissioner, takes her own starter and gets the letter as his manager", async () => {
    await w.t.run((ctx) => ctx.db.patch("leagues", w.leagueId, { coCommissionerEmail: ANN }));
    await takeAway(IN_MIDFIELD, ANN);

    expect(await takenLettersTo(ANN)).toEqual([takenLetter(IN_MIDFIELD, FIRST_SUB, NEXT, ANN)]);
  });

  test("S05.92 from the eleven hands his slot to the first sub at once", async () => {
    await takeAway(IN_MIDFIELD);

    const lineup = await lineupOfAnn();
    expect(cellsOf(lineup.starters)).toEqual(firstSubFor(IN_MIDFIELD));
    expect(lineup).toMatchObject({ bench: FOUR_FOUR_TWO.bench.slice(1), vacated: [] });
  });

  test("S05.95 from the eleven hands his slot to a fit sub ahead of an injured first sub", async () => {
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
