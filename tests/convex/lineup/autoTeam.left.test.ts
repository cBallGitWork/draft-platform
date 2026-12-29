import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { FIRST_SUB } from "../../support/convex/lineup.harness";
import { FOUR_FOUR_TWO, holdSquad, leavesLeague, NEXT, passNextDeadline } from "../../support/convex/lineupSquad.harness";

// Away mode and a starter who has left the Premier League (spec/09 `S09.3`, spec/12 `S12.4`; #4402):
// he scores nothing, so he is out, though the football sync left his club and last flag as they were.

const MIDFIELDER = FOUR_FOUR_TWO.starters.find(({ area }) => area === "midfield")!.playerCode;

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await holdSquad(t, leagueId, annsTeam);
  await (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: [...FOUR_FOUR_TWO.starters], bench: [...FOUR_FOUR_TWO.bench] } });
});

test("S09.3 S12.4: a starter who has left the Premier League is swapped at the deadline for the first bench player who fits", async () => {
  await (await actingAs(t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on: true });
  await leavesLeague(t, MIDFIELDER);
  await passNextDeadline(t);
  vi.advanceTimersByTime(0);
  await t.finishInProgressScheduledFunctions();

  const { starters, bench } = await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT));
  expect(starters.map(({ playerCode }) => playerCode)).toContain(FIRST_SUB);
  expect(starters.map(({ playerCode }) => playerCode)).not.toContain(MIDFIELDER);
  expect(bench).toContain(MIDFIELDER);
});
