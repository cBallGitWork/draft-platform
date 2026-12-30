import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { slotsSetIn } from "../../../convex/lineup/lineup";
import { lineupInGameweek, saveFirstLineup } from "../../../convex/lineup/lineups";
import { cellKey } from "../../../convex/lineup/pitch";
import { openingLineup, presetInUse } from "../../../src/myTeam/tactics/lineupEdits";
import { quickPick } from "../../../src/myTeam/tactics/quickPick";
import { KEEPER } from "../../support/convex/autoSubs.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, COMMISSIONER, freshLeague, lettersTo, type TestConvex } from "../../support/convex/leagues.harness";
import { KEEPER_CELL } from "../../support/convex/lineup.harness";
import { holdPlayers, holdSquad, NEXT, passNextDeadline, sent, SQUAD, SQUAD_CLUB, squadMoves } from "../../support/convex/lineupSquad.harness";
import { tacticsOf } from "../../support/convex/screenReads.harness";
import { elapse } from "../../support/convex/test.harness";

// A slot its manager saves empty though no man ever stood in it (spec/05 `S05.94`; #4835): Ann's
// squad was drafted with no keeper, so ten start her 4-4-2. She saves a new bench order with goal
// empty. The slot stays on her lineup: while nobody fits it, the ten stand and Away mode stays off;
// once a keeper joins her bench, he goes in at the deadline, and Tactics keeps the slot for Best XI.

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await elapse(t, 0);
});

const GOAL = cellKey(KEEPER_CELL);
const annsLineup = (gameweek: number) => t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, gameweek));
/** Each starter in the gameweek by the cell he stands in. */
const cellsIn = async (gameweek: number) => new Map((await annsLineup(gameweek)).starters.map((starter) => [cellKey(starter), starter.playerCode]));
const awayModeLetters = async () => (await lettersTo(t, ANN)).map(({ subject }) => subject).filter((subject) => subject.startsWith("Away mode set"));

/** Ann's squad drafted with no keeper, then her ten-man 4-4-2 saved with its bench reversed and
 *  goal sent empty, as Tactics sends it. */
const tenSavedWithGoalEmpty = async () => {
  await holdSquad(t, leagueId, annsTeam, SQUAD.filter((code) => code !== KEEPER));
  await t.run((ctx) => saveFirstLineup(ctx, leagueId, annsTeam));
  const { starters, bench } = await annsLineup(NEXT);
  expect(starters).toHaveLength(10);
  const lineup = { ...sent({ starters, bench: bench.toReversed() }), empty: [KEEPER_CELL] };
  await (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup });
  return cellsIn(NEXT);
};
const keeperSigned = async () => {
  await holdPlayers(t, [KEEPER]);
  await (await squadMoves(t, leagueId, COMMISSIONER)).assign(KEEPER, annsTeam);
};
const deadlinePasses = async () => {
  await passNextDeadline(t);
  await elapse(t, 0);
};

test("S05.94 a keeper signed for the slot saved empty goes in goal at the deadline", async () => {
  const saved = await tenSavedWithGoalEmpty();
  await keeperSigned();
  await deadlinePasses();

  expect(await cellsIn(NEXT)).toEqual(new Map([...saved, [GOAL, KEEPER]]));
});

test("S05.94 with nobody to fill the slot saved empty, the ten stand at the deadline and Away mode stays off", async () => {
  const saved = await tenSavedWithGoalEmpty();
  await deadlinePasses();

  expect(await cellsIn(NEXT)).toEqual(saved);
  expect(await awayModeLetters()).toEqual([]);
});

test("S05.94 Tactics keeps the slot saved empty in the formation, and Best XI fills it once a keeper joins", async () => {
  await tenSavedWithGoalEmpty();
  await keeperSigned();
  await t.run((ctx) => ctx.db.insert("clubs", SQUAD_CLUB));
  const tactics = await tacticsOf(await actingAs(t, ANN), leagueId);
  if (tactics.kind !== "open") throw new Error("Tactics isn't open");
  const draft = openingLineup(tactics);

  expect(draft.vacated?.map(cellKey)).toEqual([GOAL]);
  expect(presetInUse(draft, tactics.presets)?.name).toBe("4-4-2");
  const best = quickPick(draft, slotsSetIn(draft), tactics.squad);
  expect(best.starters.find((starter) => cellKey(starter) === GOAL)?.playerCode).toBe(KEEPER);
});
