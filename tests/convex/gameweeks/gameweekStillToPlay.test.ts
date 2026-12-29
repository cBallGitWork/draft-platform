import { expect, test } from "vitest";
import { gameweekStillToPlay, heldGameweeksSeason } from "../../../convex/gameweeks/seasonGameweeks";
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

/** Gameweeks 1 to 10 played and final, then `gameweek`'s one match called off before it began. */
async function calledOff(gameweek: number): Promise<TestConvex> {
  const t = freshConvex();
  await holdGameweeks(t, { next: STILL_TO_PLAY });
  await t.run(async (ctx) => {
    const match = await ctx.db
      .query("fixtures")
      .withIndex("by_code", (q) => q.eq("code", gameweek))
      .unique();
    await ctx.db.patch("fixtures", match!._id, { gameweek: null, kickoff: null });
    const season = (await heldGameweeksSeason(ctx))!;
    const start = await ctx.db
      .query("gameweekStarts")
      .withIndex("by_season_and_gameweek", (q) => q.eq("season", season).eq("gameweek", gameweek))
      .unique();
    if (start !== null) await ctx.db.delete("gameweekStarts", start._id);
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
