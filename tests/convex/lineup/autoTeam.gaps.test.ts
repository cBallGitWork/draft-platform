import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { lineupInGameweek, saveFirstLineup } from "../../../convex/lineup/lineups";
import type { Position } from "../../../convex/positions/positionTables";
import { WEEK_MS } from "../../../convex/shared/time";
import { KEEPER } from "../../support/convex/autoSubs.harness";
import { draftStarted, LIVE_DRAFT_ROUNDS } from "../../support/convex/draft.harness";
import { gameweekOver, holdGameweeks } from "../../support/convex/leagueRules.harness";
import { autoTeamLetters } from "../../../convex/lineup/autoTeamWords";
import { actingAs, ANN, COMMISSIONER, freshLeague, lettersTo, teamName, type TestConvex } from "../../support/convex/leagues.harness";
import { FIRST_SUB, KEEPER_CELL, presetNamed } from "../../support/convex/lineup.harness";
import { availabilityIs, FOUR_FOUR_TWO, holdPlayers, holdSquad, NEXT, passNextDeadline, sent, SQUAD, squadMoves, STARTERS } from "../../support/convex/lineupSquad.harness";
import { elapse } from "../../support/convex/test.harness";

// The auto team and an empty slot (spec/09, The auto team). One left since the first lineup never
// makes the lineup illegal or switches it on (spec/05 `S05.49`), and a draft still running keeps
// filling the pitch whatever deadline passes. One left by a man who has gone stays empty while no
// one fits it, the rest of the lineup kept, week after week (`S09.2`).

/** A central one, whose slot the bench's central midfielders play. */
const MIDFIELDER = FOUR_FOUR_TWO.starters.find(({ area, lane }) => area === "midfield" && lane === "leftCentre")!.playerCode;

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  // The gameweeks begun before the league, recorded while it holds no squad.
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await elapse(t, 0);
});

const annsAwayModeOn = async () => (await actingAs(t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on: true });
/** Past gameweek NEXT's deadline, with the auto team run. */
const deadlinePasses = async () => {
  await passNextDeadline(t);
  await elapse(t, 0);
};
/** Past the deadline of the gameweek after the last one passed, with the auto team run. */
const nextDeadlinePasses = async () => {
  await elapse(t, WEEK_MS);
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await elapse(t, 0);
};
/** Each starter in the gameweek by the cell he stands in. */
const cellsIn = async (gameweek: number) => {
  const { starters } = await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, gameweek));
  return new Map(starters.map(({ playerCode, area, lane }) => [`${area}/${lane}`, playerCode]));
};
const awayModeLetters = async () => (await lettersTo(t, ANN)).map(({ subject }) => subject).filter((subject) => subject.startsWith("Away mode set"));

/** `cells` with `off`'s taken by `on`. */
const withSwap = (cells: Map<string, number>, off: number, on: number) => new Map([...cells].map(([cell, code]) => [cell, code === off ? on : code]));

describe("a slot empty since the first lineup", () => {
  const NO_KEEPER = SQUAD.filter((code) => code !== KEEPER);
  /** Ann's squad drafted without a keeper, its first lineup saved as the draft's end saves it. */
  const draftedWithNoKeeper = async () => {
    await holdSquad(t, leagueId, annsTeam, NO_KEEPER);
    await t.run((ctx) => saveFirstLineup(ctx, leagueId, annsTeam));
  };

  test("never switches Away mode on, so a starter who is out stays in (S05.49)", async () => {
    await draftedWithNoKeeper();
    const before = await cellsIn(NEXT);
    expect(before.size).toBe(STARTERS.length - 1);
    await availabilityIs(t, MIDFIELDER, "out");
    await deadlinePasses();

    expect(await cellsIn(NEXT)).toEqual(before);
    expect(await awayModeLetters()).toEqual([]);
  });

  test("with Away mode on, the starter who is out is swapped and nobody else moves (S09.2 S09.3)", async () => {
    await draftedWithNoKeeper();
    const before = await cellsIn(NEXT);
    await annsAwayModeOn();
    await availabilityIs(t, MIDFIELDER, "out");
    await deadlinePasses();

    expect(await cellsIn(NEXT)).toEqual(withSwap(before, MIDFIELDER, FIRST_SUB));
  });

  test("with Away mode on, it is filled once a player who fits joins (S09.2)", async () => {
    await draftedWithNoKeeper();
    await annsAwayModeOn();
    await holdPlayers(t, [KEEPER]);
    await (await squadMoves(t, leagueId, COMMISSIONER)).assign(KEEPER, annsTeam);
    await deadlinePasses();

    expect((await cellsIn(NEXT)).get(`${KEEPER_CELL.area}/${KEEPER_CELL.lane}`)).toBe(KEEPER);
  });
});

