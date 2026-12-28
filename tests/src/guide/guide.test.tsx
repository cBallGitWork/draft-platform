// The Guide (spec/23; docs/design/approved/guide): the top bar's link opens it, sections down the
// left and the open entry on the right, each entry at an address of its own, and a search box that
// finds an entry by a word in its title or text.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { FIRST_GUIDE } from "../../../convex/guide/firstEntries";
import { LISTED_FORMATIONS } from "../../../convex/guide/formationEntries";
import { DEFAULT_ROLES } from "../../../convex/lineup/roles";
import { TABLE_PATH } from "../../../src/frame/menu";
import { GUIDE_PATH } from "../../../src/guide/paths";
import type { GuideSection } from "../../../src/guide/seam";
import { POSITION_NAMES } from "../../../src/shared/words";
import { backThreeOnlyWords, GUIDE_TITLE, goneWords, guideLinkWords, hitsWords, noHitsWords, presetsFoldWords, searchPlaceholder, sectionsTitle } from "../../../src/guide/words";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { rulesPath } from "../../../src/leagueSettings/paths";
import { SETTINGS_TITLE } from "../../../src/leagueSettings/words";
import { SIGN_IN_PATH } from "../../../src/signIn/paths";
import { tableTabWords } from "../../../src/table/words";
import { league, manager, newcomer, openApp, visitor } from "../../support/src/shell.harness";

const entryId = (title: string) => `entry-${title}` as Id<"guideEntries">;
const section = (title: string, entries: readonly string[], formations = false): GuideSection => ({
  sectionId: `section-${title}` as Id<"guideSections">,
  title,
  entries: [
    ...entries.map((entry) => ({ entryId: entryId(entry), title: entry })),
    ...(formations ? LISTED_FORMATIONS.map(({ kind, name }) => ({ formation: { kind, name }, title: name })) : []),
  ],
});

const PRESETS = LISTED_FORMATIONS.filter((each) => each.kind === "preset");
const [FIRST_PRESET] = PRESETS;

const guide = {
  sections: [section("The basics", ["The table"]), section("Tactics", ["Roles", "Runs"], true), section("Matchday", ["Provisional points", "Auto-subs"])],
  texts: {
    "The table": "Three for a win.",
    Roles: "A role is what you tell a starter to do.\n\nEvery role has a run.",
    "Provisional points": "A total is provisional until every match locks.",
    "Auto-subs": "A bench player comes on.",
    [FIRST_PRESET.name]: FIRST_PRESET.text,
  },
  textHits: (term: string) => ({ entries: term === "prov" ? [{ entryId: entryId("Auto-subs") }, { entryId: entryId("The table") }] : [], more: false }),
};

const sectionsPanel = () => screen.getByRole("region", { name: sectionsTitle });
const entryPanel = (title: string) => screen.getByRole("region", { name: new RegExp(`${title}$`) });

describe("opening the Guide", () => {
  it("S23.3: a manager's top bar has the Guide link, and it opens the Guide on its first entry", async () => {
    const app = openApp(TABLE_PATH, manager, { guide });
    await userEvent.click(await screen.findByRole("link", { name: guideLinkWords }));
    expect(app.path()).toBe(GUIDE_PATH);
    expect(screen.getByRole("heading", { level: 1, name: GUIDE_TITLE })).toBeTruthy();
    expect(within(entryPanel("The table")).getByText("Three for a win.")).toBeTruthy();
  });

  it("S23.3: someone in no league has the link too", async () => {
    const app = openApp(LEAGUES_PATH, newcomer, { guide });
    await userEvent.click(await screen.findByRole("link", { name: guideLinkWords }));
    expect(app.path()).toBe(GUIDE_PATH);
  });

  it("S23.4: a visitor is sent to sign in", async () => {
    const app = openApp(GUIDE_PATH, visitor, { guide });
    await waitFor(() => expect(app.path()).toBe(SIGN_IN_PATH));
  });
});

