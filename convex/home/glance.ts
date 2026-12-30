import type { Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { nextDeadline, type LeagueDeadlines } from "../gameweeks/deadline";
import type { shownLetter } from "../schema";

// What league home picks out of the league's table (spec/12, League home: "the glance"); which is
// this gameweek is nextGameweek.ts's `thisGameweekOf`. Pure, so the preview and the tests pick the
// same way. Which gameweek a squad move was for is here too, for Overview's News and the News tab.
// Each number is Craig's, from the grill of 25 Oct 2026.

/** A table of up to this many teams is shown whole on league home. */
export const WHOLE_TABLE_MOST = 10;
/** Past WHOLE_TABLE_MOST, league home shows this many from the top, and the manager's own row. */
export const TOP_ROWS = 5;
/** How many of the league's latest claims, drops and trades league home lists. */
export const TICKER_MOST = 5;

/** The table's rows league home shows, each with its place in the whole table: every row up to
 *  WHOLE_TABLE_MOST teams; past it, the top TOP_ROWS and the row of `mine`, the manager's team. */
export function shownRows<Row extends { teamId: string }>(table: readonly Row[], mine: string | null): (Row & { position: number })[] {
  const placed = table.map((row, index) => ({ ...row, position: index + 1 }));
  if (placed.length <= WHOLE_TABLE_MOST) return placed;
  return placed.filter((row) => row.position <= TOP_ROWS || row.teamId === mine);
}

/** The gameweek a move made at a time was for: the one whose deadline was next to come, so one made
 *  after GW8's deadline is GW9's (S12.51; docs/design/approved/home/1440.png), ticked or not, as an
 *  unticked gameweek's deadline still shuts free agency (S13.16, #4427); null once none is. */
export const moveGameweekOf =
  (deadlines: LeagueDeadlines) =>
  (at: number): number | null =>
    nextDeadline(deadlines, at)?.gameweek ?? null;

/** The league's pinned letter as Overview and the News tab send it, without its writer's email, so
 *  no manager sees another's address (S16.11, #4729); null before the first. */
export function shownPinnedLetter({ pinnedLetter }: Doc<"leagues">): Infer<typeof shownLetter> | null {
  if (!pinnedLetter) return null;
  const { at, subject, body } = pinnedLetter;
  return { at, subject, body };
}