describe("a deadline passing while the squad is still filling", () => {
  const [DRAFTED, STILL_TO_COME] = [SQUAD.slice(0, 6), SQUAD.slice(6)];
  const OUT = DRAFTED.at(-1)!;

  test("leaves the first lineup filling as players join, with no Away mode letter (S05.49)", async () => {
    await holdSquad(t, leagueId, annsTeam, DRAFTED);
    await availabilityIs(t, OUT, "out");
    await deadlinePasses();
    await holdSquad(t, leagueId, annsTeam, STILL_TO_COME);

    expect((await cellsIn(NEXT + 1)).size).toBe(STARTERS.length);
    expect(await awayModeLetters()).toEqual([]);
  });

  test("leaves a team on Away mode alone too while the draft is live (S05.49)", async () => {
    // Four midfielders on the pitch and one on the bench, who could come on for the man out.
    const drafted = [...FOUR_FOUR_TWO.starters.filter(({ area }) => area === "midfield").map(({ playerCode }) => playerCode), FIRST_SUB];
    await annsAwayModeOn();
    await draftStarted(t, leagueId, [annsTeam], LIVE_DRAFT_ROUNDS);
    await holdSquad(t, leagueId, annsTeam, drafted);
    await availabilityIs(t, MIDFIELDER, "out");
    await deadlinePasses();
    await holdSquad(t, leagueId, annsTeam, SQUAD.filter((code) => !drafted.includes(code)));

    expect((await cellsIn(NEXT + 1)).size).toBe(STARTERS.length);
  });

  test("S09.15: Away mode set to end after the gameweek still ends then, with its letter, and the lineup is left alone", async () => {
    await (await actingAs(t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on: true, endsAfter: NEXT });
    await draftStarted(t, leagueId, [annsTeam], LIVE_DRAFT_ROUNDS);
    await holdSquad(t, leagueId, annsTeam, DRAFTED);
    const before = await cellsIn(NEXT);
    await availabilityIs(t, OUT, "out");
    await deadlinePasses();
    await gameweekOver(t, NEXT);

    expect(await t.run(async (ctx) => (await ctx.db.get("teams", annsTeam))!.autoTeam ?? null)).toBeNull();
    expect(await cellsIn(NEXT)).toEqual(before);
    expect((await lettersTo(t, ANN)).map(({ subject }) => subject)).toContain(autoTeamLetters.ended(await teamName(t, annsTeam), NEXT).subject);
  });
});

test("a slot left by a man who has gone stays empty and the manager's formation is kept week after week, until a player who fits it joins (S09.2)", async () => {
  // A 4-3-3 saved, its men given positions its cells take.
  const { cells } = presetNamed("4-3-3");
  const plays: Record<string, Position[]> = { goalkeeper: ["GK"], defence: ["CB", "FB"], midfield: ["CM", "WM"], attackingMidfield: ["W", "WM"], attack: ["ST"] };
  const starters = cells.map((cell, index) => ({ playerCode: STARTERS[index], ...cell }));
  const [keeper, midfielder] = ["goalkeeper", "midfield"].map((area) => starters.find((starter) => starter.area === area)!.playerCode);
  await holdSquad(t, leagueId, annsTeam);
  await t.run(async (ctx) => {
    for (const { playerCode, area } of starters) {
      const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", playerCode)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { set: plays[area] });
    }
  });
  await (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: sent({ starters, bench: FOUR_FOUR_TWO.bench }) });
  const saved = await cellsIn(NEXT);
  const moves = await squadMoves(t, leagueId, COMMISSIONER);
  await moves.release(keeper);
  await availabilityIs(t, midfielder, "out");

  await deadlinePasses();
  const kept = withSwap(saved, midfielder, FIRST_SUB);
  const goal = `${KEEPER_CELL.area}/${KEEPER_CELL.lane}`;
  kept.delete(goal);
  expect(await cellsIn(NEXT)).toEqual(kept);

  await nextDeadlinePasses();
  expect(await cellsIn(NEXT + 1)).toEqual(kept);

  const NEW_KEEPER = 500;
  await holdPlayers(t, [NEW_KEEPER]);
  await t.run(async (ctx) => {
    const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", NEW_KEEPER)).unique())!;
    await ctx.db.patch("playerPositions", row._id, { set: ["GK"] });
  });
  await moves.assign(NEW_KEEPER, annsTeam);
  await nextDeadlinePasses();
  expect(await cellsIn(NEXT + 2)).toEqual(new Map([...kept, [goal, NEW_KEEPER]]));
});
