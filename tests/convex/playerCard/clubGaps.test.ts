import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { DAY_MS, WEEK_MS } from "../../../convex/shared/time";
import { actingAs, ANN, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { GOAL_AND_ASSIST } from "../../support/convex/scoring.example";
import { holdExampleScoring } from "../../support/convex/siteScoring.harness";
import { ARSENAL, CHELSEA, COVENTRY, completeRecord, insertClubs, insertDroppedPlayer, insertPlayers, SAKA } from "../../support/convex/footballRows.harness";

// The game log keeps a row for each gameweek his club had no match in (spec/12, The player card:
// "A postponed or blank gameweek keeps its row, saying so"; #4164).

const SEASON = 2026;
const FIRST_KICKOFF = Date.parse("2026-08-22T14:00:00Z");
const NOW = FIRST_KICKOFF + 5 * WEEK_MS;
const kickoffIn = (gameweek: number) => FIRST_KICKOFF + (gameweek - 1) * WEEK_MS;
const match = (code: number, round: number, gameweek: number | null, home: number, away: number, kickoff: number | null) => ({ fixtureId: code, round, gameweek, homeClubId: home, awayClubId: away, kickoff });

/** Played in gameweek 1, his record held. */
const ARS_COV = match(1, 1, 1, ARSENAL.clubId, COVENTRY.clubId, kickoffIn(1));
/** Round 2's, postponed and dated again into gameweek 4. */
const MOVED = match(2, 2, 4, CHELSEA.clubId, ARSENAL.clubId, kickoffIn(4));
/** Gameweek 3, which Arsenal sits out. */
const COV_CHE = match(3, 3, 3, COVENTRY.clubId, CHELSEA.clubId, kickoffIn(3));
/** Round 5's, postponed and waiting for a new date. */
const WAITING = match(4, 5, null, ARSENAL.clubId, CHELSEA.clubId, null);
/** Gameweek 2's and 5's other matches, so each has begun. */
const OTHERS = [match(5, 2, 2, COVENTRY.clubId, CHELSEA.clubId, kickoffIn(2)), match(6, 5, 5, COVENTRY.clubId, CHELSEA.clubId, kickoffIn(5))];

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
    await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, ARS_COV.fixtureId, GOAL_AND_ASSIST));
  });
});

const card = async () => (await (await actingAs(t, ANN)).query(api.playerCard.playerCard.card, { leagueId, playerId: SAKA.playerId, now: NOW }))!;

test("a match dated again into a later gameweek keeps its row as postponed in its own, and one waiting for a date sits in its round (spec/12; #4164)", async () => {
  const { postponed } = await card();
  expect(postponed).toEqual([
    { fixtureId: WAITING.fixtureId, gameweek: 5, kickoff: null, home: ARSENAL, away: CHELSEA },
    { fixtureId: MOVED.fixtureId, gameweek: 2, kickoff: MOVED.kickoff, home: CHELSEA, away: ARSENAL },
  ]);
});

test("a gameweek under way or over in which his club had no match keeps a row saying so; one his club played in without him doesn't (spec/12; #4164)", async () => {
  // Gameweek 4 holds Arsenal's match moved into it, which he has no record in.
  expect((await card()).noMatch).toEqual([3]);
});

test("a match moved to a later gameweek he played in keeps its postponed row in its own and is his match in the new one (spec/12; #4164)", async () => {
  await t.run(async (ctx) => {
    await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, MOVED.fixtureId, GOAL_AND_ASSIST));
  });
  const { postponed, matches, noMatch } = await card();
  expect(postponed.map(({ fixtureId, gameweek }) => ({ fixtureId, gameweek }))).toEqual([
    { fixtureId: WAITING.fixtureId, gameweek: 5 },
    { fixtureId: MOVED.fixtureId, gameweek: 2 },
  ]);
  expect(matches.map(({ fixtureId, gameweek }) => ({ fixtureId, gameweek }))).toEqual([
    { fixtureId: MOVED.fixtureId, gameweek: 4 },
    { fixtureId: ARS_COV.fixtureId, gameweek: 1 },
  ]);
  expect(noMatch).toEqual([3]);
});

