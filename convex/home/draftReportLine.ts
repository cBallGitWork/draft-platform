import { v, type Infer } from "convex/values";

// Home's line to the draft report, from the draft's end until the first deadline after it (spec/04
// S04.84): runLeague.ts's `draftReportOf` reads until when, homeAt.ts judges it at the screen's
// minute. Pure, as the screen runs homeAt.ts too.

/** Until when Home links to the draft report, as league home's read sends it: null with no line, as
 *  before the draft ends; else the first deadline after its end, null while none is known. */
export const heldDraftReport = v.union(v.null(), v.object({ until: v.union(v.number(), v.null()) }));
export type HeldDraftReport = Infer<typeof heldDraftReport>;

/** Whether Home shows its line to the draft report at `now`. */
export const draftReportAt = (held: HeldDraftReport, now: number): boolean => held !== null && (held.until === null || now < held.until);
