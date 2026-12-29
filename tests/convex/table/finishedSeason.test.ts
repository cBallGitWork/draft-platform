import { expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { DAY_MS } from "../../../convex/shared/time";
import { GAMEWEEK, LEAGUE_KICKOFF, readTable, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { storedLeague, storeLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { insertLockedStatus } from "../../support/convex/footballRows.harness";
import { EVERTON, HULL, HULL_EVERTON } from "../../support/convex/matchStats.harness";

// A league is one season's (Craig, 12 Nov 2026, on #1437: "a hard cut off when the season ends"):
// once the feed sends next season's matches under the same gameweek numbers, the finished league's
// table and stored scores stay as they were (#4348).

/** Next season's Hull v Everton, a year on, in the same gameweek number. */
const NEXT_SEASON_MATCH = 999_002;
const NEXT_KICKOFF = LEAGUE_KICKOFF + 365 * DAY_MS;

/** The football sync moves on to next season: its match held in gameweek 6, this season's marked
 *  dropped, as upsertFixtures and markDropped leave them. */
const nextSeasonLoads = ({ t }: ScoresLeague) =>
  t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { code: NEXT_SEASON_MATCH, gameweek: GAMEWEEK, homeClubCode: HULL, awayClubCode: EVERTON, kickoff: NEXT_KICKOFF });
    const old = (await ctx.db.query("fixtures").collect()).find((fixture) => fixture.code === HULL_EVERTON)!;
    await ctx.db.patch("fixtures", old._id, { droppedAt: NEXT_KICKOFF - 30 * DAY_MS });
  });

const finalRows = ({ t }: ScoresLeague) => t.run((ctx) => ctx.db.query("finalScores").collect());

test("S07.2: next season's matches under the same gameweek number leave a finished league's table and stored scores as they were", async () => {
  const league = await storedLeague();
  const table = await readTable(league);
  const rows = await finalRows(league);
  expect(rows.map(({ fixtureCodes }) => fixtureCodes)).toEqual([[HULL_EVERTON], [HULL_EVERTON]]);

  await nextSeasonLoads(league);
  expect(await readTable(league)).toEqual(table);

  // Next season's gameweek 6 goes live, then locks.
  vi.setSystemTime(NEXT_KICKOFF + DAY_MS);
  await league.t.mutation(internal.table.liveScores.scoreLeague, { leagueId: league.leagueId, gameweeks: [GAMEWEEK] });
  expect(await league.t.run((ctx) => ctx.db.query("liveScores").collect())).toEqual([]);
  await league.t.run((ctx) => insertLockedStatus(ctx, NEXT_SEASON_MATCH, Date.now()));
  expect(await storeLeague(league)).toEqual([]);
  expect(await finalRows(league)).toEqual(rows);
  expect(await readTable(league)).toEqual(table);
});

test("S07.2: a deadline passed in next season begins none of a finished league's gameweeks", async () => {
  const league = await storedLeague();
  await nextSeasonLoads(league);
  await league.t.run((ctx) => ctx.db.insert("passedDeadlines", { leagueId: league.leagueId, gameweek: GAMEWEEK + 1, deadline: NEXT_KICKOFF, recordedAt: NEXT_KICKOFF }));

  expect((await readTable(league)).results.map(({ gameweek }) => gameweek)).toEqual([GAMEWEEK]);
});
