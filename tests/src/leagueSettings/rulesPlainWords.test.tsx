import { cleanup, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { leagueSettingsOf, type LeagueSettings } from "../../../convex/rules/leagueSettingsPart";
import { GUIDE_PATH, LINK_ENTRIES, type LinkEntry } from "../../../src/guide/paths";
import { missedPicksUnitWords, pickClockLabel, undraftedLabel } from "../../../src/leagueSettings/draft/words";
import { formatWords, gamesLabel, gamesUnit } from "../../../src/leagueSettings/fixtures/words";
import { notDraftingWords } from "../../../src/leagueSettings/notDrafting/words";
import { tradeDeadlineRowLabel } from "../../../src/leagueSettings/trades/words";
import {
  autoSubsGuideWords,
  clubLimitLabel,
  deadlineLabel,
  draftOrderLinkWords,
  draftStartLabel,
  draftTitle,
  fixturesTitle,
  freeAgentsGuideWords,
  RULES_TABS,
  RULES_TITLE,
  settingsTabsLabel,
  squadTitle,
  tradesTitle,
  waiversTitle,
  type RulesTab,
} from "../../../src/leagueSettings/words";
import { REVISION, type LeagueSettingsData } from "../../support/src/leagueSettings.harness";
import { openedOn, openTab, RULES_PAGE } from "../../support/src/leagueSettingsScreen.harness";
import { CHANGES_FROM } from "../../support/src/scoring.harness";
import { commissioner, league, managerIn, openApp } from "../../support/src/shell.harness";

// The league's Rules (#5101, spec/03 S03.18 and S03.19): each setting as plain words where the
// commissioner's page has its control, and the way to the Guide's entries on auto-subs and free agents.

const NOW = Date.parse("2026-11-04T12:00:00Z");
beforeEach(() => void vi.useFakeTimers({ now: NOW, shouldAdvanceTime: true }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const holding = (changes: Partial<LeagueSettings>): LeagueSettingsData => ({
  view: { part: { ...leagueSettingsOf(FIRST_RULES), ...changes }, revision: REVISION, changesFrom: CHANGES_FROM },
});
/** Every setting that can be off, off; and a pick clock of an hour. */
const ALL_OFF = holding({
  maxPerClub: null,
  trades: { review: "none", deadline: null },
  draft: { pickSeconds: 3600, timeoutsBeforeAutoPick: null, undrafted: "freeAgents" },
});
const ALL_ON = holding({
  maxPerClub: 3,
  trades: { review: "veto", deadline: 30 },
  draft: { pickSeconds: 90, timeoutsBeforeAutoPick: 2, undrafted: "waivers" },
});

async function openRules(tab: RulesTab, data: LeagueSettingsData = {}, session = managerIn(league), guide = {}) {
  const app = openApp(RULES_PAGE, session, { leagueSettings: data, guide });
  await screen.findByRole("heading", { level: 1, name: RULES_TITLE });
  await openTab(tab);
  return app;
}
/** A setting's row in the tab's own panels, by its label, read whole: "Deadline15minutes before…". */
const rowSays = (label: string) =>
  [fixturesTitle, squadTitle, draftTitle, waiversTitle, tradesTitle]
    .flatMap((name) => screen.queryAllByRole("region", { name }))
    .flatMap((panel) => within(panel).queryAllByText(label))[0]?.parentElement?.textContent;

describe("the league's Rules", () => {
  it.each([
    ["a manager", managerIn(league)],
    ["the commissioner", commissioner],
  ])("S03.18: gives %s nothing to press or type in but its tabs and links, whatever is on or off", async (_, session) => {
    for (const data of [ALL_ON, ALL_OFF]) {
      await openRules("fixtures", { ...data, notDrafting: { notDrafting: false, canPress: true } }, session);
      for (const tab of RULES_TABS.filter((each) => each !== "scoring")) {
        await openTab(tab);
        const page = screen.getByRole("main");
        expect(page.querySelectorAll("input, select, textarea, fieldset")).toHaveLength(0);
        const tabs = within(page).getByRole("group", { name: settingsTabsLabel });
        expect(within(page).queryAllByRole("button").filter((button) => !tabs.contains(button) && button.textContent !== draftOrderLinkWords)).toEqual([]);
      }
      expect(screen.queryByText(notDraftingWords.button)).toBeNull();
      cleanup();
    }
  });

  it("S03.18: says each setting in the words the commissioner's page offers it in", async () => {
    await openRules("fixtures", ALL_ON);
    expect(rowSays("Format")).toContain("Head-to-head");
    expect(rowSays("Format")).not.toContain(formatWords.totalPoints);
    expect(rowSays(deadlineLabel)).toBe("Deadline15minutes before the gameweek's first kick-off");
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(expect.arrayContaining(["1Points for", "2Head-to-head", "3Points against"]));

    await openTab("squad");
    expect(rowSays(clubLimitLabel)).toBe("Players from one clubAt most3");
    expect(within(screen.getByRole("table")).getAllByRole("row")[1]!.textContent).toMatch(/^Goalkeeper\d+\d+\d+$/);

    await openTab("draft");
    expect(rowSays(pickClockLabel)).toContain("90 seconds");
    expect(rowSays("Auto-pick")).toContain("After2missed picks");
    expect(rowSays(undraftedLabel)).toBe("Undrafted players go toWaivers");

    await openTab("waivers");
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(expect.arrayContaining(["Wednesday 6pm", "Thursday 6pm"]));

    await openTab("trades");
    expect(rowSays(tradeDeadlineRowLabel)).toContain("No trades afterGW30");
  });

  it("S03.18: says a setting that is off, and a start not set, in words too", async () => {
    await openRules("squad", ALL_OFF);
    expect(rowSays(clubLimitLabel)).toBe("Players from one clubNo limit");
    await openTab("draft");
    expect(rowSays(draftStartLabel)).toBe("StartsNot set");
    expect(rowSays(pickClockLabel)).toContain("An hour");
    expect(rowSays("Auto-pick")).toBe("Auto-pickNever: the clock runs for every pick.");
    await openTab("trades");
    expect(rowSays(tradeDeadlineRowLabel)).toBe("Trade deadlineNone");
  });

  it("S03.18: says one head-to-head and one missed pick as one", async () => {
    await openRules("fixtures", holding({ gamesPerGameweek: 1 }));
    expect(rowSays(gamesLabel)).toContain(`1${gamesUnit(1)}`);
    expect(gamesUnit(2)).not.toBe(gamesUnit(1));
    expect(missedPicksUnitWords(2)).not.toBe(missedPicksUnitWords(1));
  });

  it("S03.18: gives the draft's start as its date", async () => {
    await openRules("draft", { draftStart: { startsAt: Date.parse("2026-11-15T19:00:00Z") } });
    expect(rowSays(draftStartLabel)).toMatch(/15 Nov.*7pm/);
  });
});

describe("its way to the Guide", () => {
  const LINKS: [RulesTab, string, LinkEntry][] = [
    ["squad", autoSubsGuideWords, LINK_ENTRIES.autoSubs],
    ["waivers", freeAgentsGuideWords, LINK_ENTRIES.freeAgents],
  ];
  const entryId = "entry-linked" as Id<"guideEntries">;
  const link = (words: string) => screen.queryByRole("link", { name: words });

  it.each(LINKS)("S03.19: on the %s tab, %s opens that entry, whatever the admin titles it", async (tab, words, term) => {
    const guide = { sections: [{ sectionId: "section-1" as Id<"guideSections">, title: "Tactics", entries: [{ entryId, title: "Retitled by the admin", term }] }] };
    const app = await openRules(tab, {}, managerIn(league), guide);
    await userEvent.click(link(words)!);
    expect(app.path()).toBe(GUIDE_PATH);
    expect(app.search()).toBe(`?entry=${entryId}`);
  });

  it("S03.19: a classic league's Squad tab has the auto-subs link too, and a Guide without the entry still opens", async () => {
    await openRules("squad", { view: { part: leagueSettingsOf({ ...FIRST_RULES, classic: true }), revision: REVISION, changesFrom: CHANGES_FROM } });
    expect(link(autoSubsGuideWords)?.getAttribute("href")).toBe(GUIDE_PATH);
  });

  it.each(LINKS)("S03.19: the commissioner's own %s tab has controls and no %s link", async (tab, words) => {
    await openedOn(tab as "squad" | "waivers");
    expect(link(words)).toBeNull();
    expect(screen.getByRole("main").querySelectorAll("input, select").length).toBeGreaterThan(0);
  });
});
