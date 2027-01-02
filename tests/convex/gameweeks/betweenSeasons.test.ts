import { beforeEach, expect, test, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { saveGameweekOf } from "../../../convex/gameweeks/saveGameweek";
import { startAfterDraft } from "../../../convex/gameweeks/scoringStart";
import { begunGameweeks } from "../../../convex/gameweekScorer/gameweekScores";
import { DAY_MS, WEEK_MS } from "../../../convex/shared/time";
import { draftStarted } from "../../support/convex/draft.harness";
import { insertRound, PL_GAMEWEEKS } from "../../support/convex/footballRows.harness";
import { freshLeague, leagueRow, type TestConvex } from "../../support/convex/leagues.harness";
import { changeRules, HELD_FIRST_RULES, rulesIn, rulesWith } from "../../support/convex/leagueRules.harness";

// A league made between seasons (#4732): last season's matches, all played, are still held when it
// is made, and next season's load later in batches. While it has no season of its own, the recorder
// files nothing from a season whose last deadline fell before the league was made, so it plays next
// season from gameweek 1. One made mid-season still has the gameweeks it missed recorded, and sits
// them out (spec/13, Gameweeks: "A league made mid-season has no head-to-head fixtures in the
// gameweeks that began before it existed").

/** Last season's gameweek 1, 15 Aug 2026, each next a week on: gameweek 38 on 1 May 2027. */
const LAST_OPENER = Date.UTC(2026, 7, 15, 14);
/** Next season's gameweek 1, 14 Aug 2027. */
const NEXT_SEASON = Date.UTC(2027, 7, 14, 14);
/** When the league is made: 5 June 2027, between the two. */
const MADE = Date.UTC(2027, 5, 5, 9);
/** Next season's matches are coded from here, so they never share a code with last season's. */
const NEXT_CODES = 1000;

const kickoffIn = (start: number, gameweek: number) => start + (gameweek - 1) * WEEK_MS;

let t: TestConvex;
let leagueId: Id<"leagues">;

/** Holds a season of one match a gameweek from `start`, its gameweek rows too. */
const holdSeason = (season: number, start: number, codes: number, gameweeks = PL_GAMEWEEKS, from = 1) =>
  t.run(async (ctx) => {
    for (let number = from; number < from + gameweeks; number += 1) {
      await insertRound(ctx, { season, number });
      await ctx.db.insert("fixtures", { fixtureId: codes + number, gameweek: number, homeClubId: 1, awayClubId: 2, kickoff: kickoffIn(start, number) });
    }
  });

/** The football sync marks last season's matches dropped, as it does once the feed stops sending them. */
const lastSeasonDropped = () =>
  t.run(async (ctx) => {
    for (const fixture of await ctx.db.query("fixtures").collect()) if (fixture.fixtureId < NEXT_CODES) await ctx.db.patch("fixtures", fixture._id, { droppedAt: Date.now() });
  });

const recordDeadlines = () => t.run((ctx) => recordPassedDeadlines(ctx));
const passedGameweeks = () => t.run(async (ctx) => (await ctx.db.query("passedDeadlines").collect()).filter((row) => row.leagueId === leagueId).map(({ gameweek }) => gameweek));
const begun = () => t.run(async (ctx) => begunGameweeks(ctx, (await ctx.db.get("leagues", leagueId))!));

/** Last season held in full and played, then a league made, recorded as the six-hourly sync would. */
async function madeBetweenSeasons(): Promise<void> {
  ({ t, leagueId } = await freshLeague({ morning: MADE, before: async (deployment) => ((t = deployment), holdSeason(2026, LAST_OPENER, 0)) }));
  await recordDeadlines();
}

beforeEach(madeBetweenSeasons);

test("a league made between seasons files none of last season's deadlines (#4732)", async () => {
  expect(await passedGameweeks()).toEqual([]);
});

test("nor while next season's matches arrive in batches beside last season's (#4732)", async () => {
  await holdSeason(2027, NEXT_SEASON, NEXT_CODES, 10);
  await recordDeadlines();
  await holdSeason(2027, NEXT_SEASON, NEXT_CODES, PL_GAMEWEEKS - 10, 11);
  await recordDeadlines();
  expect(await passedGameweeks()).toEqual([]);
});

test("once next season is held, it drafts and scores from gameweek 1: a lineup saves for it, scoring starts there and it begins (#4732)", async () => {
  await holdSeason(2027, NEXT_SEASON, NEXT_CODES);
  await recordDeadlines();
  await lastSeasonDropped();
  await recordDeadlines();

  vi.setSystemTime(NEXT_SEASON - 7 * DAY_MS);
  const save = await t.run(async (ctx) => {
    const to = await saveGameweekOf(ctx, leagueId, Date.now());
    return to.kind === "open" ? to.gameweek : to.kind;
  });
  expect(save).toBe(1);
  await draftStarted(t, leagueId, []);
  await t.run(async (ctx) => startAfterDraft(ctx, (await ctx.db.get("leagues", leagueId))!, Date.now()));
  expect((await leagueRow(t, leagueId))!.scoringStart).toBe(1);

  vi.setSystemTime(NEXT_SEASON + DAY_MS);
  await recordDeadlines();
  expect(await passedGameweeks()).toEqual([1]);
  expect(await begun()).toEqual([1]);
});

test("S03.11: a change made between seasons is in force from next season's gameweek 1, and one made once it has begun from the next deadline (#4836)", async () => {
  const { squad, waivers } = HELD_FIRST_RULES;
  const changed = rulesWith({
    format: "totalPoints",
    squad: { ...squad, size: { minimum: 11, maximum: squad.size!.maximum - 2 } },
    waivers: { ...waivers, runs: [{ day: "friday", hour: 9, minute: 0 }] },
  });
  expect(await changeRules(t, leagueId, changed)).toBe(1);

  await holdSeason(2027, NEXT_SEASON, NEXT_CODES);
  await recordDeadlines();
  await lastSeasonDropped();
  await recordDeadlines();
  expect(await rulesIn(t, leagueId, 1)).toEqual(changed);

  vi.setSystemTime(NEXT_SEASON + DAY_MS);
  await recordDeadlines();
  const later = rulesWith({ ...changed, waivers: { ...waivers, runs: [{ day: "saturday", hour: 9, minute: 0 }] } });
  expect(await changeRules(t, leagueId, later)).toBe(2);
  expect(await rulesIn(t, leagueId, 1)).toEqual(changed);
  expect(await rulesIn(t, leagueId, 2)).toEqual(later);
});

test("S03.11: a change made between seasons counts from gameweek 1 though last season left a gameweek with no matches, all of them postponed into others (#4836)", async () => {
  await t.run(async (ctx) => {
    for (const fixture of await ctx.db.query("fixtures").collect()) if (fixture.gameweek === 7) await ctx.db.patch("fixtures", fixture._id, { gameweek: 8 });
  });
  const changed = rulesWith({ waivers: { ...HELD_FIRST_RULES.waivers, runs: [{ day: "friday", hour: 9, minute: 0 }] } });
  expect(await changeRules(t, leagueId, changed)).toBe(1);
});

test("S13 Gameweeks: a league made mid-season still records the gameweeks it missed, which it sits out (#4732)", async () => {
  ({ t, leagueId } = await freshLeague({ morning: kickoffIn(LAST_OPENER, 3) + DAY_MS, before: async (deployment) => ((t = deployment), holdSeason(2026, LAST_OPENER, 0)) }));
  await recordDeadlines();
  expect((await passedGameweeks()).toSorted((a, b) => a - b)).toEqual([1, 2, 3]);
  expect(await begun()).toEqual([]);
});
