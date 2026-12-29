import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { DAY_MS, WEEK_MS } from "../../../convex/shared/time";
import { actingAs, ANN, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { GOAL_AND_ASSIST } from "../../support/convex/scoring.example";
import { holdExampleScoring } from "../../support/convex/siteScoring.harness";
import { ARSENAL, CHELSEA, COVENTRY, completeRecord, insertClubs, insertPlayers, SAKA } from "../../support/convex/footballRows.harness";

// The game log keeps a row for each gameweek his club had no match in (spec/12, The player card:
// "A postponed or blank gameweek keeps its row, saying so"; #4164).

const SEASON = 2026;
const FIRST_KICKOFF = Date.parse("2026-08-22T14:00:00Z");
const NOW = FIRST_KICKOFF + 5 * WEEK_MS;
const kickoffIn = (gameweek: number) => FIRST_KICKOFF + (gameweek - 1) * WEEK_MS;
const match = (code: number, round: number, gameweek: number | null, home: number, away: number, kickoff: number | null) => ({ code, round, gameweek, homeClubCode: home, awayClubCode: away, kickoff });

/** Played in gameweek 1, his record held. */
const ARS_COV = match(1, 1, 1, ARSENAL.code, COVENTRY.code, kickoffIn(1));
/** Round 2's, postponed and dated again into gameweek 4. */
const MOVED = match(2, 2, 4, CHELSEA.code, ARSENAL.code, kickoffIn(4));
/** Gameweek 3, which Arsenal sits out. */
const COV_CHE = match(3, 3, 3, COVENTRY.code, CHELSEA.code, kickoffIn(3));
/** Round 5's, postponed and waiting for a new date. */
const WAITING = match(4, 5, null, ARSENAL.code, CHELSEA.code, null);
/** Gameweek 2's and 5's other matches, so each has begun. */
const OTHERS = [match(5, 2, 2, COVENTRY.code, CHELSEA.code, kickoffIn(2)), match(6, 5, 5, COVENTRY.code, CHELSEA.code, kickoffIn(5))];

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA, COVENTRY]);
    await insertPlayers(ctx, [SAKA]);
    for (const each of [ARS_COV, MOVED, COV_CHE, WAITING, ...OTHERS]) await ctx.db.insert("fixtures", each);
    for (let gameweek = 1; gameweek <= 5; gameweek += 1) await ctx.db.insert("gameweekStarts", { season: SEASON, gameweek, firstKickoff: kickoffIn(gameweek), recordedAt: kickoffIn(gameweek) + DAY_MS });
    await holdExampleScoring(ctx);
    await ctx.db.insert("playerMatchStats", completeRecord(SAKA.code, ARS_COV.code, GOAL_AND_ASSIST));
  });
});

const card = async () => (await (await actingAs(t, ANN)).query(api.playerCard.playerCard.card, { leagueId, playerCode: SAKA.code, now: NOW }))!;

test("a match dated again into a later gameweek keeps its row as postponed in its own, and one waiting for a date sits in its round (spec/12; #4164)", async () => {
  const { postponed } = await card();
  expect(postponed).toEqual([
    { fixtureCode: WAITING.code, gameweek: 5, kickoff: null, home: ARSENAL, away: CHELSEA },
    { fixtureCode: MOVED.code, gameweek: 2, kickoff: MOVED.kickoff, home: CHELSEA, away: ARSENAL },
  ]);
});

test("a gameweek under way or over in which his club had no match keeps a row saying so; one his club played in without him doesn't (spec/12; #4164)", async () => {
  // Gameweek 4 holds Arsenal's match moved into it, which he has no record in.
  expect((await card()).noMatch).toEqual([3]);
});

test("a match moved to a later gameweek he played in keeps its postponed row in its own and is his match in the new one (spec/12; #4164)", async () => {
  await t.run(async (ctx) => {
    await ctx.db.insert("playerMatchStats", completeRecord(SAKA.code, MOVED.code, GOAL_AND_ASSIST));
  });
  const { postponed, matches, noMatch } = await card();
  expect(postponed.map(({ fixtureCode, gameweek }) => ({ fixtureCode, gameweek }))).toEqual([
    { fixtureCode: WAITING.code, gameweek: 5 },
    { fixtureCode: MOVED.code, gameweek: 2 },
  ]);
  expect(matches.map(({ fixtureCode, gameweek }) => ({ fixtureCode, gameweek }))).toEqual([
    { fixtureCode: MOVED.code, gameweek: 4 },
    { fixtureCode: ARS_COV.code, gameweek: 1 },
  ]);
  expect(noMatch).toEqual([3]);
});

test("S12.3: next season's matches under the same gameweek numbers leave a finished league's postponed and no-match rows as they were (#4393)", async () => {
  // Round 5's match is played before the season ends, in gameweek 6.
  await t.run(async (ctx) => {
    const waiting = (await ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", WAITING.code)).unique())!;
    await ctx.db.patch("fixtures", waiting._id, { gameweek: 6, kickoff: kickoffIn(6) });
    await ctx.db.insert("passedDeadlines", { leagueId, gameweek: 1, deadline: FIRST_KICKOFF - DAY_MS, recordedAt: FIRST_KICKOFF - DAY_MS });
  });
  const before = await card();
  expect(before.postponed.map(({ fixtureCode, gameweek }) => ({ fixtureCode, gameweek }))).toEqual([
    { fixtureCode: WAITING.code, gameweek: 5 },
    { fixtureCode: MOVED.code, gameweek: 2 },
  ]);

  // The feed moves on to next season: this season's matches marked dropped, next season's held under
  // the same numbers, Arsenal sitting out gameweek 1, round 2's match waiting for a date and
  // Arsenal playing in gameweek 3.
  const nextIn = (gameweek: number) => kickoffIn(gameweek) + 52 * WEEK_MS;
  await t.run(async (ctx) => {
    for (const fixture of await ctx.db.query("fixtures").collect()) await ctx.db.patch("fixtures", fixture._id, { droppedAt: nextIn(1) - WEEK_MS });
    for (const each of [
      match(101, 1, 1, COVENTRY.code, CHELSEA.code, nextIn(1)),
      match(102, 2, null, ARSENAL.code, COVENTRY.code, null),
      match(103, 3, 3, ARSENAL.code, CHELSEA.code, nextIn(3)),
    ])
      await ctx.db.insert("fixtures", each);
    for (let gameweek = 1; gameweek <= 3; gameweek += 1)
      await ctx.db.insert("gameweekStarts", { season: SEASON + 1, gameweek, firstKickoff: nextIn(gameweek), recordedAt: nextIn(gameweek) + DAY_MS });
  });
  const after = await card();
  expect({ postponed: after.postponed, noMatch: after.noMatch }).toEqual({ postponed: before.postponed, noMatch: before.noMatch });
});
