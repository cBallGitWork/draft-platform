import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { previewGameweeks } from "../../../src/gameweeks/preview";
import { previewHome } from "../../../src/home/preview";
import { previewLeagueSettings } from "../../../src/leagueSettings/preview";
import { previewTactics } from "../../../src/myTeam/tactics/preview";
import { previewCompetition, previewGameweekMatches } from "../../../src/competition/preview";
import { previewGameweek, proLeague } from "../../../src/shared/preview";
import { previewSeason } from "../../../src/shared/previewDraw";
import { DEFAULT_DEADLINE_RULE } from "../../../convex/gameweeks/deadline";
import { MINUTE_MS } from "../../../convex/shared/time";

// The preview's one calendar (#4243): its gameweeks, deadlines and the draft's day, on League home's
// Calendar tab, My team, Rules, the gameweeks screen and the Premier League alike.

const { leagueId } = proLeague;
const now = Date.now();

afterEach(() => {
  vi.useRealTimers();
  vi.resetModules();
});

/** League home's Calendar's events from `day`'s month either side: a UK month's edge is an hour off UTC's in summer. */
function calendarAround(day: Date) {
  return [-1, 0, 1].flatMap((by) => {
    const month = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + by, 1));
    return previewHome.useCalendarMonth(leagueId, { year: month.getUTCFullYear(), month: month.getUTCMonth() + 1 })!;
  });
}

it("S12.24: shows the league's draft once on League home's Calendar, before its first deadline, never today mid-season (#2993)", () => {
  const firstDeadline = previewSeason.deadlineOf(1);
  const drafts = calendarAround(new Date(firstDeadline)).filter(({ kind }) => kind === "draft");

  expect(drafts).toHaveLength(1);
  expect(drafts[0]!.at).toBeLessThan(firstDeadline);
  expect(calendarAround(new Date(now)).filter(({ kind, at }) => kind === "draft" && at > firstDeadline)).toEqual([]);
});

it("S03.3, S05.20: dates each deadline 15 minutes before its gameweek's first kickoff, the next after this gameweek's last match, on every screen", () => {
  const { firstKickoffs } = previewCompetition.useGameweeks()!;
  for (const { gameweek, firstKickoff } of firstKickoffs) expect(previewSeason.deadlineOf(gameweek)).toBe(firstKickoff - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS);

  const tactics = renderHook(() => previewTactics.useTactics(leagueId, now)!).result.current;
  if (!("deadline" in tactics)) throw new Error("the preview's season is over");
  const lastKickoff = Math.max(...previewGameweekMatches(previewGameweek).map(({ kickoff }) => kickoff ?? 0));
  expect(tactics.deadline).toBeGreaterThan(lastKickoff);
  expect(previewHome.useLeagueHome(leagueId, now)!.nextDeadline).toEqual({ gameweek: tactics.gameweek, deadline: tactics.deadline });
  // The gameweeks screen and Rules list the same deadlines.
  const listed = previewGameweeks.useLeagueGameweeks(leagueId).gameweeks!.filter(({ used }) => used);
  expect(listed.map(({ gameweek, deadline }) => [gameweek, deadline])).toEqual(previewSeason.gameweeks.map((gameweek) => [gameweek, previewSeason.deadlineOf(gameweek)]));
  expect(previewLeagueSettings.useScoringStart(leagueId)!.ticked).toEqual(listed.map(({ gameweek, deadline }) => ({ gameweek, deadline })));
});

it("S04.12: has Rules and the gameweeks screen score from one gameweek, begun by the preview's own", () => {
  const { start, seasonBegun } = previewLeagueSettings.useScoringStart(leagueId)!;

  expect(previewGameweeks.useLeagueGameweeks(leagueId).scoringStart).toBe(start);
  expect(start).toBeLessThanOrEqual(previewGameweek);
  expect(seasonBegun).toBe(true);
});

it("S14.1, S14.18: has the scoring-change banner take effect at the next gameweek's deadline, at the same time on a later visit that day", async () => {
  const visitAt = async (hour: number) => {
    const day = new Date();
    day.setHours(hour, 0, 0, 0);
    vi.useFakeTimers({ now: day, toFake: ["Date"] });
    vi.resetModules();
    const { previewPatches } = await import("../../../src/patches/preview");
    const { previewSeason: season } = await import("../../../src/shared/previewDraw");
    return { banner: previewPatches.useBanner(), next: season.deadlineOf(previewGameweek + 1) };
  };
  const first = await visitAt(17);
  const later = await visitAt(21);

  expect(first.banner?.takesEffectAt).toBe(first.next);
  expect(later.banner?.takesEffectAt).toBe(first.banner?.takesEffectAt);
});
