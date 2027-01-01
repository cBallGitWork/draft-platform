// League home's Calendar tab in the preview (src/home/preview.ts): the preview season's deadlines,
// its league's draft and the first rules' waiver runs. Made up.

import { firstRunFrom, ukMonthStart } from "../../convex/waivers/waiverTimes";
import { previewWaiverRuns } from "../myTeam/claims/preview";
import { previewLeagueDraftAt, previewSeason } from "../shared/previewDraw";
import type { CalendarEvent, CalendarMonth } from "./seam";

/** The Calendar's month: each used gameweek's deadline, the league's draft before its season
 *  (#2993) and the first rules' waiver runs. */
export function previewCalendarMonth({ year, month }: CalendarMonth): CalendarEvent[] {
  const [from, to] = [ukMonthStart(year, month), ukMonthStart(year, month + 1)];
  const deadlines = previewSeason.gameweeks.map((gameweek) => ({ kind: "deadline" as const, at: previewSeason.deadlineOf(gameweek), gameweek }));
  const draft = { kind: "draft" as const, at: previewLeagueDraftAt };
  const runs: CalendarEvent[] = [];
  for (let at = firstRunFrom(previewWaiverRuns, from); at !== null && at < to; at = firstRunFrom(previewWaiverRuns, at + 1)) runs.push({ kind: "waiverRun", at });
  return [...[...deadlines, draft].filter(({ at }) => at >= from && at < to), ...runs].sort((one, other) => one.at - other.at);
}
