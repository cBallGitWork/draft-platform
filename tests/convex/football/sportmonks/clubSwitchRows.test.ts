// The clubs switch's list of every saved place holding a club code, the rewrite of a row onto
// Sportmonks' ids, and the clubs saved data holds with no link (#3160): clubs move onto Sportmonks'
// ids with the players (S20.34), and the switch waits for every link (S20.35). The players' list:
// playerSwitchRows.test.ts.

import { expect, test } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import { CLUB_CODE_PLACES, rowOnSportmonksClubIds, type ClubCodeTable } from "../../../../convex/football/sportmonks/clubSwitchRows";
import { syncRun } from "../../../support/convex/footballSync.harness";
import { insertClubLinks, sportmonksIdOf } from "../../../support/convex/footballRows.harness";
import { actingAs, ANN, freshLeague } from "../../../support/convex/leagues.harness";
import { MADE_UP_CODES, SLOW_TEST, type TestConvex } from "../../../support/convex/test.harness";
import { recordedResults } from "../../../support/recorded/standings.payloads";

const clubSwitch = internal.football.sportmonks.clubSwitchRows;

/** The table and every club's colours, as a manager reads them. */
async function tableAndColours(t: TestConvex) {
  const ann = await actingAs(t, ANN);
  return { table: await ann.query(api.football.plStandings.ofSeason, {}), colours: await ann.query(api.football.clubKits.all, {}) };
}

/** A league on the recorded season, a points deduction, a man's match and his deadline stars, each
 *  holding FPL's club codes, and every club linked. */
async function seededLeague() {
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

/** Every row of every listed place rewritten onto Sportmonks' club ids, as the switch will. */
async function rewriteEveryPlace(t: TestConvex) {
  await t.run(async (ctx) => {
    const links = await ctx.db.query("sportmonksFplLinks").collect();
    const ids = new Map(links.flatMap(({ kind, code, fplCode }) => (kind === "club" && fplCode !== null ? [[fplCode, code] as const] : [])));
    for (const table of Object.keys(CLUB_CODE_PLACES) as ClubCodeTable[]) {
      for (const { _id, _creationTime, ...row } of await ctx.db.query(table).collect()) await ctx.db.replace(_id, rowOnSportmonksClubIds(table, row, ids) as never);
    }
  });
}

test("S20.34: every listed place moves onto Sportmonks' club ids, with the colours and the Premier League table as they were", SLOW_TEST, async () => {
  const { t, arsenal, chelsea } = await seededLeague();
  const before = await tableAndColours(t);
  expect([before.table.rows.length, before.colours.length]).toEqual([20, 20]);

  await rewriteEveryPlace(t);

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
});

test("S20.35: a club code with no Sportmonks link stops the rewrite rather than passing through", () => {
  expect(() => rowOnSportmonksClubIds("fixtures", { code: 1, homeClubCode: 3, awayClubCode: 8 }, new Map([[3, 9003]]))).toThrow(
    "FPL club code 8 in fixtures has no Sportmonks link",
  );
});

test("S20.35: the unlinked clubs list a club saved data holds with no link, and never a linked one", SLOW_TEST, async () => {
  const { t, arsenal } = await seededLeague();
  await t.run(async (ctx) => {
    const link = await ctx.db
      .query("sportmonksFplLinks")
      .withIndex("by_kind_and_fplCode", (q) => q.eq("kind", "club").eq("fplCode", arsenal))
      .unique();
    await ctx.db.delete(link!._id);
    await ctx.db.insert("clubColours", { code: MADE_UP_CODES, primary: "#000000", secondary: "#ffffff", pattern: "plain" });
  });

  const unlinked = await t.query(clubSwitch.unlinkedClubs, {});

  const name = await t.run(async (ctx) => (await ctx.db.query("clubs").withIndex("by_code", (q) => q.eq("code", arsenal)).unique())!.name);
  expect(unlinked).toEqual([
    { fplCode: arsenal, name },
    { fplCode: MADE_UP_CODES, name: null },
  ]);
});
