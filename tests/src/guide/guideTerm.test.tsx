// Hover help on our own terms (spec/23 S23.11): the term's hover is its Guide entry's held text, and
// following it opens that entry; never on the basics (S23.6).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { FIRST_GUIDE } from "../../../convex/guide/firstEntries";
import { MY_TEAM_TRANSACTIONS_PATH, TABLE_PATH } from "../../../src/frame/menu";
import { PENDING_CLAIMS_TITLE } from "../../../src/myTeam/claims/words";
import { GUIDE_PATH, keyOf, TERM_ENTRIES } from "../../../src/guide/paths";
import { previewGuide } from "../../../src/guide/preview";
import type { GuideSection } from "../../../src/guide/seam";
import { autoTeamWords, awayModeHoverWords } from "../../../src/shared/words";
import { leagueTableOf } from "../../../src/table/drawnTable";
import { manager, openApp } from "../../support/src/shell.harness";

const AWAY_TEXT = "Away mode sets your line-up while you can't.";
const BIDS_TEXT = "Released players go on waivers, and bids on them are settled in order.";
const awayEntry ="entry-away" as Id<"guideEntries">;
const sections: GuideSection[] = [
  { sectionId: "section-tactics" as Id<"guideSections">, title: "Tactics", entries: [{ entryId: awayEntry, title: TERM_ENTRIES.awayMode }] },
];
const awayTable = { leagueTable: leagueTableOf(["Ann's", "Bob's"], { autoTeams: ["Bob's"] }) };

const awayChip = async () => within((await screen.findAllByRole("rowheader"))[1]).getByText(autoTeamWords);

it("S23.11: a term's hover is its Guide entry's held text, and following it opens that entry", async () => {
  const app = openApp(TABLE_PATH, manager, { table: awayTable, guide: { sections, texts: { [TERM_ENTRIES.awayMode]: AWAY_TEXT } } });
  const chip = await awayChip();
  expect(chip.closest("a")?.getAttribute("title")).toBe(AWAY_TEXT);
  await userEvent.click(chip);
  expect(app.path()).toBe(GUIDE_PATH);
  expect(app.search()).toContain(awayEntry);
});

it("S23.11: a term whose entry the Guide doesn't hold keeps its own hover and opens nothing", async () => {
  openApp(TABLE_PATH, manager, { table: awayTable });
  const chip = await awayChip();
  expect(chip.getAttribute("title")).toBe(awayModeHoverWords);
  expect(chip.closest("a")).toBeNull();
});

it("S23.11: the Bids panel's title opens its Guide entry, its hover the entry's held text", async () => {
  const bidsEntry = "entry-bids" as Id<"guideEntries">;
  const bids: GuideSection[] = [
    { sectionId: "section-waivers" as Id<"guideSections">, title: "Waivers and trades", entries: [{ entryId: bidsEntry, title: TERM_ENTRIES.bids }] },
  ];
  const app = openApp(MY_TEAM_TRANSACTIONS_PATH, manager, { guide: { sections: bids, texts: { [TERM_ENTRIES.bids]: BIDS_TEXT } } });
  const title = await screen.findByRole("link", { name: PENDING_CLAIMS_TITLE });
  expect(title.getAttribute("title")).toBe(BIDS_TEXT);
  await userEvent.click(title);
  expect(app.path()).toBe(GUIDE_PATH);
  expect(app.search()).toContain(bidsEntry);
});

it("S23.6: every term's hover help is one of our own mechanics' entries, never one of the basics", () => {
  const [basics, ...ours] = FIRST_GUIDE;
  const titlesIn = (sections: typeof FIRST_GUIDE) => sections.flatMap((section) => section.entries.map((entry) => entry.title));
  expect(basics.section).toBe("The basics");
  for (const title of Object.values(TERM_ENTRIES)) {
    expect(titlesIn(ours)).toContain(title);
    expect(titlesIn([basics])).not.toContain(title);
  }
});

it("S23.11: the preview's Guide holds every entry a term's hover help opens, with its held text", () => {
  const entries = previewGuide.useSections()?.flatMap((section) => section.entries) ?? [];
  const held = FIRST_GUIDE.flatMap((section) => section.entries);
  for (const title of Object.values(TERM_ENTRIES)) {
    const found = entries.find((entry) => entry.title === title);
    expect(found, title).toBeDefined();
    expect(found && previewGuide.useEntryText(keyOf(found))).toBe(held.find((entry) => entry.title === title)?.text);
  }
});
