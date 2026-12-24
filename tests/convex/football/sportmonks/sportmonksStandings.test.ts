// Each competition's real table stored by the six-hourly read (spec/18 S18.2, #3824), from the
// recorded Scottish table (sportmonks-docs-standings.json).

import { expect, test } from "vitest";
import { SM_STANDING } from "../../../../convex/football/sportmonks/sportmonksIds";
import { freshConvex, silenceConsoleError, type TestConvex } from "../../../support/convex/test.harness";
import { SM, sportmonksStandings } from "../../../support/recorded/sportmonks.payloads";
import { SCOTTISH, sync, syncs, useSportmonks } from "../../../support/convex/sportmonks.harness";

useSportmonks();

/** Each club's row held: competition, season, club, place, P W D L GF GA GD Pts. */
const tableHeld = (t: TestConvex) =>
  t.run(async (ctx) =>
    (await ctx.db.query("clubStandings").collect()).map((row) => [
      row.competition,
      row.season,
      row.clubId,
      row.position,
      row.played,
      row.won,
      row.drawn,
      row.lost,
      row.goalsFor,
      row.goalsAgainst,
      row.goalDifference,
      row.points,
    ]),
  );

test("S18.2: a run stores each club's place and P W D L GF GA GD Pts as Sportmonks' table sends them, for its competition and season", async () => {
  const t = freshConvex();
  await sync(t);

  const [row] = await syncs(t);
  expect(row.outcome).toMatchObject({ ok: true, standings: { received: 3, inserted: 3, updated: 0 } });
  expect(await tableHeld(t)).toEqual([
    [SCOTTISH, 2026, SM.celtic, 1, 11, 9, 1, 1, 28, 8, 20, 28],
    [SCOTTISH, 2026, SM.rangers, 2, 11, 6, 3, 2, 20, 11, 9, 21],
    [SCOTTISH, 2026, SM.hearts, 3, 11, 5, 2, 4, 15, 14, 1, 17],
  ]);
});

test("S18.2: a run again rewrites only the clubs whose row in the table changed", async () => {
  const t = freshConvex();
  await sync(t);
  const standings = sportmonksStandings();
  Object.assign(standings[2], { position: 2, points: 30 });
  Object.assign(standings[1], { position: 3 });
  await sync(t, { standings });

  const [, second] = await syncs(t);
  expect(second.outcome).toMatchObject({ ok: true, standings: { received: 3, inserted: 0, updated: 2 } });
  expect((await tableHeld(t)).map((held) => [held[2], held[3], held[11]])).toEqual([
    [SM.celtic, 1, 28],
    [SM.rangers, 3, 21],
    [SM.hearts, 2, 30],
  ]);
});

test("S18.2: a table row missing a figure, or a club sent twice, fails the run and stores no table", async () => {
  silenceConsoleError();
  const t = freshConvex();
  const missing = sportmonksStandings();
  missing[0].details = missing[0].details!.filter(({ type_id }) => type_id !== SM_STANDING.goalsAgainst);
  await sync(t, { standings: missing });
  const twice = sportmonksStandings();
  await sync(t, { standings: [...twice, twice[0]] });

  const [first, second] = await syncs(t);
  expect(first.outcome).toEqual({ ok: false, error: expect.stringContaining(`club ${SM.celtic}'s table row with no goalsAgainst`) });
  expect(second.outcome).toEqual({ ok: false, error: expect.stringContaining(`club ${SM.celtic} twice in its table`) });
  expect(await tableHeld(t)).toEqual([]);
});
