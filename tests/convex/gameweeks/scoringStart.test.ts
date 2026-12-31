import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { gameweekRefusals } from "../../../convex/gameweeks/leagueGameweeks";
import { scoringStartRefusals, startAfterDraft } from "../../../convex/gameweeks/scoringStart";
import { refusals } from "../../../convex/shared/leagueAccess";
import { HOUR_MS, WEEK_MS } from "../../../convex/shared/time";
import { PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { draftStarted } from "../../support/convex/draft.harness";
import { changeRules, holdGameweeks, playUpTo, setUsed, TOTAL_POINTS } from "../../support/convex/leagueRules.harness";
import { actingAs, adminCreatesLeague, COMMISSIONER, eventsIn, filledByHand, leagueRow, type TestConvex, ANN, BOB, CAT, freshLeague } from "../../support/convex/leagues.harness";
import { expectRefused } from "../../support/convex/test.harness";

// The league's scoring start (spec/04, After the draft; #1097): "scoring starts in gameweek N", set
// by the commissioner until its deadline, defaulting to the next gameweek after the draft ends. The
// gameweeks before it score nothing and have no head-to-head, and the round robin starts at it
// (Craig, 5 Nov 2026).

/** How long after the league is made gameweek 1 kicks off: its deadline falls after the league is
 *  made. Each next gameweek kicks off a week on. */
const KICKS_OFF_IN = 2 * HOUR_MS;

let t: TestConvex;
let leagueId: Id<"leagues">;
let firstKickoff: number;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN, BOB, CAT] }));
  firstKickoff = Date.now() + KICKS_OFF_IN;
  await holdGameweeks(t, { next: 1, kicksOffIn: KICKS_OFF_IN });
});

const setStart = async (gameweek: number, by = COMMISSIONER) =>
  (await actingAs(t, by)).mutation(api.gameweeks.scoringStart.setScoringStart, { leagueId, gameweek });
const scoringStart = async () => (await leagueRow(t, leagueId))!.scoringStart;
const table = async () => (await actingAs(t, ANN)).query(api.table.leagueTable.ofLeague, { leagueId });
const fixturesOf = async () => (await table())!.gameweeks.map(({ gameweek, fixtures }) => ({ gameweek, fixtures: fixtures.map(({ points: _points, ...fixture }) => fixture) }));
const draftEnds = () => t.run(async (ctx) => startAfterDraft(ctx, (await ctx.db.get("leagues", leagueId))!, Date.now()));

describe("the gameweeks before it", () => {
  test("have no head-to-head, and the round robin starts at it", async () => {
    const [first] = await fixturesOf();
    await setStart(5);

    const after = await fixturesOf();
    expect(after[0]).toEqual({ gameweek: 5, fixtures: first!.fixtures });
    expect(after.map(({ gameweek }) => gameweek)).toEqual(Array.from({ length: 34 }, (_, index) => index + 5));
  });

  // The commissioner can no longer set a start once gameweeks are scored (#1588), nor does a draft's
  // end move it then (S04.62), so it is set on the league's row here.
  test("score nothing, even once begun and stored before the start was set", async () => {
    await filledByHand(t, leagueId);
    playUpTo(firstKickoff,2);
    await t.run((ctx) => recordPassedDeadlines(ctx));
    expect((await table())!.results.map(({ gameweek }) => gameweek)).toEqual([1, 2]);

    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { scoringStart: 3 }));
    playUpTo(firstKickoff,3);
    await t.run((ctx) => recordPassedDeadlines(ctx));
    const read = (await table())!;
    expect(read.results.map(({ gameweek }) => gameweek)).toEqual([3]);
    expect(read.gameweeks[0]!.gameweek).toBe(3);
  });

  test("S04.53: a league with none set, its squads filled by hand and no draft, scores every ticked gameweek", async () => {
    await filledByHand(t, leagueId);
    playUpTo(firstKickoff,2);
    await t.run((ctx) => recordPassedDeadlines(ctx));
    expect(await scoringStart()).toBeUndefined();
    expect((await table())!.results.map(({ gameweek }) => gameweek)).toEqual([1, 2]);
  });

  test("S04.53: gameweeks whose deadlines pass before the league drafts count for nothing: no results, no head-to-head, the format open", async () => {
    playUpTo(firstKickoff,2);
    await t.run((ctx) => recordPassedDeadlines(ctx));
    const before = (await table())!;
    expect(before.results).toEqual([]);
    expect(await t.run(async (ctx) => (await ctx.db.query("playedFixtures").collect()).map(({ fixtures }) => fixtures))).toEqual([[], []]);
    expect(await changeRules(t, leagueId, TOTAL_POINTS)).toBe(3);

    await draftStarted(t, leagueId, []);
    await draftEnds();
    playUpTo(firstKickoff,3);
    await t.run((ctx) => recordPassedDeadlines(ctx));
    expect((await table())!.results.map(({ gameweek }) => gameweek)).toEqual([3]);
  });
});

