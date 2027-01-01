import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { FIRST_GUIDE, TACTICS } from "../../../convex/guide/firstEntries";
import { GUIDE_ENTRIES_MOST, GUIDE_SECTIONS_MOST, GUIDE_TEXT_MAX, GUIDE_TITLE_MAX } from "../../../convex/guide/guideLimits";
import { actingAs, ANN, type TestConvex } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { signInDeployment } from "../../support/convex/signIn.harness";

// Claude's first draft of the Guide (spec/23): every mechanic S23.5 names and every word the QA
// panel didn't follow (#2448) has an entry; each stays general (S23.8) and plain (S23.9); and the
// one-off loads them as the Guide's starting entries, leaving the admin's edits alone (S23.12).
// The words checks (siteVoice, glossaryAvoid) read the draft as they read the words files.

const drafted = FIRST_GUIDE.flatMap(({ entries }) => entries);
const titles = drafted.map(({ title }) => title);

/** The words as S23.5 and #2448's testers had them, each with the Guide's entry for it today. The
 *  entries' titles are the screens' words, so each line is let through the one-home check. */
const EXPLAINED: [said: string, entry: string][] = [
  // S23.5's mechanics.
  ["roles", "Roles"],
  ["runs", "Movement"],
  ["stars", "Stars"],
  ["team instructions", "Team instructions"], // one-home-ok: S23.5's word and its entry
  ["formations and classic sides", "Formations"],
  ["the auto team", "Away mode"], // one-home-ok: S23.5's word and its entry
  ["waiver runs", "Bids settle"], // one-home-ok: S23.5's word and its entry
  ["prov.", "Not final"], // one-home-ok: S23.5's word and its entry
  // #2448's words.
  ["Quick Pick", "Best XI"], // one-home-ok: #2448's word and its entry
  ["Auto team", "Away mode"], // one-home-ok: #2448's word and its entry
  ["Role fit", "Suits and Best role"], // one-home-ok: #2448's word and its entry
  ["Provisional", "Not final"], // one-home-ok: #2448's word and its entry
  ["Vidiprinter", "Live feed"], // one-home-ok: #2448's word and its entry
  ["Claims", "Released players and bids"], // one-home-ok: #2448's word and its entry
  ["Continue", "Getting around"], // one-home-ok: #2448's word and its entry
  ["Rule balance lab", "Scoring changes"], // one-home-ok: #2448's word and its entry
  ["unlocks", "Team instructions"], // one-home-ok: #2448's word and its entry
  ["Best role", "Suits and Best role"], // one-home-ok: #2448's word and its entry
  ["Role points", "Role points"], // one-home-ok: #2448's word and its entry
  ["Presets", "Formations"],
  ["Custom", "Formations"],
  ["Fails if claim 1 wins", "Released players and bids"], // one-home-ok: #2448's word and its entry
  ["In review", "Trades and trade review"], // one-home-ok: #2448's word and its entry
  ["Your veto", "Trades and trade review"], // one-home-ok: #2448's word and its entry
  ["Block", "Trades and trade review"], // one-home-ok: #2448's word and its entry
  ["Who goes", "Released players and bids"], // one-home-ok: #2448's word and its entry
  ["Stat race", "Leaders"],
  ["Overridden, was 109", "Overrides"],
  ["not counting", "Not counting"], // one-home-ok: #2448's word and its entry
  ["role codes", "Roles"],
  // The basics the commissioner reader missed (Craig, 10 Dec 2026, on #3154).
  ["joining with an invite", "Joining with an invite"],
  ["the draft order", "Draft order"], // one-home-ok: Craig's topic and its entry
  ["table tie-breaks", "Table tie-breaks"],
];

/** The entries a league's own figure belongs to, which point to its settings (S23.8). */
const POINTING = ["Squad and line-up", "The deadline", "Bids settle", "Trades and trade review", "Draft order", "Table tie-breaks"]; // one-home-ok: the entries' titles

