// League home before its draft (spec/12 S12.79, S12.80; #5026): no season boxes until the draft is
// over, and for a manager, what to do first, each line opening where it is done.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { DRAFT_PATH, HOME_PATH, MY_TEAM_SETTINGS_PATH } from "../../../src/frame/menu";
import { BASICS_ENTRIES, GUIDE_PATH } from "../../../src/guide/paths";
import { sectionsTitle } from "../../../src/guide/words";
import type { LeagueHome } from "../../../src/home/seam";
import {
  BEFORE_DRAFT_TITLE,
  beforeDraftLabel,
  draftBoxLabel,
  howDraftWorksWords,
  lineupNotSetWords,
  MATCHUP_PANEL_TITLE,
  nameTeamWords,
  noDraftStartWords,
  noFigureWords,
  queuePlayersWords,
  recapTitle,
  stripBoxes,
  stripLabel,
  TABLE_TITLE,
  THIS_GAMEWEEK_TITLE,
} from "../../../src/home/words";
import { gameweekOneRecap, homeFixture, quietHome, quietYours } from "../../support/src/home.harness";
import { withHome } from "../../support/src/homeScreen.harness";
import { manager, openApp, panel } from "../../support/src/shell.harness";

/** Gameweek 1 drawn with a recap and a line-up not set: what a season shows. */
const seasonBoxes: Partial<LeagueHome> = {
  thisGameweek: { gameweek: 1, fixtures: [homeFixture("Team 1", "Team 2"), homeFixture("Team 3", "Team 4")], byes: [] },
  recap: gameweekOneRecap,
  yours: { ...quietYours, lineup: { gameweek: 1, set: false, starting: 0, flagged: [], lastKickoff: null } },
};
const beforeDraft = { nameToSet: true, queueEmpty: true };
const region = (name: string | RegExp) => screen.queryByRole("region", { name });
const boxes = async () => within(await screen.findByRole("list", { name: stripLabel })).getAllByRole("listitem").map((box) => box.textContent);
const lines = async () =>
  within(within(await panel(BEFORE_DRAFT_TITLE)).getByRole("list", { name: beforeDraftLabel }))
    .getAllByRole("listitem")
    .map((line) => [line.textContent, within(line).getByRole("link").getAttribute("href")]);

describe("S12.79 League home until the draft is over", () => {
  it.each([
    ["not yet started", { kind: "draft", startsAt: Date.now() + 86_400_000 }],
    ["under way", { kind: "drafting", state: "live" }],
  ] as const)("S12.79 with the draft %s, leaves out the matchup, the head-to-heads and the recap, and the line-up box never says Not set", async (_, stage) => {
    withHome({ ...seasonBoxes, stage, beforeDraft });
    await panel(TABLE_TITLE);
    expect(region(new RegExp(`^${MATCHUP_PANEL_TITLE}`))).toBeNull();
    expect(region(THIS_GAMEWEEK_TITLE)).toBeNull();
    expect(region(recapTitle(1))).toBeNull();
    expect((await boxes())[1]).toBe(`${stripBoxes(draftBoxLabel)[1]} ${noFigureWords}`);
    expect(screen.queryByText(lineupNotSetWords)).toBeNull();
  });

  it("S12.79 with no start set, the first box says so in words", async () => {
    withHome({ ...seasonBoxes, stage: { kind: "draft", startsAt: null }, beforeDraft });
    expect((await boxes())[0]).toBe(`${draftBoxLabel} ${noDraftStartWords}`);
  });

  it("S12.79 once the draft is over they are back", async () => {
    withHome(seasonBoxes);
    expect(await panel(new RegExp(`^${MATCHUP_PANEL_TITLE}`))).toBeTruthy();
    expect(await panel(THIS_GAMEWEEK_TITLE)).toBeTruthy();
    expect(await panel(recapTitle(1))).toBeTruthy();
    expect((await boxes())[1]).toContain(lineupNotSetWords);
    expect(region(BEFORE_DRAFT_TITLE)).toBeNull();
  });
});

describe("S12.80 what to do before the draft", () => {
  const draftToCome = { ...seasonBoxes, stage: { kind: "draft", startsAt: null } } as const;

  it("S12.80 asks a team still named as it was made for a name, and an empty queue to be filled, each opening where it is done, then how a draft works", async () => {
    withHome({ ...draftToCome, beforeDraft });
    expect(await lines()).toEqual([
      [nameTeamWords, MY_TEAM_SETTINGS_PATH],
      [queuePlayersWords, DRAFT_PATH],
      [howDraftWorksWords, GUIDE_PATH],
    ]);
  });

  it("S12.80 a team with its own name isn't asked for one, and a queue with anyone in it drops its line", async () => {
    withHome({ ...draftToCome, beforeDraft: { nameToSet: false, queueEmpty: false } });
    expect(await lines()).toEqual([[howDraftWorksWords, GUIDE_PATH]]);
  });

  it("S12.80 how a draft works opens the Guide's The draft entry, with its section open, by its key whatever the admin titles it", async () => {
    const drafting = "draft-entry" as Id<"guideEntries">;
    const guide = {
      sections: [
        { sectionId: "section-tactics" as Id<"guideSections">, title: "Tactics", entries: [{ formation: { kind: "preset" as const, name: "4-4-2" }, title: "4-4-2" }] },
        { sectionId: "section-basics" as Id<"guideSections">, title: "The basics", entries: [{ entryId: drafting, title: "How drafting works", term: BASICS_ENTRIES.draft }] },
      ],
      texts: { "How drafting works": "The teams take turns." },
    };
    const app = openApp(HOME_PATH, manager, { home: { leagueHome: { ...quietHome, ...draftToCome, beforeDraft: { nameToSet: false, queueEmpty: false } } }, guide });
    await userEvent.click(await screen.findByRole("link", { name: howDraftWorksWords }));
    expect(app.path()).toBe(GUIDE_PATH);
    expect(app.search()).toBe(`?entry=${drafting}`);
    expect(within(await screen.findByRole("region", { name: /How drafting works$/ })).getByText("The teams take turns.")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: sectionsTitle })).getByRole("link", { name: "How drafting works" }).getAttribute("aria-current")).toBe("page");
  });

  it("S12.80 someone running no team sees no list", async () => {
    withHome({ ...draftToCome, yours: null, beforeDraft: null });
    await panel(TABLE_TITLE);
    expect(region(BEFORE_DRAFT_TITLE)).toBeNull();
  });
});
