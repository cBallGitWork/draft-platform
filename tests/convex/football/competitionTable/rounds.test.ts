import { expect, test } from "vitest";
import { api } from "../../../../convex/_generated/api";
import { refusals } from "../../../../convex/shared/leagueAccess";
import { insertSeasonGameweeks } from "../../../support/convex/footballRows.harness";
import { HOUR_MS, WEEK_MS } from "../../../../convex/shared/time";
import { actingAs } from "../../../support/convex/leagues.harness";
import { expectRefused, freshConvex, type TestConvex } from "../../../support/convex/test.harness";

// Each Premier League gameweek's first kickoff (#49), which the section's fixtures open on the
// current gameweek from.

const MANAGER = "manager@example.com";
const SATURDAY = Date.parse("2026-10-17T11:30:00Z");

function holdFixtures(t: TestConvex, fixtures: { fixtureId: number; gameweek: number | null; kickoff: number | null; droppedAt?: number }[]) {
  return t.run(async (ctx) => {
    for (const fixture of fixtures) await ctx.db.insert("fixtures", { homeClubId: 1, awayClubId: 2, ...fixture });
  });
}

test("each gameweek's earliest kickoff, in gameweek order, leaving out matches with no time, no gameweek or dropped", async () => {
  const t = freshConvex();
  await holdFixtures(t, [
    { fixtureId: 1, gameweek: 9, kickoff: SATURDAY + WEEK_MS },
    { fixtureId: 2, gameweek: 8, kickoff: SATURDAY + 2 * HOUR_MS },
    { fixtureId: 3, gameweek: 8, kickoff: SATURDAY },
    { fixtureId: 4, gameweek: 8, kickoff: null },
    { fixtureId: 5, gameweek: null, kickoff: null },
    { fixtureId: 6, gameweek: 10, kickoff: null },
    { fixtureId: 7, gameweek: 8, kickoff: SATURDAY - HOUR_MS, droppedAt: SATURDAY },
  ]);

  expect(await (await actingAs(t, MANAGER)).query(api.football.competitionTable.rounds.firstKickoffs, {})).toEqual({
    // However many gameweeks the season holds (#1618): here the latest a match is in.
    seasonGameweeks: 10,
    firstKickoffs: [
      { gameweek: 8, firstKickoff: SATURDAY },
      { gameweek: 9, firstKickoff: SATURDAY + WEEK_MS },
    ],
  });
});

test("the season's gameweeks are however many it holds: a 34-gameweek season stops at 34 (#1618)", async () => {
  const t = freshConvex();
  await t.run((ctx) => insertSeasonGameweeks(ctx, 34));

  expect((await (await actingAs(t, MANAGER)).query(api.football.competitionTable.rounds.firstKickoffs, {})).seasonGameweeks).toBe(34);
});

test("with no matches held, none", async () => {
  const t = freshConvex();

  expect(await (await actingAs(t, MANAGER)).query(api.football.competitionTable.rounds.firstKickoffs, {})).toEqual({ seasonGameweeks: 0, firstKickoffs: [] });
});

test("someone signed out is refused them", async () => {
  const t = freshConvex();

  await expectRefused(t.query(api.football.competitionTable.rounds.firstKickoffs, {}), refusals.signedOut);
});
