import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import type { Lineup } from "../../../convex/lineup/lineup";
import { problemWords } from "../../../convex/lineup/lineupWords";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import type { Start } from "../../../convex/positions/positions";
import type { Line } from "../../../convex/shared/lineNames";
import { WEEK_MS } from "../../../convex/shared/time";
import { setLines } from "../../support/convex/footballRows.harness";
import { gameweekOver, holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, BOB, COMMISSIONER, freshLeague, lettersTo, type TestConvex } from "../../support/convex/leagues.harness";
import { CENTRE_BACK, HOLDING, LEFT_WINGER, played, times, type Place } from "../../support/convex/positionStarts.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { availabilityIs, FOUR_FOUR_TWO, holdSquad, nameOf, NEXT, passNextDeadline, REVERSED_BENCH, sent, squadMoves } from "../../support/convex/lineupSquad.harness";
import { tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";
import { NEXT as WAIVERS_NEXT, SAKA, waiverLeague, type WaiverLeague } from "../../support/convex/waivers.harness";

// A classic league's line count is weighed on the line each starter left in place was set on, and
// a man coming on on his line today (spec/22 `S22.6`, `S22.11`, `S22.12`; #4496): a bench man
// once moved off DEF never fills a DEF gap, and a starter whose line changed by any route, his
// first three starts after a label or a run of six in another line, never costs his manager the eleven.

const inArea = (area: string) => FOUR_FOUR_TWO.starters.filter((starter) => starter.area === area).map(({ playerCode }) => playerCode);
const [DROPPED_DEFENDER, , , MADE_MIDFIELDER] = inArea("defence");
const [SIGNING, MADE_MIDFIELD_STRIKER] = inArea("attack");
/** First on the bench: ten starts at DEF, then six in a row at CM, so a run moved him to CM. */
const [MOVED_OFF_DEFENCE, BENCH_DEFENDER] = FOUR_FOUR_TWO.bench;
/** A striker's place on a 4-2-3-1 sheet: its line 4. */
const CENTRE_FORWARD: Place = { formation: "4-2-3-1", line: 4, place: 0 };

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic: true, before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await holdSquad(t, leagueId, annsTeam);
});

const annSaves = async (lineup: Lineup) => (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: sent(lineup) });
const heldFor = (gameweek: number) => t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, gameweek));
const startersOf = async (gameweek: number) => (await heldFor(gameweek)).starters.map(({ playerCode }) => playerCode);
/** His positions row as the feed and the admin leave it: no admin line, these starts, this label. */
const asFedIn = (t: TestConvex, playerCode: number, starts: Start[], plLabel?: string) =>
  t.run(async (ctx) => {
    const row = (await ctx.db.query("playerPositions").collect()).find(({ code }) => code === playerCode)!;
    await ctx.db.patch("playerPositions", row._id, { line: undefined, starts, plLabel });
  });
const asFed = (playerCode: number, starts: Start[], plLabel?: string) => asFedIn(t, playerCode, starts, plLabel);
const deadlinePassesIn = async (t: TestConvex) => {
  await passNextDeadline(t);
  vi.advanceTimersByTime(0);
  await t.finishInProgressScheduledFunctions();
};
const deadlinePasses = () => deadlinePassesIn(t);

