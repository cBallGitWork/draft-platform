import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { keepGameweekKickoffs } from "../../../convex/gameweeks/gameweekKickoffs";
import { gameweekStillToPlay, heldGameweeksSeason } from "../../../convex/gameweeks/seasonGameweeks";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { clubsPlayingNext } from "../../../convex/shared/playerAvailability";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { freshConvex, type TestConvex } from "../../support/convex/test.harness";

// The gameweek a no game mark is for (S05.57; Craig, 24 Dec 2026, on #2669: "always for the next
// gameweek still to play"), when every match of a gameweek was called off before its deadline: it
// has no dated match, so it never begins nor goes final (#4425). holdGameweeks gives each gameweek
// one match, coded with its number, between clubs 1 and 2; gameweeks 1 to 10 are played and final.

const POSTPONED = 9;
const STILL_TO_PLAY = 11;
const PLAYING_CLUBS = [1, 2];

// Early October, so holdGameweeks' 38 weekly gameweeks, gameweek 11 a week on, all fall in one
// season by their kickoffs, as a real season's do.
beforeEach(() => vi.setSystemTime(Date.UTC(2026, 9, 8, 12)));
afterEach(() => vi.useRealTimers());

/** Gameweeks 1 to 10 played and final, then `gameweek`'s one match called off before it began, or,
 *  with `startKept`, after a read had recorded it as begun: its start row stays, with no final moment. */
async function calledOff(gameweek: number, { startKept = false } = {}): Promise<TestConvex> {
  const t = freshConvex();
  await holdGameweeks(t, { next: STILL_TO_PLAY });
  await t.run(async (ctx) => {
    const match = await ctx.db
      .query("fixtures")
      .withIndex("by_fixtureId", (q) => q.eq("fixtureId", gameweek))
      .unique();
    await ctx.db.patch("fixtures", match!._id, { gameweek: null, kickoff: null });
    const season = (await heldGameweeksSeason(ctx))!;
    const start = await ctx.db
      .query("gameweekStarts")
      .withIndex("by_season_and_gameweek", (q) => q.eq("season", season).eq("gameweek", gameweek))
      .unique();
    if (start === null) return;
    if (startKept) await ctx.db.patch("gameweekStarts", start._id, { finalAt: undefined });
    else await ctx.db.delete("gameweekStarts", start._id);
  });
  return t;
}

test("S05.57: a gameweek called off whole behind a played one is passed over, so the marks are for the next to play", async () => {
  const t = await calledOff(POSTPONED);

  expect(await t.run((ctx) => gameweekStillToPlay(ctx))).toBe(STILL_TO_PLAY);
  // The men of the clubs playing in gameweek 11 read no game no longer; a club with a blank there still does.
  expect(await t.run(async (ctx) => [...(await clubsPlayingNext(ctx))!].toSorted())).toEqual(PLAYING_CLUBS);
});

test("S05.57: a gameweek called off whole with none begun after it is still the one to play", async () => {
  const t = await calledOff(STILL_TO_PLAY);

  expect(await t.run((ctx) => gameweekStillToPlay(ctx))).toBe(STILL_TO_PLAY);
  expect(await t.run(async (ctx) => [...(await clubsPlayingNext(ctx))!])).toEqual([]);
});

test("S05.57: a gameweek called off whole after its start was recorded is passed over once a later one has begun (#4587)", async () => {
  const t = await calledOff(POSTPONED, { startKept: true });

  expect(await t.run((ctx) => gameweekStillToPlay(ctx))).toBe(STILL_TO_PLAY);
  expect(await t.run(async (ctx) => [...(await clubsPlayingNext(ctx))!].toSorted())).toEqual(PLAYING_CLUBS);
});

test("S05.57: a begun gameweek with a match still to finish is still the one to play", async () => {
  const t = freshConvex();
  await holdGameweeks(t, { next: STILL_TO_PLAY });
  await t.run(async (ctx) => {
    const season = (await heldGameweeksSeason(ctx))!;
    const start = await ctx.db
      .query("gameweekStarts")
      .withIndex("by_season_and_gameweek", (q) => q.eq("season", season).eq("gameweek", POSTPONED))
      .unique();
    await ctx.db.patch("gameweekStarts", start!._id, { finalAt: undefined });
  });

  expect(await t.run((ctx) => gameweekStillToPlay(ctx))).toBe(POSTPONED);
});

test("S05.57: the latest begun gameweek, called off whole after its start was recorded, is still the one to play", async () => {
  const lastBegun = STILL_TO_PLAY - 1;
  const t = await calledOff(lastBegun, { startKept: true });

  expect(await t.run((ctx) => gameweekStillToPlay(ctx))).toBe(lastBegun);
});

test("S05.57: last season's match of the same gameweek number doesn't keep a called-off gameweek to play", async () => {
  const t = await calledOff(POSTPONED, { startKept: true });
  await t.run(async (ctx) => {
    await keepGameweekKickoffs(ctx, []);
    const season = (await heldGameweeksSeason(ctx))!;
    const lastSeasonKickoff = Date.UTC(season - 1, 9, 1);
    await ctx.db.insert("gameweekKickoffs", {
      competition: PREMIER_LEAGUE,
      gameweek: POSTPONED,
      season: season - 1,
      firstKickoff: lastSeasonKickoff,
      lastKickoff: lastSeasonKickoff,
    });
  });

  expect(await t.run((ctx) => gameweekStillToPlay(ctx))).toBe(STILL_TO_PLAY);
});
