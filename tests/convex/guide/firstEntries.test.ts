import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { FIRST_GUIDE, TACTICS } from "../../../convex/guide/firstEntryWords";
import { GUIDE_ENTRIES_MOST, GUIDE_SECTIONS_MOST, GUIDE_TEXT_MAX, GUIDE_TITLE_MAX } from "../../../convex/guide/guideLimits";
import { actingAs, ANN, type TestConvex } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { signInDeployment } from "../../support/convex/signIn.harness";

// Claude's first draft of the Guide (spec/23): every mechanic S23.5 names and every word the QA
// panel didn't follow (#2448) has an entry; each stays general (S23.8) and plain (S23.9); and the
// one-off loads them as the Guide's starting entries, leaving the admin's edits alone (S23.12).

const drafted = FIRST_GUIDE.flatMap(({ entries }) => entries);
const titles = drafted.map(({ title }) => title);

/** Each mechanic S23.5 names, and the entry explaining it under today's words. */
const MECHANICS = {
  roles: "Roles",
  runs: "Movement",
  stars: "Stars",
  "team instructions": "Team instructions",
  "formations and classic sides": "Formations",
  "the auto team": "Away mode",
  "waiver runs": "Bids settle",
  "prov.": "Not final",
};

/** Each word #2448's testers didn't follow, and the entry explaining it under today's words. */
const UNFOLLOWED = {
  "Quick Pick": "Best XI",
  "Auto team": "Away mode",
  Runs: "Movement",
  "Role fit": "Role fit and Best role",
  Provisional: "Not final",
  Vidiprinter: "Live feed",
  Claims: "Released players and bids",
  Continue: "Getting around",
  "Rule balance lab": "Scoring changes",
  unlocks: "Team instructions",
  "Best role": "Role fit and Best role",
  "Role points": "Role points",
  Presets: "Formations",
  Custom: "Formations",
  "Fails if claim 1 wins": "Released players and bids",
  "In review": "Trades and trade review",
  "Your veto": "Trades and trade review",
  Block: "Trades and trade review",
  "Who goes": "Released players and bids",
  "Stat race": "Leaders",
  "Overridden, was 109": "Overrides",
  "not counting": "Not counting",
  "role codes": "Roles",
};

describe("what the first Guide holds", () => {
  test.each(Object.entries(MECHANICS))("S23.5: %s has an entry", (_, title) => {
    expect(titles).toContain(title);
  });

  test.each(Object.entries(UNFOLLOWED))("S23.5: #2448's %s has an entry", (_, title) => {
    expect(titles).toContain(title);
  });

  test("S23.6: the basics have a section of their own", () => {
    expect(FIRST_GUIDE[0]?.section).toBe("The basics");
  });

  test("S23.8: no entry copies a league's own figures: no day or time, and its settings are pointed to", () => {
    for (const { text } of drafted) {
      expect(text).not.toMatch(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\b|\d(am|pm)\b|\d:\d\d/);
    }
    const pointing = drafted.filter(({ text }) => /\[(Rules|League settings)\]/.test(text)).map(({ title }) => title);
    expect(pointing).toEqual(expect.arrayContaining(["Squad and line-up", "The deadline", "Bids settle", "Trades and trade review"]));
  });

  test("S23.9: each entry is plain text, with no markup", () => {
    for (const { text } of drafted) expect(text).not.toMatch(/<\/?[a-z]|\*\*|^#|\]\(/im);
  });

  test("S23.12: the draft fits the Guide's limits, each title once in its section", () => {
    expect(FIRST_GUIDE.length).toBeLessThanOrEqual(GUIDE_SECTIONS_MOST);
    for (const { entries } of FIRST_GUIDE) {
      expect(entries.length).toBeLessThanOrEqual(GUIDE_ENTRIES_MOST);
      expect(new Set(entries.map(({ title }) => title)).size).toBe(entries.length);
    }
    for (const { title, text } of drafted) {
      expect(title.length).toBeLessThanOrEqual(GUIDE_TITLE_MAX);
      expect(text.length).toBeLessThanOrEqual(GUIDE_TEXT_MAX);
    }
  });

  test("S23.5: entries say today's words, never the ones renamed on screen", () => {
    for (const { text } of drafted) expect(text).not.toMatch(/quick pick|auto team|provisional|vidiprinter|\bclaims?\b|stat race|\bveto|\bslot|starter/i);
  });
});

describe("loading the first Guide", () => {
  let t: TestConvex;
  beforeEach(async () => {
    t = await signInDeployment();
  });

  const load = () => t.mutation(internal.migrations.guideFirstEntries.addFirstEntries, {});
  const guide = async () => (await actingAs(t, ANN)).query(api.guide.guide.list, {});

  test("S23.12: managers read Claude's draft, each section in order, Tactics holding the formations", async () => {
    expect(await load()).toBe(drafted.length);
    const sections = await guide();
    expect(sections.map(({ title }) => title)).toEqual(FIRST_GUIDE.map(({ section }) => section));
    const tactics = sections.find(({ title }) => title === TACTICS);
    const ownTitles = FIRST_GUIDE.find(({ section }) => section === TACTICS)?.entries.map(({ title }) => title);
    expect(tactics?.entries.slice(0, ownTitles?.length).map(({ title }) => title)).toEqual(ownTitles);
    expect(tactics?.entries.some((entry) => "formation" in entry)).toBe(true);
  });

  test("S23.12: an entry opens on its drafted text", async () => {
    await load();
    const first = (await guide())[0]?.entries[0];
    if (first === undefined || !("entryId" in first)) throw new Error("No first entry");
    const text = await (await actingAs(t, ANN)).query(api.guide.entryTexts.entryText, { entry: { entryId: first.entryId } });
    expect(text).toBe(FIRST_GUIDE[0]?.entries[0]?.text);
  });

  test("S23.12: the admin's edits win, and loading again adds nothing", async () => {
    await load();
    const first = (await guide())[0]?.entries[0];
    if (first === undefined || !("entryId" in first)) throw new Error("No first entry");
    await (await asAdmin(t)).mutation(api.guide.guide.editEntry, { entryId: first.entryId, title: first.title, text: "Craig's words." });
    expect(await load()).toBe(0);
    const text = await (await actingAs(t, ANN)).query(api.guide.entryTexts.entryText, { entry: { entryId: first.entryId } });
    expect(text).toBe("Craig's words.");
  });

  test("S23.12: a section the admin already added keeps its place and gains only what it lacks", async () => {
    const admin = await asAdmin(t);
    const basics = await admin.mutation(api.guide.guide.addSection, { title: "The basics" });
    await admin.mutation(api.guide.guide.addEntry, { sectionId: basics, title: "The draft", text: "Craig's draft entry." });
    await load();
    const [first] = await guide();
    expect(first?.title).toBe("The basics");
    expect(first?.entries.filter(({ title }) => title === "The draft")).toHaveLength(1);
  });
});
