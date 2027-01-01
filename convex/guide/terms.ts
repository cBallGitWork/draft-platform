import { v, type Infer } from "convex/values";

// Our own terms whose hover help is a Guide entry's held text (spec/23 S23.11). Each entry is tied
// to its term by this key, never its title, so the admin renaming the entry keeps the hover help
// (#3204; Craig, 24 Dec 2026: "Nothing breaks"). The drafted entries carry them (firstEntries.ts).
// Three carry one only so a screen's link opens them, never as hover help: The draft, from Home's
// line before the draft (spec/12 S12.80, spec/23 S23.6; #5044), and Auto-subs and Free agents, from
// the league's Rules (spec/03 S03.19; #5101).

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
  v.literal("autoSubs"),
  v.literal("freeAgents"),
);
export type GuideTerm = Infer<typeof guideTerm>;
