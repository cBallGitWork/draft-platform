import { v, type Infer } from "convex/values";

// Our own terms whose hover help is a Guide entry's held text (spec/23 S23.11). Each entry is tied
// to its term by this key, never its title, so the admin renaming the entry keeps the hover help
// (#3204; Craig, 24 Dec 2026: "Nothing breaks"). The drafted entries carry them (firstEntries.ts).
// The basics' The draft carries one too, so Home's line before the draft opens it, never as hover
// help (spec/12 S12.80, spec/23 S23.6; #5044).

/** Which of our own terms an entry explains. */
export const guideTerm = v.union(
  v.literal("awayMode"),
  v.literal("notFinal"),
  v.literal("bestRole"),
  v.literal("liveFeed"),
  v.literal("rolePoints"),
  v.literal("statPoints"),
  v.literal("tradeReview"),
  v.literal("bids"),
  v.literal("bestXi"),
  v.literal("movement"),
  v.literal("roles"),
  v.literal("draft"),
);
export type GuideTerm = Infer<typeof guideTerm>;
