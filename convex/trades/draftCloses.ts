import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";

// A pick trade closes unmade when the draft starts, open or in review (spec/04 S04.4; Craig, 8 Nov
// 2026, on #1096), so wherever it says when it closes, the draft's start comes into it (#4451).
// Pure, so the Trades screen reads it too.

/** A pick trade's draft, whose start closes it: `startsAt` its date, null with none set; null for
 *  a players' trade. */
export const draftCloses = v.union(v.object({ startsAt: v.union(v.number(), v.null()) }), v.null());
export type DraftCloses = Infer<typeof draftCloses>;

/** The offer's draft as `draftCloses` has it, a date gone by when it was made, the draft not
 *  started then, counted as none set. */
export function draftClosesOf(offer: Pick<Doc<"tradeOffers">, "picks" | "madeAt">, draft: Doc<"drafts"> | null): DraftCloses {
  if (offer.picks === undefined) return null;
  const startsAt = draft?.startsAt;
  return { startsAt: startsAt !== undefined && startsAt > offer.madeAt ? startsAt : null };
}

/** Whether the draft's start may close the trade before `at` (null for a time not known ahead):
 *  its date when that comes before, "unset" with no date set, null when it can't. */
export function draftFirst(draft: DraftCloses, at: number | null): number | "unset" | null {
  if (draft === null) return null;
  if (draft.startsAt === null) return "unset";
  return at === null || draft.startsAt < at ? draft.startsAt : null;
}