describe("what the first Guide holds", () => {
  test.each(EXPLAINED)("S23.5: %s has an entry, %s", (_, title) => {
    expect(titles).toContain(title);
  });

  // One comes back with the play-offs themselves (spec/03 S03.6): until then it told managers of games nobody can set up.
  test("S23.5: play-offs, which no league can set yet, have no entry", () => {
    for (const { title, text } of drafted) expect(`${title} ${text}`).not.toMatch(/play-?offs?/i);
  });

  test("S23.6: the basics have a section of their own, first", () => {
    expect(FIRST_GUIDE[0]?.section).toMatch(/basics/i);
  });

  test("S23.23: no entry calls the league's Rules page League settings, a name no manager sees on it", () => {
    expect(drafted.filter(({ text }) => text.includes("League settings")).map(({ title }) => title)).toEqual([]); // one-home-ok: the old name held here so it never comes back
  });

  test("S23.8: no entry copies a league's own figures: no day or time, and its settings are pointed to", () => {
    for (const { text } of drafted) {
      expect(text).not.toMatch(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*\b|\d(am|pm)\b|\d:\d\d/);
    }
    const pointing = drafted.filter(({ text }) => /\[(Rules|League settings)\]/.test(text)).map(({ title }) => title);
    expect(pointing).toEqual(expect.arrayContaining(POINTING));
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

  test("S03.9: a change to the tie-breaks counts from the next deadline, as every rule change does (#3219)", () => {
    expect(drafted.find(({ title }) => title === "Table tie-breaks")?.text).toContain("counts from the next deadline");
  });

  test("S23.5: entries say today's words, never the ones renamed on screen", () => {
    for (const { text } of drafted) expect(text).not.toMatch(/quick pick|auto team|provisional|vidiprinter|\bclaims?\b|stat race|\bveto|\bslot|starter|role fit/i);
  });
});

describe("loading the first Guide", () => {
  let t: TestConvex;
  beforeEach(async () => {
    t = await signInDeployment();
  });

  const load = () => t.mutation(internal.migrations.guideFirstEntries.addFirstEntries, {});
  const guide = async () => (await actingAs(t, ANN)).query(api.guide.guide.list, {});
  const [basics] = FIRST_GUIDE;
  if (basics === undefined) throw new Error("The draft has no sections");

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
    expect(text).toBe(basics.entries[0]?.text);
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
    const own = basics.entries[1]?.title ?? "";
    const sectionId = await admin.mutation(api.guide.guide.addSection, { title: basics.section });
    await admin.mutation(api.guide.guide.addEntry, { sectionId, title: own, text: "Craig's own entry." });
    await load();
    const [first] = await guide();
    expect(first?.title).toBe(basics.section);
    expect(first?.entries.filter(({ title }) => title === own)).toHaveLength(1);
    expect(first?.entries).toHaveLength(basics.entries.length);
  });

  /** The listed entry tied to Away mode's hover help. */
  const awayEntry = async () => (await guide()).flatMap(({ entries }) => entries).find((entry) => "term" in entry && entry.term === "awayMode");

  test("S23.11: a term's entry the admin retitles stays tied to the term", async () => {
    await load();
    const away = await awayEntry();
    if (away === undefined || !("entryId" in away)) throw new Error("No Away mode entry");
    await (await asAdmin(t)).mutation(api.guide.guide.editEntry, { entryId: away.entryId, title: "Going away", text: "Craig's words." });
    expect(await awayEntry()).toEqual({ entryId: away.entryId, title: "Going away", term: "awayMode" });
  });

  test("S23.11: loading again ties an entry loaded before its term to the term, by its drafted title", async () => {
    await load();
    await t.run(async (ctx) => {
      for (const entry of await ctx.db.query("guideEntries").collect()) await ctx.db.patch("guideEntries", entry._id, { term: undefined });
    });
    expect(await awayEntry()).toBeUndefined();
    expect(await load()).toBe(0);
    const drafted = FIRST_GUIDE.flatMap(({ entries }) => entries).find((entry) => entry.term === "awayMode");
    expect(await awayEntry()).toMatchObject({ title: drafted?.title, term: "awayMode" });
  });
});
