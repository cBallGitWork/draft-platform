import { expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { lineupInGameweek, pickFirstLineupAgain, saveFirstLineup } from "../../../convex/lineup/lineups";
import { WEEK_MS } from "../../../convex/shared/time";
import { setLines } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { KEEPER } from "../../support/convex/autoSubs.harness";
import { actingAs, ANN, COMMISSIONER, freshLeague, lettersTo } from "../../support/convex/leagues.harness";
import { elapse } from "../../support/convex/test.harness";
import { FIRST_SUB } from "../../support/convex/lineup.harness";
import { FOUR_FOUR_TWO, holdPlayers, holdSquad, NEXT, passNextDeadline, sent, SQUAD, squadMoves } from "../../support/convex/lineupSquad.harness";

// The auto team in a classic league (spec/09, The auto team; spec/22, The lineup): a starter who is
// out is swapped for the first bench player, in bench order, whose line keeps the lineup inside
// the league's line limits, as an auto-sub comes on.

const [OUT_DEFENDER] = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "defence").map(({ playerCode }) => playerCode);
/** First on the bench, but a second GK would pass GK's limit of exactly one. */
const BENCH_KEEPER = FIRST_SUB;
/** Next on the bench, a CM: a fifth CM is inside CM's limit of five. */
const BENCH_MIDFIELDER = FIRST_SUB + 1;

test("S22.11 an out defender is swapped for the first bench player whose line keeps the lineup valid: the bench keeper is passed over", async () => {
  const { t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic: true, before: (t) => holdGameweeks(t, { next: NEXT }) });
  await holdSquad(t, leagueId, annsTeam);
  await t.run((ctx) => setLines(ctx, new Map([[BENCH_KEEPER, "GK"]])));
  const ann = await actingAs(t, ANN);
  await ann.mutation(api.lineup.lineups.save, { leagueId, lineup: sent(FOUR_FOUR_TWO) });
  await ann.mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on: true });
  await t.run(async (ctx) => {
    const player = (await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", OUT_DEFENDER)).unique())!;
    await ctx.db.patch("players", player._id, { availability: "out" });
  });

  await passNextDeadline(t);
  vi.advanceTimersByTime(0);
  await t.finishInProgressScheduledFunctions();

  const { starters, bench } = await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT));
  const codes = starters.map(({ playerCode }) => playerCode);
  expect(codes).toContain(BENCH_MIDFIELDER);
  expect(codes).not.toContain(OUT_DEFENDER);
  expect(bench).toContain(BENCH_KEEPER);
});

test("S22.8, S22.9, S05.49 a squad drafted with no FWD starts ten, saves with its bench reordered, and stays ten for two deadlines with no Away mode letter", async () => {
  const { t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic: true, before: (t) => holdGameweeks(t, { next: NEXT }) });
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await elapse(t, 0);
  await holdSquad(t, leagueId, annsTeam, undefined, { withoutLineup: true });
  // Its strikers play up front by position, but their line is AM: the squad has no FWD.
  const strikers = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "attack").map(({ playerCode }) => playerCode);
  await t.run(async (ctx) => {
    await setLines(ctx, new Map(strikers.map((code) => [code, "AM"])));
    await pickFirstLineupAgain(ctx, leagueId, annsTeam);
    await saveFirstLineup(ctx, leagueId, annsTeam);
  });
  const first = await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT));
  expect(first.starters).toHaveLength(10);

  const ann = await actingAs(t, ANN);
  await ann.mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: [...first.starters], bench: first.bench.toReversed() } });
  await passNextDeadline(t);
  await elapse(t, 0);
  await elapse(t, WEEK_MS);
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await elapse(t, 0);

  for (const gameweek of [NEXT, NEXT + 1]) {
    const { starters } = await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, gameweek));
    expect(starters.map(({ playerCode }) => playerCode).toSorted(), `gameweek ${gameweek}`).toEqual(first.starters.map(({ playerCode }) => playerCode).toSorted());
  }
  expect((await lettersTo(t, ANN)).filter(({ subject }) => subject.startsWith("Away mode set"))).toEqual([]);
});

/** A classic squad drafted with no keeper, its first lineup ten; a keeper can be signed onto its
 *  bench, and the next deadline passed. */
const tenWithNoKeeper = async () => {
  const { t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic: true, before: (t) => holdGameweeks(t, { next: NEXT }) });
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await elapse(t, 0);
  await holdSquad(t, leagueId, annsTeam, SQUAD.filter((code) => code !== KEEPER), { withoutLineup: true });
  await t.run(async (ctx) => {
    await setLines(ctx);
    await pickFirstLineupAgain(ctx, leagueId, annsTeam);
    await saveFirstLineup(ctx, leagueId, annsTeam);
  });
  const first = await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT));
  expect(first.starters).toHaveLength(10);
  const keeperSigned = async () => {
    await holdPlayers(t, [KEEPER]);
    await t.run((ctx) => setLines(ctx));
    await (await squadMoves(t, leagueId, COMMISSIONER)).assign(KEEPER, annsTeam);
  };
  const startersAfterDeadline = async () => {
    await passNextDeadline(t);
    await elapse(t, 0);
    return (await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT))).starters.map(({ playerCode }) => playerCode).toSorted();
  };
  return { t, leagueId, first, codes: first.starters.map(({ playerCode }) => playerCode), keeperSigned, startersAfterDeadline };
};

test("S22.30 a classic ten saved with its bench reordered has a keeper signed later in goal at the deadline, though Tactics was never opened again", async () => {
  const { t, leagueId, first, codes, keeperSigned, startersAfterDeadline } = await tenWithNoKeeper();
  const ann = await actingAs(t, ANN);
  await ann.mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: [...first.starters], bench: first.bench.toReversed() } });
  await keeperSigned();

  expect(await startersAfterDeadline()).toEqual([...codes, KEEPER].toSorted());
});

test("S22.30 a classic ten never saved has a keeper signed later in goal at the deadline", async () => {
  const { codes, keeperSigned, startersAfterDeadline } = await tenWithNoKeeper();
  await keeperSigned();

  expect(await startersAfterDeadline()).toEqual([...codes, KEEPER].toSorted());
});

test("S22.30, S22.12 a classic ten with nobody signed who fits stays ten at the deadline", async () => {
  const { codes, startersAfterDeadline } = await tenWithNoKeeper();

  expect(await startersAfterDeadline()).toEqual(codes.toSorted());
});
