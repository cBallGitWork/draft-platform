import { v, type Infer } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { draftOf } from "../draft/draftRow";
import type { LeagueDeadlines } from "../gameweeks/deadline";

// Home's line to the draft report, from the draft's end until the first deadline after it (spec/04
// S04.84): leagueHome.ts reads until when, homeAt.ts judges it at the screen's minute.

/** Until when Home links to the draft report, as league home's read sends it: null with no line, as
 *  before the draft ends; else the first deadline after its end, null while none is known. */
export const heldDraftReport = v.union(v.null(), v.object({ until: v.union(v.number(), v.null()) }));
export type HeldDraftReport = Infer<typeof heldDraftReport>;

/** Until when Home links to `leagueId`'s draft report: the first of `deadlines` after the draft ended. */
export async function draftReportOf(ctx: QueryCtx, leagueId: Id<"leagues">, deadlines: LeagueDeadlines): Promise<HeldDraftReport> {
  const endedAt = (await draftOf(ctx, leagueId))?.endedAt;
  if (endedAt === undefined) return null;
  const after = [...deadlines.values()].filter((deadline): deadline is number => deadline !== null && deadline > endedAt);
  return { until: after.length === 0 ? null : Math.min(...after) };
}

/** Whether Home shows its line to the draft report at `now`. */
export const draftReportAt = (held: HeldDraftReport, now: number): boolean => held !== null && (held.until === null || now < held.until);