describe("S22.11 S22.6 a bench man a run moved off DEF, with three DEF starting, the fewest allowed", () => {
  const setUp = async (benchDefender: Line) => {
    // GK, three DEF, five CM and two FWD.
    await t.run((ctx) => setLines(ctx, new Map<number, Line>([[MADE_MIDFIELDER, "CM"], [BENCH_DEFENDER, benchDefender]])));
    await asFed(MOVED_OFF_DEFENCE, played(...times(CENTRE_BACK, 10), ...times(HOLDING, 6)));
    expect(await annSaves(FOUR_FOUR_TWO)).toBe(NEXT);
  };

  test("S22.11 S05.79 a defender dropped brings on the next man in bench order, a DEF, never the man moved off DEF", async () => {
    await setUp("DEF");
    await (await squadMoves(t, leagueId, COMMISSIONER)).release(DROPPED_DEFENDER);
    const starters = await startersOf(NEXT);
    expect(starters).toContain(BENCH_DEFENDER);
    expect(starters).not.toContain(MOVED_OFF_DEFENCE);
  });

  test("S22.11 at the deadline in Away mode a defender out is swapped for the DEF behind him, never the man moved off DEF", async () => {
    await setUp("DEF");
    await (await actingAs(t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on: true });
    await availabilityIs(t, DROPPED_DEFENDER, "out");
    await deadlinePasses();
    const starters = await startersOf(NEXT);
    expect(starters).toContain(BENCH_DEFENDER);
    expect(starters).not.toContain(MOVED_OFF_DEFENCE);
  });

  test("S22.12 with only the man moved off DEF able to come on, the dropped defender's slot stays empty", async () => {
    await setUp("CM");
    await (await squadMoves(t, leagueId, COMMISSIONER)).release(DROPPED_DEFENDER);
    const held = await heldFor(NEXT);
    expect(held.starters.map(({ playerCode }) => playerCode)).not.toContain(MOVED_OFF_DEFENCE);
    expect(held.vacated.map(({ playerCode }) => playerCode)).toEqual([DROPPED_DEFENDER]);
  });
});

// Four DEF, five CM and the signing the only FWD, FWD's fewest allowed being one; he then turns AM.
const changes = [
  ["a FWD by his label ('Attacker') who turns AM after his third start on the wing", [], played(...times(LEFT_WINGER, 3)), "Attacker"],
  ["a man settled up front by three starts there, then moved by six in a row on the wing", played(...times(CENTRE_FORWARD, 3)), played(...times(CENTRE_FORWARD, 3), ...times(LEFT_WINGER, 6)), undefined],
] as const;

describe.each(changes)("S22.6 S22.24 S06.7 the only FWD, %s, left in place", (_, startsAtSave, startsAfter, plLabel) => {
  beforeEach(async () => {
    await t.run((ctx) => setLines(ctx, new Map<number, Line>([[MADE_MIDFIELD_STRIKER, "CM"]])));
    await asFed(SIGNING, [...startsAtSave], plLabel);
    expect(await annSaves(FOUR_FOUR_TWO)).toBe(NEXT);
    await asFed(SIGNING, [...startsAfter], plLabel);
  });

  test("S22.6 S06.7 doesn't stop a bench reorder saving, though FWD is now short", async () => {
    expect(await annSaves(REVERSED_BENCH)).toBe(NEXT);
  });

  test("S22.6 S06.7 never makes the eleven illegal at the deadline: the same eleven stands, an out midfielder left to the auto-subs, and no letter goes out", async () => {
    // Out, so a lineup the deadline took as illegal would be picked again without him.
    await availabilityIs(t, inArea("midfield")[0], "out");
    const lettersBefore = await lettersTo(t, ANN);
    await deadlinePasses();
    expect(await startersOf(NEXT)).toEqual(FOUR_FOUR_TWO.starters.map(({ playerCode }) => playerCode));
    expect(await lettersTo(t, ANN)).toEqual(lettersBefore);
  });

  test("S22.6 S06.7 a sixth CM the manager brings on for a defender himself is still refused", async () => {
    const [benchMidfielder] = FOUR_FOUR_TWO.bench;
    const sixthMidfielder: Lineup = {
      starters: FOUR_FOUR_TWO.starters.map((starter) => (starter.playerCode === DROPPED_DEFENDER ? { ...starter, playerCode: benchMidfielder } : starter)),
      bench: FOUR_FOUR_TWO.bench.map((code) => (code === benchMidfielder ? DROPPED_DEFENDER : code)),
    };
    const refusal = [
      problemWords({ kind: "lineAboveMaximum", line: "CM", starterCount: 6, maximum: 5 }, nameOf),
      problemWords({ kind: "lineBelowMinimum", line: "FWD", starterCount: 0, minimum: 1 }, nameOf),
    ].join(" ");
    await expectRefused(annSaves(sixthMidfielder), refusal);
  });
});

