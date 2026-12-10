// The clubs switch's seeded league (#3160, #3161): the recorded season with a points deduction, a
// man's match and his deadline stars each holding FPL's club codes, every club linked, and the
// table and colours a manager reads, which the switch must leave as they were.

import { expect } from "vitest";
import { api } from "../../../convex/_generated/api";
import { syncRun } from "./footballSync.harness";
import { insertClubLinks, sportmonksIdOf } from "./footballRows.harness";
import { actingAs, ANN, freshLeague } from "./leagues.harness";
import { MADE_UP_CODES, type TestConvex } from "./test.harness";
import { recordedResults } from "../recorded/standings.payloads";

/** The table and every club's colours, as a manager reads them. */
export async function tableAndColours(t: TestConvex) {
  const ann = await actingAs(t, ANN);
  return { table: await ann.query(api.football.plStandings.ofSeason, {}), colours: await ann.query(api.football.clubKits.all, {}) };
}

/** A league on the recorded season, a points deduction, a man's match and his deadline stars, each
 *  holding FPL's club codes, and every club linked. */
export async function clubSwitchLeague() {
  const { t, leagueId, teams } = await freshLeague({ managers: [ANN] });
  await syncRun(t, recordedResults());
  const [arsenal, chelsea] = await t.run(async (ctx) => {
    const clubs = await ctx.db.query("clubs").collect();
    await insertClubLinks(ctx, clubs);
    const [one, two] = clubs.map(({ code }) => code);
    const [man] = await ctx.db.query("players").take(1);
    await ctx.db.insert("plPointsOverrides", { season: 2025, clubCode: one!, points: 1 });
    await ctx.db.insert("playerMatchStats", { playerCode: man!.code, fixtureCode: 1, clubCode: two!, started: true, played: true, arrived: { fpl: true, pl: true }, stats: {}, state: "locked" });
    await ctx.db.insert("deadlineStars", {
      leagueId,
      gameweek: 1,
      teamId: teams[0]!,
      bench: [],
      players: [
        { playerCode: man!.code, clubCode: one!, positions: [] },
        { playerCode: MADE_UP_CODES, clubCode: null, positions: [] },
      ],
    });
    return [one!, two!];
  });
  return { t, arsenal, chelsea };
}

/** Every club code in the seeded league's saved places on its Sportmonks id, and the table and
 *  colours read as `before`, each club on its id. */
export async function expectEveryClubOnSportmonksIds({ t, arsenal, chelsea }: Awaited<ReturnType<typeof clubSwitchLeague>>, before: Awaited<ReturnType<typeof tableAndColours>>) {
  const onIds = (code: number) => sportmonksIdOf({ code });
  const after = await tableAndColours(t);
  expect(after.table).toEqual({ ...before.table, rows: before.table.rows.map((row) => ({ ...row, club: { ...row.club, code: onIds(row.club.code) } })) });
  expect(after.colours).toEqual(before.colours.map((colours) => ({ ...colours, code: onIds(colours.code) })));
  const saved = await t.run(async (ctx) => ({
    clubs: (await ctx.db.query("clubs").collect()).map(({ code }) => code),
    players: (await ctx.db.query("players").collect()).map(({ clubCode }) => clubCode),
    scouting: (await ctx.db.query("scoutingPlayers").collect()).map(({ clubCode }) => clubCode),
    fixtures: (await ctx.db.query("fixtures").collect()).flatMap(({ homeClubCode, awayClubCode }) => [homeClubCode, awayClubCode]),
    override: (await ctx.db.query("plPointsOverrides").first())!.clubCode,
    match: (await ctx.db.query("playerMatchStats").first())!.clubCode,
    stars: (await ctx.db.query("deadlineStars").first())!.players!.map(({ clubCode }) => clubCode),
  }));
  const allOnIds = [...saved.clubs, ...saved.players, ...saved.scouting, ...saved.fixtures];
  expect(allOnIds.length).toBeGreaterThan(0);
  expect(allOnIds.every((code) => code > 500_000)).toBe(true);
  expect([saved.override, saved.match, saved.stars]).toEqual([onIds(arsenal), onIds(chelsea), [onIds(arsenal), null]]);
}