describe("sections and entries", () => {
  it("S23.10: the sections are down the left, only the open entry's unfolded, and picking an entry opens it on the right at its own address", async () => {
    const app = openApp(GUIDE_PATH, manager, { guide });
    const left = await screen.findByRole("region", { name: sectionsTitle });
    expect(within(left).queryByRole("link", { name: "Roles" })).toBeNull();
    await userEvent.click(within(left).getByRole("button", { name: "Tactics" }));
    await userEvent.click(within(left).getByRole("link", { name: "Roles" }));
    expect(app.search()).toBe(`?entry=${entryId("Roles")}`);
    const roles = entryPanel("Roles");
    expect(within(roles).getAllByRole("paragraph").map((line) => line.textContent)).toEqual(["A role is what you tell a starter to do.", "Every role has a run."]);
    expect(within(sectionsPanel()).getByRole("link", { name: "Roles" }).getAttribute("aria-current")).toBe("page");
  });

  it("S23.10: an entry's address opens it with its section unfolded", async () => {
    openApp(`${GUIDE_PATH}?entry=${entryId("Auto-subs")}`, manager, { guide });
    expect(within(await screen.findByRole("region", { name: /Auto-subs$/ })).getByText("A bench player comes on.")).toBeTruthy();
    expect(within(sectionsPanel()).getByRole("link", { name: "Auto-subs" }).getAttribute("aria-current")).toBe("page");
  });

  it("S23.10: an address naming an entry no longer held says it has gone", async () => {
    openApp(`${GUIDE_PATH}?entry=${entryId("Gone")}`, manager, { guide });
    expect(await screen.findByText(goneWords)).toBeTruthy();
  });

  it("S23.7: Tactics folds its formations into their own list, and a formation's entry shows its held description", async () => {
    const app = openApp(GUIDE_PATH, manager, { guide });
    const left = await screen.findByRole("region", { name: sectionsTitle });
    await userEvent.click(within(left).getByRole("button", { name: "Tactics" }));
    await userEvent.click(within(left).getByRole("button", { name: presetsFoldWords(PRESETS.length) }));
    await userEvent.click(within(left).getByRole("link", { name: FIRST_PRESET.name }));
    expect(new URLSearchParams(app.search()).get("preset")).toBe(FIRST_PRESET.name);
    expect(within(entryPanel(FIRST_PRESET.name)).getByText(FIRST_PRESET.text)).toBeTruthy();
  });

  it("S23.21: the Formations fold stands where the admin moved it, above Tactics' own entries", async () => {
    const formations = LISTED_FORMATIONS.map(({ kind, name }) => ({ formation: { kind, name }, title: name }));
    const tactics: GuideSection = {
      ...section("Tactics", []),
      entries: [...formations.filter((each) => each.formation.kind === "preset"), { entryId: entryId("Roles"), title: "Roles" }, ...formations.filter((each) => each.formation.kind === "classic")],
    };
    openApp(GUIDE_PATH, manager, { guide: { ...guide, sections: [tactics] } });
    // The Guide opens on its first entry, a preset, so Tactics is open already.
    const left = await screen.findByRole("region", { name: sectionsTitle });
    const fold = within(left).getByRole("button", { name: presetsFoldWords(PRESETS.length) });
    expect(fold.compareDocumentPosition(within(left).getByRole("link", { name: "Roles" })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("searching", () => {
  it("S23.10: a search finds entries by title first, then by text, each under its section's name, and opens one", async () => {
    const app = openApp(GUIDE_PATH, manager, { guide });
    await userEvent.type(await screen.findByRole("searchbox", { name: searchPlaceholder }), "prov");
    const left = sectionsPanel();
    expect(within(left).getByRole("status").textContent).toBe(hitsWords(3, false));
    expect(within(left).getAllByRole("link").map((link) => link.textContent)).toEqual(["MatchdayProvisional points", "MatchdayAuto-subs", "The basicsThe table"]);
    await userEvent.click(within(left).getAllByRole("link")[1]);
    expect(new URLSearchParams(app.search()).get("entry")).toBe(entryId("Auto-subs"));
    expect(within(entryPanel("Auto-subs")).getByText("A bench player comes on.")).toBeTruthy();
  });

  it("S23.10: a search opens its first hit, marked, keeps the typing in the box, and clearing it leaves that entry open in its section", async () => {
    const app = openApp(GUIDE_PATH, manager, { guide });
    const box = await screen.findByRole("searchbox", { name: searchPlaceholder });
    await userEvent.type(box, "prov");
    expect(new URLSearchParams(app.search()).get("entry")).toBe(entryId("Provisional points"));
    expect(within(entryPanel("Provisional points")).getByText("A total is provisional until every match locks.")).toBeTruthy();
    expect(within(sectionsPanel()).getAllByRole("link").map((link) => link.getAttribute("aria-current"))).toEqual(["page", null, null]);
    expect(document.activeElement).toBe(box);
    await userEvent.clear(box);
    expect(within(sectionsPanel()).getByRole("link", { name: "Provisional points" }).getAttribute("aria-current")).toBe("page");
  });

  it("S23.10: a search that finds nothing leaves the entry he was reading open", async () => {
    openApp(`${GUIDE_PATH}?entry=${entryId("Auto-subs")}`, manager, { guide });
    await userEvent.type(await screen.findByRole("searchbox", { name: searchPlaceholder }), "zz");
    expect(within(sectionsPanel()).getByRole("status").textContent).toBe(noHitsWords);
    expect(entryPanel("Auto-subs")).toBeTruthy();
  });

  it("S23.20: a title is found from the start of a word only", async () => {
    openApp(GUIDE_PATH, manager, { guide });
    const box = await screen.findByRole("searchbox", { name: searchPlaceholder });
    await userEvent.type(box, "oints");
    expect(within(sectionsPanel()).queryByRole("link")).toBeNull();
    await userEvent.clear(box);
    await userEvent.type(box, "points");
    expect(within(sectionsPanel()).getAllByRole("link").map((link) => link.textContent)).toEqual(["MatchdayProvisional points"]);
  });
});

describe("the roles", () => {
  const termed = {
    ...guide,
    sections: guide.sections.map((each) => ({
      ...each,
      entries: each.entries.map((entry) => (entry.title === "Roles" && "entryId" in entry ? { ...entry, term: "roles" as const } : entry)),
    })),
  };
  const ALL_ROLES = Object.values(DEFAULT_ROLES).flat();

  it("S23.5: the entry on roles lists every role under its text, by position, with what each does, rewards and costs", async () => {
    openApp(`${GUIDE_PATH}?entry=${entryId("Roles")}`, manager, { guide: termed });
    const entry = await screen.findByRole("region", { name: /Roles$/ });
    expect(within(entry).getByText("Every role has a run.")).toBeTruthy();
    expect(within(entry).getAllByRole("term").map((name) => name.textContent)).toHaveLength(ALL_ROLES.length);
    for (const { name, description } of ALL_ROLES) {
      const row = within(entry).getAllByRole("term").filter((each) => each.textContent === name);
      expect(row.some((each) => each.nextElementSibling?.textContent?.startsWith(description))).toBe(true);
    }
    expect(within(entry).getByText(/^Steps out of the line .* Rewards tackles won, blocks and aerials won; costs dribbled past\.\s*$/)).toBeTruthy();
    expect(within(entry).getAllByRole("definition").filter((each) => each.textContent?.endsWith(backThreeOnlyWords))).toHaveLength(2);
    expect(within(entry).getByRole("heading", { name: POSITION_NAMES.CB })).toBeTruthy();
  });

  it("S23.8: a closing line pointing to the league's Rules sits under the roles", async () => {
    const texts = { ...termed.texts, Roles: "A role is a job.\n\nWhether your league plays roles is in its [Rules]." };
    openApp(`${GUIDE_PATH}?entry=${entryId("Roles")}`, manager, { guide: { ...termed, texts } });
    const entry = await screen.findByRole("region", { name: /Roles$/ });
    const [opening, closing] = within(entry).getAllByRole("paragraph");
    const lastRole = within(entry).getAllByRole("term").at(-1)!;
    expect(opening.compareDocumentPosition(lastRole) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(closing.compareDocumentPosition(lastRole) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(within(closing).getByRole("link", { name: "Rules" })).toBeTruthy();
  });

  it("S23.5: no other entry lists them", async () => {
    openApp(GUIDE_PATH, manager, { guide: termed });
    expect(within(await screen.findByRole("region", { name: /The table$/ })).queryAllByRole("term")).toEqual([]);
  });

  it("S23.20: a role's name finds the entry that lists the roles, once", async () => {
    openApp(GUIDE_PATH, manager, { guide: termed });
    await userEvent.type(await screen.findByRole("searchbox", { name: searchPlaceholder }), "libero");
    expect(within(sectionsPanel()).getAllByRole("link").map((link) => link.textContent)).toEqual(["TacticsRoles"]);
  });
});

describe("links to the reader's league", () => {
  const linking = {
    ...guide,
    texts: { ...guide.texts, "The table": `Whether your league plays roles is in its [Rules].\n\nThe draft order is in [${SETTINGS_TITLE}]. See [Tactics] too.` },
  };
  const opened = async () => screen.findByRole("region", { name: /The table$/ });

  it("S23.18: a bracketed Rules or League settings links to the manager's current league's Rules page", async () => {
    openApp(GUIDE_PATH, manager, { guide: linking });
    const entry = await opened();
    expect(within(entry).getByRole("link", { name: "Rules" }).getAttribute("href")).toBe(rulesPath(league.leagueId));
    expect(within(entry).getByRole("link", { name: SETTINGS_TITLE }).getAttribute("href")).toBe(rulesPath(league.leagueId));
    expect(within(entry).getAllByRole("paragraph").map((line) => line.textContent)).toEqual([
      "Whether your league plays roles is in its Rules.",
      `The draft order is in ${SETTINGS_TITLE}. See [Tactics] too.`,
    ]);
  });

  it("S23.18, S12.19: the Stat points entry links the Table page with its Scoring tab open", async () => {
    const statPoints = FIRST_GUIDE.flatMap((each) => each.entries).find((entry) => entry.term === "statPoints")!;
    openApp(GUIDE_PATH, manager, { guide: { ...guide, texts: { ...guide.texts, "The table": statPoints.text } } });
    await userEvent.click(within(await opened()).getByRole("link", { name: tableTabWords.scoring }));
    expect((await screen.findByRole("button", { name: tableTabWords.scoring })).getAttribute("aria-pressed")).toBe("true");
  });

  it("S23.18: a manager in no league sees the word with no link", async () => {
    openApp(GUIDE_PATH, newcomer, { guide: linking });
    const entry = await opened();
    expect(within(entry).queryByRole("link")).toBeNull();
    expect(within(entry).getAllByRole("paragraph")[0].textContent).toBe("Whether your league plays roles is in its Rules.");
  });

  it("S23.18: a bracketed name that isn't a league page stays as written, with no link", async () => {
    openApp(GUIDE_PATH, manager, { guide: linking });
    const entry = await opened();
    expect(within(entry).queryByRole("link", { name: /Tactics/ })).toBeNull();
    expect(within(entry).getByText(/See \[Tactics\] too\./)).toBeTruthy();
  });
});