// Each way a starter's slot is handed on (spec/05 `S05.76`, `S05.78`, `S05.79`, `S05.92`): a CM goes
// and a CM comes on, and every starter left in place keeps the line he was set on (#4683).
const [leavingMidfielder, outMidfielder] = inArea("midfield");
/** Each route, and the league it runs in: Saka, a CM, is a free agent in waiverLeague and Bob's in tradeLeague. */
const handovers: [string, () => Promise<WaiverLeague>, (w: WaiverLeague) => Promise<unknown>][] = [
  ["S05.79 dropped by Ann", () => waiverLeague(false, true), (w) => w.drop(ANN, leavingMidfielder)],
  ["S05.92 released by the commissioner", () => waiverLeague(false, true), async (w) => (await squadMoves(w.t, w.leagueId, COMMISSIONER)).release(leavingMidfielder)],
  ["S05.76 swapped for a signing", () => waiverLeague(false, true), async (w) => (await w.runWaivers(), w.pickUp(ANN, SAKA, leavingMidfielder))],
  [
    "S05.78 traded away",
    () => tradeLeague({ classic: true }),
    async (w) => {
      const trades = w as TradeLeague;
      const { offerId } = await trades.offer(ANN, w.bobsTeam, [leavingMidfielder], [SAKA]);
      await trades.accept(BOB, offerId);
      // A new league's trades wait out the commissioner's veto before they're made.
      await trades.reviewEnds(offerId);
    },
  ],
];

describe.each(handovers)("S22.6 S06.7 the only FWD turns AM, then a CM %s and a CM comes on", (_, league, handOn) => {
  let w: WaiverLeague;
  const heldNow = () => w.t.run((ctx) => lineupInGameweek(ctx, w.leagueId, w.annsTeam, WAIVERS_NEXT));
  const codesNow = async () => (await heldNow()).starters.map(({ playerCode }) => playerCode);
  beforeEach(async () => {
    w = await league();
    await w.t.run((ctx) => setLines(ctx, new Map<number, Line>([[MADE_MIDFIELD_STRIKER, "CM"]])));
    await asFedIn(w.t, SIGNING, [], "Attacker");
    expect(await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: sent(FOUR_FOUR_TWO) })).toBe(WAIVERS_NEXT);
    await asFedIn(w.t, SIGNING, played(...times(LEFT_WINGER, 3)), "Attacker");
    await handOn(w);
    expect(await codesNow()).not.toContain(leavingMidfielder);
    expect(await codesNow()).toContain(SIGNING);
  });

  test("S22.6 S06.7 a bench reorder still saves", async () => {
    const { starters, bench } = await heldNow();
    const reordered = { starters: starters.map(({ playerCode, area, lane, role }) => ({ playerCode, area, lane, ...(role !== undefined && { role }) })), bench: bench.toReversed() };
    expect(await (await actingAs(w.t, ANN)).mutation(api.lineup.lineups.save, { leagueId: w.leagueId, lineup: reordered })).toBe(WAIVERS_NEXT);
  });

  test("S22.6 S06.7 the same eleven stands at the deadline, and no letter goes out", async () => {
    // Out, so a lineup the deadline took as illegal would be picked again without him.
    await availabilityIs(w.t, outMidfielder, "out");
    const eleven = await codesNow();
    const lettersBefore = await lettersTo(w.t, ANN);
    await deadlinePassesIn(w.t);
    expect(await codesNow()).toEqual(eleven);
    expect(await lettersTo(w.t, ANN)).toEqual(lettersBefore);
  });
});