describe("the commissioner sets it", () => {
  test("to any ticked gameweek not begun, and can move it until its deadline", async () => {
    playUpTo(firstKickoff,2);
    await setStart(5);
    await setStart(3);
    expect(await scoringStart()).toBe(3);
  });

  test("never to a gameweek begun, unticked or not in the season", async () => {
    playUpTo(firstKickoff,2);
    await expectRefused(setStart(2), scoringStartRefusals.begun(2));
    await setUsed(t, leagueId, 6, false);
    await expectRefused(setStart(6), scoringStartRefusals.unticked(6));
    await expectRefused(setStart(PL_GAMEWEEKS + 1), scoringStartRefusals.notAGameweek(PL_GAMEWEEKS + 1, PL_GAMEWEEKS));
    expect(await scoringStart()).toBeUndefined();
  });

  test("and once its deadline passes it's fixed", async () => {
    await filledByHand(t, leagueId);
    await setStart(3);
    playUpTo(firstKickoff,3);
    await expectRefused(setStart(5), scoringStartRefusals.fixed(3));
  });

  test("S04.53: while the league is still to draft, a start whose deadline has passed can still be changed, and once it has drafted it can't", async () => {
    await setStart(3);
    playUpTo(firstKickoff,3);
    await setStart(5);
    expect(await scoringStart()).toBe(5);

    await draftStarted(t, leagueId, []);
    playUpTo(firstKickoff,5);
    await expectRefused(setStart(7), scoringStartRefusals.fixed(5));
  });

  test("S04.53: League settings reads whether the league is still to draft", async () => {
    const read = async () => (await (await actingAs(t, COMMISSIONER)).query(api.gameweeks.scoringStart.ofLeague, { leagueId })).stillToDraft;
    expect(await read()).toBe(true);
    await filledByHand(t, leagueId);
    expect(await read()).toBe(false);
  });

  test("never once the league, with none set, has scored a gameweek: its earlier results stay (#1588, S04.12)", async () => {
    await filledByHand(t, leagueId);
    playUpTo(firstKickoff,2);
    await t.run((ctx) => recordPassedDeadlines(ctx));

    await expectRefused(setStart(5), scoringStartRefusals.seasonBegun);
    expect(await scoringStart()).toBeUndefined();
    expect((await table())!.results.map(({ gameweek }) => gameweek)).toEqual([1, 2]);
    expect((await (await actingAs(t, COMMISSIONER)).query(api.gameweeks.scoringStart.ofLeague, { leagueId })).seasonBegun).toBe(true);
  });

  test("a gameweek whose deadline passed before the league was made doesn't fix it", async () => {
    playUpTo(firstKickoff,2);
    await t.run((ctx) => recordPassedDeadlines(ctx));
    const later = await adminCreatesLeague(t);
    await t.run((ctx) => recordPassedDeadlines(ctx));

    await (await actingAs(t, COMMISSIONER)).mutation(api.gameweeks.scoringStart.setScoringStart, { leagueId: later, gameweek: 5 });
    expect((await leagueRow(t, later))!.scoringStart).toBe(5);
  });

  test("a manager can't set it", async () => {
    await expectRefused(setStart(5, ANN), refusals.notRunner);
  });

  test("League settings reads it, null while none is set, with the ticked gameweeks and their deadlines", async () => {
    const read = async (by = COMMISSIONER) => (await actingAs(t, by)).query(api.gameweeks.scoringStart.ofLeague, { leagueId });
    await setUsed(t, leagueId, 6, false);
    const before = await read();
    expect(before.start).toBeNull();
    expect(before.ticked.map(({ gameweek }) => gameweek)).not.toContain(6);
    expect(before.ticked).toHaveLength(37);
    expect(before.ticked[1]!.deadline! - before.ticked[0]!.deadline!).toBe(WEEK_MS);

    await setStart(5);
    expect((await read()).start).toBe(5);
  });

  test("S03.12: a manager who doesn't run the league reads it too", async () => {
    const read = async (by = COMMISSIONER) => (await actingAs(t, by)).query(api.gameweeks.scoringStart.ofLeague, { leagueId });
    expect(await read(ANN)).toEqual(await read());
  });

  test("unticking it moves it to the next ticked gameweek", async () => {
    await setUsed(t, leagueId, 6, false);
    await setStart(5);
    await setUsed(t, leagueId, 5, false);
    expect(await scoringStart()).toBe(7);
  });

  // #4115: with no ticked gameweek after the start, unticking it would leave a league that never scores.
  test("S04.12: unticking it with no ticked gameweek after it is refused, and nothing is saved", async () => {
    await setStart(PL_GAMEWEEKS);
    await expectRefused(setUsed(t, leagueId, PL_GAMEWEEKS, false), gameweekRefusals.startWithNoneAfter(PL_GAMEWEEKS));
    const row = (await leagueRow(t, leagueId))!;
    expect(row.scoringStart).toBe(PL_GAMEWEEKS);
    expect(row.unusedGameweeks ?? []).not.toContain(PL_GAMEWEEKS);
  });

  test("S04.12: unticking it with the gameweeks after it already unticked is refused too", async () => {
    await setStart(PL_GAMEWEEKS - 2);
    await setUsed(t, leagueId, PL_GAMEWEEKS - 1, false);
    await setUsed(t, leagueId, PL_GAMEWEEKS, false);
    await expectRefused(setUsed(t, leagueId, PL_GAMEWEEKS - 2, false), gameweekRefusals.startWithNoneAfter(PL_GAMEWEEKS - 2));
    expect(await scoringStart()).toBe(PL_GAMEWEEKS - 2);
  });

  test("S04.12: unticking it in the gameweek before the last still moves it on to the last", async () => {
    await setStart(PL_GAMEWEEKS - 1);
    await setUsed(t, leagueId, PL_GAMEWEEKS - 1, false);
    expect(await scoringStart()).toBe(PL_GAMEWEEKS);
  });

  test("unticking another gameweek leaves it", async () => {
    await setStart(5);
    await setUsed(t, leagueId, 6, false);
    expect(await scoringStart()).toBe(5);
    expect((await eventsIn(t, leagueId)).at(-1)).toEqual({ by: COMMISSIONER, kind: "gameweekUsed", gameweek: 6, used: false });
  });

  // Every commissioner action files a letter to the whole league (spec/15; #1548).
  test("setting or moving it is filed for Mail, from none or the start it moved from; setting it again to the same files nothing", async () => {
    await setStart(9);
    await setStart(12);
    await setStart(12);
    const filed = (await eventsIn(t, leagueId)).filter((event) => event.kind === "scoringStartSet");
    expect(filed).toEqual([
      { by: COMMISSIONER, kind: "scoringStartSet", from: null, to: 9 },
      { by: COMMISSIONER, kind: "scoringStartSet", from: 9, to: 12 },
    ]);
  });

  // #4733: ticking back the gameweek whose untick moved the start puts the start back.
  const lastLetter = async () => (await eventsIn(t, leagueId)).at(-1);

  test("S04.50: ticking back the start it moved off puts the start back, and the letter says so", async () => {
    await setStart(5);
    await setUsed(t, leagueId, 5, false);
    await setUsed(t, leagueId, 5, true);
    expect(await scoringStart()).toBe(5);
    expect(await lastLetter()).toEqual({ by: COMMISSIONER, kind: "gameweekUsed", gameweek: 5, used: true, startMovedTo: 5 });
    expect((await leagueRow(t, leagueId))!.startMovedOff).toBeUndefined();
  });

  test("S04.50: a start set by hand since stays, and the letter says the ticked gameweek scores nothing", async () => {
    await setStart(5);
    await setUsed(t, leagueId, 5, false);
    await setStart(7);
    await setUsed(t, leagueId, 5, true);
    expect(await scoringStart()).toBe(7);
    expect(await lastLetter()).toEqual({ by: COMMISSIONER, kind: "gameweekUsed", gameweek: 5, used: true, startStaysAt: 7 });
  });

  test("S04.50: two unticks in a row, each moving the start, are put back one tick at a time", async () => {
    await setStart(5);
    await setUsed(t, leagueId, 5, false);
    await setUsed(t, leagueId, 6, false);
    expect(await scoringStart()).toBe(7);
    await setUsed(t, leagueId, 6, true);
    expect(await scoringStart()).toBe(6);
    await setUsed(t, leagueId, 5, true);
    expect(await scoringStart()).toBe(5);
  });

  test("S04.50: ticking back a gameweek that was never the start leaves the start, and its letter says it scores nothing", async () => {
    await setUsed(t, leagueId, 3, false);
    await setStart(5);
    await setUsed(t, leagueId, 3, true);
    expect(await scoringStart()).toBe(5);
    expect(await lastLetter()).toEqual({ by: COMMISSIONER, kind: "gameweekUsed", gameweek: 3, used: true, startStaysAt: 5 });
  });

  test("unticking it says, in the gameweek's letter, where the start moved to", async () => {
    await setStart(5);
    await setUsed(t, leagueId, 5, false);
    expect((await eventsIn(t, leagueId)).at(-1)).toEqual({ by: COMMISSIONER, kind: "gameweekUsed", gameweek: 5, used: false, startMovedTo: 6 });
  });
});

describe("the draft ends", () => {
  test("with none set: it starts at the next gameweek", async () => {
    playUpTo(firstKickoff,2);
    expect(await draftEnds()).toBeNull();
    expect(await scoringStart()).toBe(3);
  });

  test("the next ticked gameweek: an unticked one is passed over", async () => {
    await setUsed(t, leagueId, 3, false);
    playUpTo(firstKickoff,2);
    await draftEnds();
    expect(await scoringStart()).toBe(4);
  });

  test("with one set still to come: it stays", async () => {
    await setStart(5);
    playUpTo(firstKickoff,2);
    expect(await draftEnds()).toBeNull();
    expect(await scoringStart()).toBe(5);
  });

  test("after the deadline of the one set: it moves to the next gameweek, and says so", async () => {
    await setStart(3);
    playUpTo(firstKickoff,3);
    expect(await draftEnds()).toEqual({ from: 3, to: 4 });
    expect(await scoringStart()).toBe(4);
  });
});
