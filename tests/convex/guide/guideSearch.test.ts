import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import { LISTED_FORMATIONS } from "../../../convex/guide/formationEntries";
import { refusals } from "../../../convex/shared/leagueAccess";
import { actingAs, ANN, type TestConvex } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { signInDeployment } from "../../support/convex/signIn.harness";
import { expectRefused } from "../../support/convex/test.harness";

// The Guide's search box (spec/23 S23.10, S23.20): an entry found by a word in its text, the formation
// entries' included.

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
});

/** What Ann's search for `term` finds. */
const searchFor = async (term: string) => (await actingAs(t, ANN)).query(api.guide.guideSearch.search, { term });

describe("searching the Guide", () => {
  test("S23.20: a word's start finds the entries whose text holds it, and a blank search finds none", async () => {
    const admin = await asAdmin(t);
    const matchday = await admin.mutation(api.guide.guide.addSection, { title: "Matchday" });
    const live = await admin.mutation(api.guide.guide.addEntry, { sectionId: matchday, title: "Live points", text: "Its total is provisional until then." });
    await admin.mutation(api.guide.guide.addEntry, { sectionId: matchday, title: "Auto-subs", text: "A bench player comes on." });
    expect(await searchFor("prov")).toEqual({ entries: [{ entryId: live }], more: false });
    expect(await searchFor("  ")).toEqual({ entries: [], more: false });
  });

  test("S23.10: a formation's entry is found by its text, the admin's edit over Claude's", async () => {
    const [first] = LISTED_FORMATIONS;
    await (await asAdmin(t)).mutation(api.guide.guide.editFormationEntry, { formation: { kind: first.kind, name: first.name }, text: "Zzyzx shape." });
    expect((await searchFor("zzyzx")).entries).toEqual([{ formation: { kind: first.kind, name: first.name } }]);
  });

  test("S23.20: a formation's entry matches from the start of a word, as the admin's do", async () => {
    const [first] = LISTED_FORMATIONS;
    const formation = { kind: first.kind, name: first.name };
    await (await asAdmin(t)).mutation(api.guide.guide.editFormationEntry, { formation, text: "Qqimprove the wide men, then (qqprov.) push on." });
    expect((await searchFor("qqprov")).entries).toEqual([{ formation }]);
    expect((await searchFor("qimprove")).entries).toEqual([]);
  });

  test("S23.4: a visitor can't search it", async () => {
    await expectRefused(t.query(api.guide.guideSearch.search, { term: "prov" }), refusals.signedOut);
  });
});