// A CM turns DEF, a DEF goes and an AM comes on as the turned man makes three DEF, then a line
// changes back: the lines written after the swap must be ones the new eleven stands on (#4712).
const [, OTHER_DEFENDER] = inArea("defence");
const midfield = inArea("midfield");
/** A January signing labelled Midfielder: CM at the save, DEF once his first three starts are at the back. */
const TURNED_DEFENDER = MADE_MIDFIELDER;
/** Each second change, three starts at the back then six in a row in midfield: the turned man back to CM, or another DEF to CM. */
const backToMidfield = played(...times(CENTRE_BACK, 3), ...times(HOLDING, 6));
const turnsBack: [string, () => Promise<void>][] = [
  ["the turned man goes back to CM", () => asFed(TURNED_DEFENDER, backToMidfield, "Midfielder")],
  ["another DEF moves to CM", () => asFed(OTHER_DEFENDER, backToMidfield)],
];
/** Past the deadline of the gameweek after the last one passed. */
const weekPasses = async () => {
  vi.advanceTimersByTime(WEEK_MS);
  await t.run((ctx) => recordPassedDeadlines(ctx));
  vi.advanceTimersByTime(0);
  await t.finishInProgressScheduledFunctions();
};
/** Each way the DEF's slot goes to the AM first on the bench, and the gameweek whose deadline comes next. */
const slotsHandedOn: [string, () => Promise<number>][] = [
  [
    "S05.92 released by the commissioner",
    async () => {
      await (await squadMoves(t, leagueId, COMMISSIONER)).release(DROPPED_DEFENDER);
      return NEXT;
    },
  ],
  [
    "S05.88 swapped out at the deadline in Away mode",
    async () => {
      await (await actingAs(t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on: true, endsAfter: NEXT });
      await availabilityIs(t, DROPPED_DEFENDER, "out");
      await deadlinePasses();
      await gameweekOver(t, NEXT);
      return NEXT + 1;
    },
  ],
];
const cases = slotsHandedOn.flatMap(([swap, swapped]) => turnsBack.map(([change, changes]) => [`${swap}, then ${change}`, swapped, changes] as const));

describe.each(cases)("S22.6 S06.7 a CM turned DEF, then a DEF %s", (_, swapped, changes) => {
  let gameweek: number;
  beforeEach(async () => {
    // GK, three DEF, the CM who turns DEF, three more CM, two AM and a FWD; an AM first on the bench.
    const cms = midfield.slice(0, 3).map((code) => [code, "CM"] as const);
    await t.run((ctx) => setLines(ctx, new Map<number, Line>([...cms, [midfield[3], "AM"], [SIGNING, "AM"], [MADE_MIDFIELD_STRIKER, "FWD"], [MOVED_OFF_DEFENCE, "AM"]])));
    await asFed(TURNED_DEFENDER, [], "Midfielder");
    expect(await annSaves(FOUR_FOUR_TWO)).toBe(NEXT);
    await asFed(TURNED_DEFENDER, played(...times(CENTRE_BACK, 3)), "Midfielder");
    gameweek = await swapped();
    expect(await startersOf(gameweek)).toContain(MOVED_OFF_DEFENCE);
    expect(await startersOf(gameweek)).not.toContain(DROPPED_DEFENDER);
    await changes();
  });

  test("S22.6 S06.7 a bench reorder still saves", async () => {
    const { starters, bench } = await heldFor(gameweek);
    const reordered = { starters: starters.map(({ playerCode, area, lane, role }) => ({ playerCode, area, lane, ...(role !== undefined && { role }) })), bench: bench.toReversed() };
    expect(await (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: reordered })).toBe(gameweek);
  });

  test("S22.6 S06.7 the same eleven stands at the deadline, and no letter goes out", async () => {
    // Out, so a lineup the deadline took as illegal would be picked again without him.
    await availabilityIs(t, midfield[0], "out");
    const eleven = await startersOf(gameweek);
    const lettersBefore = await lettersTo(t, ANN);
    await (gameweek === NEXT ? deadlinePasses() : weekPasses());
    expect(await startersOf(gameweek)).toEqual(eleven);
    expect(await lettersTo(t, ANN)).toEqual(lettersBefore);
  });
});