test("S12.3: next season's matches under the same gameweek numbers leave a finished league's postponed and no-match rows as they were (#4393)", async () => {
  // Round 5's match is played before the season ends, in gameweek 6.
  await t.run(async (ctx) => {
    const waiting = (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", WAITING.fixtureId)).unique())!;
    await ctx.db.patch("fixtures", waiting._id, { gameweek: 6, kickoff: kickoffIn(6) });
    await ctx.db.insert("passedDeadlines", { leagueId, gameweek: 1, deadline: FIRST_KICKOFF - DAY_MS, recordedAt: FIRST_KICKOFF - DAY_MS });
  });
  const before = await card();
  expect(before.postponed.map(({ fixtureId, gameweek }) => ({ fixtureId, gameweek }))).toEqual([
    { fixtureId: WAITING.fixtureId, gameweek: 5 },
    { fixtureId: MOVED.fixtureId, gameweek: 2 },
  ]);

  // The feed moves on to next season: this season's matches marked dropped, next season's held under
  // the same numbers, Arsenal sitting out gameweek 1, round 2's match waiting for a date and
  // Arsenal playing in gameweek 3.
  const nextIn = (gameweek: number) => kickoffIn(gameweek) + 52 * WEEK_MS;
  await t.run(async (ctx) => {
    for (const fixture of await ctx.db.query("fixtures").collect()) await ctx.db.patch("fixtures", fixture._id, { droppedAt: nextIn(1) - WEEK_MS });
    for (const each of [
      match(101, 1, 1, COVENTRY.clubId, CHELSEA.clubId, nextIn(1)),
      match(102, 2, null, ARSENAL.clubId, COVENTRY.clubId, null),
      match(103, 3, 3, ARSENAL.clubId, CHELSEA.clubId, nextIn(3)),
    ])
      await ctx.db.insert("fixtures", each);
    for (let gameweek = 1; gameweek <= 3; gameweek += 1)
      await ctx.db.insert("gameweekStarts", { season: SEASON + 1, gameweek, firstKickoff: nextIn(gameweek), recordedAt: nextIn(gameweek) + DAY_MS });
  });
  const after = await card();
  expect({ postponed: after.postponed, noMatch: after.noMatch }).toEqual({ postponed: before.postponed, noMatch: before.noMatch });
});

// A man who moves from Chelsea to Arsenal after gameweek 6 (spec/14 `S14.20`: each past match holds
// the club he was at that day; #4407). In gameweek 7 Chelsea's match waits for a date and Arsenal
// sit out; in gameweek 9 Arsenal sit out while Chelsea play.
const MOVER = { playerId: 2001, name: "Mover", fullName: "Moved Man", clubId: ARSENAL.clubId };
const CHE_COV = match(11, 6, 6, CHELSEA.clubId, COVENTRY.clubId, kickoffIn(6));
const CHELSEA_WAITING = match(12, 7, null, CHELSEA.clubId, COVENTRY.clubId, null);
const ARS_COV_8 = match(13, 8, 8, ARSENAL.clubId, COVENTRY.clubId, kickoffIn(8));
const CHE_COV_9 = match(14, 9, 9, CHELSEA.clubId, COVENTRY.clubId, kickoffIn(9));

const moverCard = async () =>
  (await (await actingAs(t, ANN)).query(api.playerCard.playerCard.card, { leagueId, playerId: MOVER.playerId, now: kickoffIn(10) }))!;

/** Gameweeks 6 to 9 begun and his Chelsea record in gameweek 6; `left`, his row dropped since. */
async function holdTheMove({ left }: { left: boolean }) {
  await t.run(async (ctx) => {
    for (const each of [CHE_COV, CHELSEA_WAITING, ARS_COV_8, CHE_COV_9]) await ctx.db.insert("fixtures", each);
    for (let gameweek = 6; gameweek <= 9; gameweek += 1)
      await ctx.db.insert("gameweekStarts", { season: SEASON, gameweek, firstKickoff: kickoffIn(gameweek), recordedAt: kickoffIn(gameweek) + DAY_MS });
    if (left) await insertDroppedPlayer(ctx, { ...MOVER, clubId: CHELSEA.clubId }, kickoffIn(7));
    else await insertPlayers(ctx, [{ ...MOVER, positions: ["W"] }]);
    await ctx.db.insert("playerMatchStats", { ...completeRecord(MOVER.playerId, CHE_COV.fixtureId, GOAL_AND_ASSIST), clubId: CHELSEA.clubId });
  });
}

/** The mover's row held at Arsenal since `clubSince`, and, where the sync saw him come to the league, since `arrivedAt`. */
const moverSince = (clubSince: number, arrivedAt?: number) =>
  t.run(async (ctx) => {
    const mover = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", MOVER.playerId)).unique())!;
    await ctx.db.patch("players", mover._id, { clubSince, arrivedAt });
  });

/** His Arsenal record in gameweek 8, after the move. */
const playsForArsenal = () =>
  t.run(async (ctx) => {
    await ctx.db.insert("playerMatchStats", { ...completeRecord(MOVER.playerId, ARS_COV_8.fixtureId, GOAL_AND_ASSIST), clubId: ARSENAL.clubId });
  });

test("S14.20: a man who moves keeps his old club's weeks, from the season's start, no row for his new club's weeks before the move, and its blank weeks after it (#4407, #4806)", async () => {
  await holdTheMove({ left: false });
  await playsForArsenal();
  // The sync first held him at Arsenal the day before gameweek 8, a move it dated; it never saw him arrive (#4806).
  await moverSince(kickoffIn(8) - DAY_MS);
  const { postponed, noMatch } = await moverCard();
  // Chelsea's postponed and blank weeks before his first record, in gameweeks 1 to 5, are his.
  expect(postponed.map(({ fixtureId, gameweek }) => ({ fixtureId, gameweek }))).toEqual([
    { fixtureId: CHELSEA_WAITING.fixtureId, gameweek: 7 },
    { fixtureId: WAITING.fixtureId, gameweek: 5 },
    { fixtureId: MOVED.fixtureId, gameweek: 2 },
  ]);
  expect(noMatch).toEqual([9, 1]);
});

test("S14.20: a man who came to the league mid-season and then moves still has no row from before he came (#4806)", async () => {
  await holdTheMove({ left: false });
  await playsForArsenal();
  // The sync saw him come to Chelsea the day before gameweek 6, and first held him at Arsenal the day before gameweek 8.
  await moverSince(kickoffIn(8) - DAY_MS, kickoffIn(6) - DAY_MS);
  const { postponed, noMatch } = await moverCard();
  expect(postponed.map(({ fixtureId, gameweek }) => ({ fixtureId, gameweek }))).toEqual([{ fixtureId: CHELSEA_WAITING.fixtureId, gameweek: 7 }]);
  expect(noMatch).toEqual([9]);
});

test("S14.20: a man who has left the league has no row for his last club's weeks after his last match (#4407)", async () => {
  await holdTheMove({ left: true });
  const { postponed, noMatch } = await moverCard();
  // Chelsea's weeks before gameweek 6, his only match, are his (#4638); none after it.
  expect({ postponed: postponed.map(({ gameweek }) => gameweek), noMatch }).toEqual({ postponed: [5, 2], noMatch: [1] });
});

/** The day before gameweek 7 began, when the sync first held him at Arsenal (#4503). */
const MOVED_TO_ARSENAL = kickoffIn(7) - DAY_MS;

test("S12.3: a man with only Chelsea records who is now at Arsenal gets Arsenal's blank weeks after the move, not Chelsea's (#4503)", async () => {
  await holdTheMove({ left: false });
  await moverSince(MOVED_TO_ARSENAL);
  const { postponed, noMatch } = await moverCard();
  // Chelsea's match waiting for a date in round 7 is no longer his week; Arsenal sit out 7 and 9.
  // Chelsea's weeks before gameweek 6, his first record, are his: the sync never saw him arrive (#4806).
  expect({ postponed: postponed.map(({ gameweek }) => gameweek), noMatch }).toEqual({ postponed: [5, 2], noMatch: [9, 7, 1] });
});

const HURT = { playerId: 2002, name: "Hurt", fullName: "Hurt Man", clubId: ARSENAL.clubId };
const hurtCard = async () => (await (await actingAs(t, ANN)).query(api.playerCard.playerCard.card, { leagueId, playerId: HURT.playerId, now: NOW }))!;

test("S12.3: a man at Arsenal since August with no record yet keeps Arsenal's blank and postponed weeks (#4503)", async () => {
  await t.run((ctx) => insertPlayers(ctx, [{ ...HURT, positions: ["CB"] }]));
  const { postponed, noMatch } = await hurtCard();
  expect(postponed.map(({ fixtureId, gameweek }) => ({ fixtureId, gameweek }))).toEqual([
    { fixtureId: WAITING.fixtureId, gameweek: 5 },
    { fixtureId: MOVED.fixtureId, gameweek: 2 },
  ]);
  expect(noMatch).toEqual([3]);
});

test("S12.3: a man hurt since August keeps the same blank and postponed weeks once he has a record in a later gameweek (#4638)", async () => {
  await t.run((ctx) => insertPlayers(ctx, [{ ...HURT, positions: ["CB"] }]));
  const before = await hurtCard();
  // An unused sub in gameweek 4's match.
  await t.run(async (ctx) => {
    await ctx.db.insert("playerMatchStats", { ...completeRecord(HURT.playerId, MOVED.fixtureId, GOAL_AND_ASSIST), clubId: ARSENAL.clubId });
  });
  const after = await hurtCard();
  expect({ postponed: after.postponed, noMatch: after.noMatch }).toEqual({ postponed: before.postponed, noMatch: before.noMatch });
  expect(after.noMatch).toEqual([3]);
});

test("S12.3: a man the sync first held at Arsenal mid-season, with no record, has no row from before he came (#4638)", async () => {
  await t.run((ctx) => insertPlayers(ctx, [{ ...HURT, positions: ["CB"], clubSince: kickoffIn(3) - DAY_MS, arrivedAt: kickoffIn(3) - DAY_MS }]));
  const { postponed, noMatch } = await hurtCard();
  // Round 2's postponed match is before he came; Arsenal's gameweek 3 and round 5 are after.
  expect(postponed.map(({ fixtureId, gameweek }) => ({ fixtureId, gameweek }))).toEqual([{ fixtureId: WAITING.fixtureId, gameweek: 5 }]);
  expect(noMatch).toEqual([3]);
});

test("S12.3: a man the sync never saw arrive keeps his first record's club's blank and postponed weeks from the season's start (#4638)", async () => {
  await holdTheMove({ left: false });
  const { postponed, noMatch } = await moverCard();
  // Chelsea's weeks before his first record in gameweek 6, and after it, as he is theirs until he plays for Arsenal.
  expect(postponed.map(({ fixtureId, gameweek }) => ({ fixtureId, gameweek }))).toEqual([
    { fixtureId: CHELSEA_WAITING.fixtureId, gameweek: 7 },
    { fixtureId: WAITING.fixtureId, gameweek: 5 },
    { fixtureId: MOVED.fixtureId, gameweek: 2 },
  ]);
  expect(noMatch).toEqual([8, 1]);
});

test.each([
  ["a man the sync never dated, his first record in gameweek 6 (#4806)", false],
  ["a man dated at Arsenal mid-season (#4638)", true],
])("S12.3: a summer move once next season's matches are in leaves a finished league's rows as they were, for %s", async (_name, dated) => {
  await holdTheMove({ left: false });
  await playsForArsenal();
  await t.run(async (ctx) => {
    await ctx.db.insert("passedDeadlines", { leagueId, gameweek: 1, deadline: FIRST_KICKOFF - DAY_MS, recordedAt: FIRST_KICKOFF - DAY_MS });
  });
  if (dated) await moverSince(kickoffIn(8) - DAY_MS);
  const nextIn = (gameweek: number) => kickoffIn(gameweek) + 52 * WEEK_MS;
  await t.run(async (ctx) => {
    for (const fixture of await ctx.db.query("fixtures").collect()) await ctx.db.patch("fixtures", fixture._id, { droppedAt: nextIn(1) - 2 * WEEK_MS });
    await ctx.db.insert("fixtures", match(101, 1, 1, COVENTRY.clubId, CHELSEA.clubId, nextIn(1)));
  });
  const before = await moverCard();
  // He joins Coventry before next season's first match, and the sync dates it.
  await t.run(async (ctx) => {
    const mover = (await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", MOVER.playerId)).unique())!;
    await ctx.db.patch("players", mover._id, { clubId: COVENTRY.clubId, clubSince: nextIn(1) - WEEK_MS });
  });
  const after = await moverCard();
  expect({ postponed: after.postponed, noMatch: after.noMatch }).toEqual({ postponed: before.postponed, noMatch: before.noMatch });
});
