import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { STARTER_COUNT, type Lineup } from "../../../convex/lineup/lineup";
import { lineupInGameweek, saveFirstLineup } from "../../../convex/lineup/lineups";
import { problemWords } from "../../../convex/lineup/lineupWords";
import { GOALKEEPER_AREA } from "../../../convex/lineup/pitch";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { KEEPER } from "../../support/convex/autoSubs.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, COMMISSIONER, freshLeague, lettersTo, type TestConvex } from "../../support/convex/leagues.harness";
import { FIRST_SUB } from "../../support/convex/lineup.harness";
import { availabilityIs, FOUR_FOUR_TWO, holdPlayers, holdSquad, NEXT, passNextDeadline, sent, SQUAD, squadMoves } from "../../support/convex/lineupSquad.harness";
import { elapse, expectRefused } from "../../support/convex/test.harness";

// Saving a lineup with a slot nobody can fill (spec/05 `S05.49`; #4114): it stays empty, scores
// nothing and never makes the lineup illegal, so every other change still saves. One a spare man
// on the bench could fill is refused, as ever.

const MIDFIELDER = FOUR_FOUR_TWO.starters.find(({ area }) => area === "midfield")!.playerCode;
/** Ann's 4-4-2 with the keeper gone, the rest where they stood. */
const NO_KEEPER: Lineup = { starters: FOUR_FOUR_TWO.starters.filter(({ playerCode }) => playerCode !== KEEPER), bench: FOUR_FOUR_TWO.bench };
/** The refusal of a lineup `starting` men with nobody in goal, under the first rules. */
const refusedWords = (starting: number) =>
  [
    problemWords({ kind: "wrongStarterCount", starterCount: starting }, String),
    problemWords({ kind: "belowMinimum", area: GOALKEEPER_AREA, starterCount: 0, minimum: FIRST_RULES.areaLimits[GOALKEEPER_AREA].minimum }, String),
  ].join(" ");

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await elapse(t, 0);
});

const annSaves = async (lineup: Lineup) => (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: sent(lineup) });
const annsLineup = (gameweek: number) => t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, gameweek));
/** Ann's 4-4-2 saved, then her only keeper released. */
const keeperReleased = async () => {
  await holdSquad(t, leagueId, annsTeam);
  await annSaves(FOUR_FOUR_TWO);
  await (await squadMoves(t, leagueId, COMMISSIONER)).release(KEEPER);
};

describe("with the only keeper released", () => {
  test("S05.49 a new bench order saves, the keeper's slot left empty", async () => {
    await keeperReleased();
    const reordered = { ...NO_KEEPER, bench: NO_KEEPER.bench.toReversed() };
    expect(await annSaves(reordered)).toBe(NEXT);

    const { starters, bench } = await annsLineup(NEXT);
    expect({ starters, bench }).toEqual(reordered);
  });

  test("S05.49 a swap in another position saves", async () => {
    await keeperReleased();
    const swapped: Lineup = {
      starters: NO_KEEPER.starters.map((starter) => (starter.playerCode === MIDFIELDER ? { ...starter, playerCode: FIRST_SUB } : starter)),
      bench: [MIDFIELDER, ...NO_KEEPER.bench.filter((code) => code !== FIRST_SUB)],
    };
    expect(await annSaves(swapped)).toBe(NEXT);
    expect((await annsLineup(NEXT)).starters).toEqual(swapped.starters);
  });

  test("S05.49 is refused with a spare keeper among the subs, who could fill the slot", async () => {
    await keeperReleased();
    const SPARE_KEEPER = 500;
    await holdPlayers(t, [SPARE_KEEPER]);
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", SPARE_KEEPER)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { set: ["GK"] });
    });
    await (await squadMoves(t, leagueId, COMMISSIONER)).assign(SPARE_KEEPER, annsTeam);

    await expectRefused(annSaves({ ...NO_KEEPER, bench: [...NO_KEEPER.bench, SPARE_KEEPER] }), refusedWords(STARTER_COUNT - 1));
  });

  test("S05.49 a man benched beside the gap, who could fill it, is refused", async () => {
    await keeperReleased();
    const benched: Lineup = { starters: NO_KEEPER.starters.filter(({ playerCode }) => playerCode !== MIDFIELDER), bench: [...NO_KEEPER.bench, MIDFIELDER] };
    await expectRefused(annSaves(benched), refusedWords(STARTER_COUNT - 2));
  });

  test("S05.49 a saved gap doesn't switch the auto team on at the deadline", async () => {
    await keeperReleased();
    await annSaves(NO_KEEPER);
    await availabilityIs(t, MIDFIELDER, "out");
    await passNextDeadline(t);
    await elapse(t, 0);

    const { starters } = await annsLineup(NEXT);
    expect(starters).toEqual(NO_KEEPER.starters);
    expect((await lettersTo(t, ANN)).map(({ subject }) => subject).filter((subject) => subject.startsWith("Away mode set"))).toEqual([]);
  });
});

test("S05.49 a first lineup with a slot empty saves again unchanged", async () => {
  await holdSquad(t, leagueId, annsTeam, SQUAD.filter((code) => code !== KEEPER));
  await t.run((ctx) => saveFirstLineup(ctx, leagueId, annsTeam));
  const { starters, bench } = await annsLineup(NEXT);
  expect(starters).toHaveLength(STARTER_COUNT - 1);

  expect(await annSaves({ starters, bench })).toBe(NEXT);
});
