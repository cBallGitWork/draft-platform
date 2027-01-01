import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { wasAwayIn } from "../../../convex/lineup/awayGameweeks";
import { WEEK_MS } from "../../../convex/shared/time";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, BOB, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { FOUR_FOUR_TWO, holdSquad, NEXT, passNextDeadline } from "../../support/convex/lineupSquad.harness";

// The gameweeks Away mode set a team's lineup, kept as each deadline passes (#5057), which the
// matchup marks (spec/09 `S09.18`): switching it on or off later never moves a gameweek gone.

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN, BOB], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await holdSquad(t, leagueId, annsTeam);
  await (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: [...FOUR_FOUR_TWO.starters], bench: [...FOUR_FOUR_TWO.bench] } });
});

const switches = async (on: boolean) => (await actingAs(t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on });
const runDue = async () => {
  vi.advanceTimersByTime(0);
  await t.finishInProgressScheduledFunctions();
};
const passDeadline = async () => {
  await passNextDeadline(t);
  await runDue();
};
const passWeekOn = async () => {
  vi.advanceTimersByTime(WEEK_MS);
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await runDue();
};
const awayIn = (gameweek: number) => t.run((ctx) => wasAwayIn(ctx, leagueId, annsTeam, gameweek));

test("S09.18 switched on after a gameweek's deadline, that gameweek isn't marked Away and the next is", async () => {
  await passDeadline();
  await switches(true);
  await passWeekOn();

  expect(await awayIn(NEXT)).toBe(false);
  expect(await awayIn(NEXT + 1)).toBe(true);
});

test("S09.18 switched off after a gameweek Away mode set, that gameweek stays marked Away and the next isn't", async () => {
  await switches(true);
  await passDeadline();
  await switches(false);
  await passWeekOn();

  expect(await awayIn(NEXT)).toBe(true);
  expect(await awayIn(NEXT + 1)).toBe(false);
});

test("S09.18 a team with no manager is marked Away in each gameweek it has none", async () => {
  await t.run((ctx) => ctx.db.patch("teams", annsTeam, { managerEmail: undefined }));
  await passDeadline();

  expect(await awayIn(NEXT)).toBe(true);
});
