import { beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Position } from "../../../convex/positions/positionTables";
import { ratedRoles, STARS_WINDOW } from "../../../convex/stars/stars";
import { seasonStartOf, WEEK_MS } from "../../../convex/shared/time";
import { PLAYERS_PAGE } from "../../../convex/stats/matchRecords";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, TESTS_SEASON } from "../../support/convex/footballRows.harness";
import { insertMatch, lockedRecord, SCORER, starsRows } from "../../support/convex/stars.harness";
import { everyJobRuns, freshConvex, ROWS_TO_THE_CAP, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

// Stars refreshed at a season's size (#11, starsRefresh.ts): a full page of players and a match's
// 40 players, each with a season of final matches and every outfield role, so a blow-up in time
// or reads shows here. Convex's own time limit on a deployment is unmeasured.

beforeEach(() => vi.useFakeTimers());

/** Every outfield area: a wing-back plays defence and both midfield rows, a shadow striker
 *  attacking midfield and attack. */
const EVERY_OUTFIELD_AREA: Position[] = ["WB", "SS"];
/** A match's two squads. */
const MATCH_PLAYERS = 40;

test(
  `a match's ${MATCH_PLAYERS} players, each with ${STARS_WINDOW} matches and every outfield role, are refreshed in full pages of ${PLAYERS_PAGE} and on a lock`,
  ROWS_TO_THE_CAP,
  async () => {
    const t = freshConvex(true);
    const codes = Array.from({ length: MATCH_PLAYERS }, (_, index) => 4000 + index);
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL, CHELSEA]);
      await insertPlayers(
        ctx,
        codes.map((code) => ({ playerId: code, name: `P${code}`, fullName: `P${code}`, clubId: ARSENAL.clubId, positions: EVERY_OUTFIELD_AREA })),
      );
      for (let index = 0; index < STARS_WINDOW; index += 1) {
        const fixtureId = 600 + index;
        await insertMatch(ctx, fixtureId, index);
        for (const [rank, code] of codes.entries()) {
          await ctx.db.insert("playerMatchStats", lockedRecord(code, fixtureId, { minutes: 90, goals_scored: rank % 3, assists: index % 2, won_tackle: rank % 5 }));
        }
      }
    });

    await t.mutation(internal.stars.starsRefresh.refreshAll, { cursor: null });
    await everyJobRuns(t);
    await t.mutation(internal.stars.starsRefresh.refreshMatch, { fixtureId: 600 });
    await everyJobRuns(t);

    const rows = await starsRows(t);
    expect(rows.size).toBe(MATCH_PLAYERS);
    for (const row of rows.values()) {
      expect(row.matches).toBe(STARS_WINDOW);
      expect(row.ratings).toHaveLength(ratedRoles(EVERY_OUTFIELD_AREA).length);
      expect(row.ratings.every((rating) => typeof rating.stars === "number")).toBe(true);
    }
  },
);

describe("S05.67, S20.42: which seasons' matches he is rated on", () => {
  /** SCORER's final matches in the season `ago` seasons before this one, each worth its own code. */
  const held = async (t: TestConvex, ago: number, count: number) => {
    const season = TESTS_SEASON - ago;
    await t.run(async (ctx) => {
      for (let index = 0; index < count; index += 1) {
        const code = 600 + ago * 100 + index;
        const dropped = ago > 0 && { droppedAt: seasonStartOf(TESTS_SEASON) };
        await ctx.db.insert("fixtures", { fixtureId: code, gameweek: index + 1, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff: seasonStartOf(season) + (index + 6) * WEEK_MS, ...dropped });
        await ctx.db.insert("playerMatchStats", lockedRecord(SCORER.playerId, code, { minutes: 90, goals_scored: ago }, { season }));
      }
    });
  };
  const ratedOn = async (t: TestConvex) => {
    await t.mutation(internal.stars.starsRefresh.refreshAll, { cursor: null });
    await everyJobRuns(t);
    return (await starsRows(t)).get(SCORER.playerId)?.matches;
  };
  const withScorer = async () => {
    const t = freshConvex();
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL, CHELSEA]);
      await insertPlayers(ctx, [SCORER]);
    });
    return t;
  };

  test("last season's fill in while this one is short, an earlier season's never", async () => {
    const t = await withScorer();
    await held(t, 0, 2);
    await held(t, 1, 3);
    await held(t, 2, 4);
    expect(await ratedOn(t)).toBe(5);
  });

  test("once this season fills the window, last season's are not read", async () => {
    const logged = silenceConsoleError();
    const t = await withScorer();
    await held(t, 0, STARS_WINDOW);
    // Reading it would be logged: its match isn't held.
    await t.run((ctx) => ctx.db.insert("playerMatchStats", lockedRecord(SCORER.playerId, 999, { minutes: 90 }, { season: TESTS_SEASON - 1 })));
    expect(await ratedOn(t)).toBe(STARS_WINDOW);
    expect(logged).not.toHaveBeenCalled();
  });

  test("while no match held has a kickoff, everyone keeps the stars he had", async () => {
    const t = await withScorer();
    await held(t, 0, 3);
    expect(await ratedOn(t)).toBe(3);
    await t.run(async (ctx) => {
      for (const fixture of await ctx.db.query("fixtures").collect()) await ctx.db.patch("fixtures", fixture._id, { droppedAt: 1 });
    });
    expect(await ratedOn(t)).toBe(3);
  });
});
