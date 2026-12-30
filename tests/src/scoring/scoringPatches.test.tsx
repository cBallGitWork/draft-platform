// The rules editor's patches (Craig, 6 Nov 2026, on #368): a Draft patch tab beside Live, the same
// table saved as a draft and announced from a gameweek; and a row for every version, the coming
// patch withdrawn on a confirm.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { WEEK_MS } from "../../../convex/shared/time";
import { KIND_WORDS } from "../../../src/patches/words";
import { dayWords } from "../../../src/shared/when/words";
import { pressToAsk } from "../../support/src/confirm";
import type { Scoring } from "../../../src/scoring/editing";
import type { ScoringVersion, ScoringView } from "../../../src/scoring/seam";
import {
  addWords,
  announceGameweekLabel,
  announceGameweekWords,
  announcedWords,
  announceWords,
  changeMarks,
  columnWords,
  comingWords,
  draftSavedWords,
  draftTabWords,
  effectWords,
  everyoneWords,
  firstSetWords,
  liveTabWords,
  makeOwnStatWords,
  openVersionLabel,
  saveDraftFirstWords,
  saveFixWords,
  saveLiveWhileWaitingAsked,
  valuesOnlyWords,
  versionsTitle,
  withdrawAsked,
  withdrawWords,
} from "../../../src/scoring/words";
import { ADMINS_VIEW, DRAFT_SAVED_AT, PATCH_GAMEWEEKS, REVISION } from "../../support/src/scoring.harness";
import { box, categories, choose, openDraftTab, openScoring, retype, save, saveDraft, SCORING_PAGE } from "../../support/src/scoringScreen.harness";
import { league, managerIn, openApp } from "../../support/src/shell.harness";

const withAssists = (points: number): Scoring => ({
  ...structuredClone(FIRST_SCORING),
  rules: FIRST_SCORING.rules.map((rule): Scoring["rules"][number] => (rule.stat === "assists" ? { shape: "perAction", stat: "assists", values: { all: points } } : structuredClone(rule))),
});
/** The view once the draft with assists at 5 is announced from gameweek 10, as the fake server names it. */
const ANNOUNCED: ScoringView = {
  ...ADMINS_VIEW,
  part: withAssists(5),
  revision: "v1" as Id<"siteScoring">,
  versions: [{ id: "v1" as Id<"siteScoring">, name: "26_27.1", kind: "patch", announcedAt: Date.now(), takesEffectAt: PATCH_GAMEWEEKS[0].takesEffectAt, fromGameweek: 10 }],
};
const announceButton = () => screen.getByRole("button", { name: announceWords }) as HTMLButtonElement;

describe("the tabs", () => {
  it("open on Live, which saves a fix as before", async () => {
    const app = openScoring();
    await choose("Assists");

    expect(screen.getByRole("button", { name: liveTabWords }).getAttribute("aria-pressed")).toBe("true");
    await retype(columnWords.points, everyoneWords, "4");
    await save();
    expect(app.scoring.save).toHaveBeenCalledExactlyOnceWith(withAssists(4), REVISION);
    expect(app.scoring.saveDraft).not.toHaveBeenCalled();
  });

  it("are the admin's alone: a manager reads the live set, with no tabs or versions", async () => {
    openApp(SCORING_PAGE, managerIn(league), { scoring: { view: { ...ADMINS_VIEW, canEdit: false } } });
    await categories();

    expect(screen.queryByRole("button", { name: draftTabWords })).toBeNull();
    expect(screen.queryByRole("region", { name: versionsTitle })).toBeNull();
  });
});

describe("the draft patch", () => {
  it("opens on the live set while none is saved, and saves as a draft over none, made from the live version", async () => {
    const app = openScoring();
    await categories();
    await openDraftTab();
    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "5");
    await saveDraft();
    app.scoring.arrives({ ...ADMINS_VIEW, draft: { part: withAssists(5), savedAt: DRAFT_SAVED_AT } });

    expect(app.scoring.saveDraft).toHaveBeenCalledExactlyOnceWith(withAssists(5), REVISION, null);
    expect(app.scoring.save).not.toHaveBeenCalled();
    expect(await screen.findByText(draftSavedWords)).toBeTruthy();
  });

  it("opens on the saved draft, and saves over it", async () => {
    const app = openScoring({ view: { ...ADMINS_VIEW, draft: { part: withAssists(5), savedAt: DRAFT_SAVED_AT } } });
    await categories();
    await openDraftTab();
    await choose("Assists");

    expect(box(columnWords.points, everyoneWords).value).toBe("5");
    await retype(columnWords.points, everyoneWords, "6");
    await saveDraft();
    expect(app.scoring.saveDraft).toHaveBeenCalledExactlyOnceWith(withAssists(6), REVISION, DRAFT_SAVED_AT);
  });

  it("is announced from a gameweek the server offers, at that gameweek's moment", async () => {
    const app = openScoring({ view: { ...ADMINS_VIEW, draft: { part: withAssists(5), savedAt: DRAFT_SAVED_AT } } });
    await categories();
    await openDraftTab();

    const gameweek = screen.getByRole("combobox", { name: announceGameweekLabel }) as HTMLSelectElement;
    expect([...gameweek.options].map((option) => option.text)).toEqual(PATCH_GAMEWEEKS.map((each) => announceGameweekWords(each.gameweek, each.takesEffectAt)));
    await userEvent.selectOptions(gameweek, "11");
    await userEvent.click(announceButton());
    app.scoring.arrives(ANNOUNCED);

    expect(app.scoring.announce).toHaveBeenCalledExactlyOnceWith(DRAFT_SAVED_AT, PATCH_GAMEWEEKS[1].takesEffectAt);
    expect(await screen.findByText(announcedWords("26_27.1", 10))).toBeTruthy();
  });

  it("can't be announced until saved, nor with edits since", async () => {
    openScoring({ view: { ...ADMINS_VIEW, draft: { part: withAssists(5), savedAt: DRAFT_SAVED_AT } } });
    await categories();
    await openDraftTab();
    expect(announceButton().disabled).toBe(false);

    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "6");
    expect(announceButton().disabled).toBe(true);
    expect(screen.getByText(saveDraftFirstWords)).toBeTruthy();
  });

  it("is said to be saved, then announced, only while it is: neither outlives what the admin does next", async () => {
    const app = openScoring();
    await openDraftTab();
    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "5");
    await saveDraft();
    app.scoring.arrives({ ...ADMINS_VIEW, draft: { part: withAssists(5), savedAt: DRAFT_SAVED_AT } });
    expect(screen.getByText(draftSavedWords)).toBeTruthy();

    await userEvent.click(announceButton());
    app.scoring.arrives(ANNOUNCED);
    expect(await screen.findByText(announcedWords("26_27.1", 10))).toBeTruthy();
    expect(screen.queryByText(draftSavedWords)).toBeNull();

    // The next draft begun: it is saved before it is announced, as the first was.
    expect(screen.queryByText(saveDraftFirstWords)).toBeNull();
    await retype(columnWords.points, everyoneWords, "7");
    expect(screen.getByText(saveDraftFirstWords)).toBeTruthy();

    // Withdrawn, back to a draft.
    app.scoring.arrives({ ...ADMINS_VIEW, draft: { part: withAssists(5), savedAt: DRAFT_SAVED_AT + 1 } });
    expect(screen.queryByText(announcedWords("26_27.1", 10))).toBeNull();
  });

  it("says why an announcement was refused", async () => {
    const app = openScoring({ view: { ...ADMINS_VIEW, draft: { part: withAssists(5), savedAt: DRAFT_SAVED_AT } } });
    const refusal = "The draft patch changes nothing, so it wasn't announced.";
    app.scoring.announce.mockResolvedValueOnce(refusal);
    await categories();
    await openDraftTab();
    await userEvent.click(announceButton());

    expect((await screen.findByRole("alert")).textContent).toBe(refusal);
  });
});

describe("the versions", () => {
  const FIX: ScoringVersion = { id: "v1" as Id<"siteScoring">, name: "26_27.1", kind: "fix", announcedAt: Date.parse("2026-10-01T10:00:00Z"), takesEffectAt: Date.parse("2026-10-01T10:00:00Z"), fromGameweek: 7 };
  const PATCH: ScoringVersion = { id: "v2" as Id<"siteScoring">, name: "26_27.2", kind: "patch", announcedAt: Date.now(), takesEffectAt: Date.now() + 10 * 24 * 3_600_000, fromGameweek: 11 };
  const withVersions = (versions: ScoringVersion[]): ScoringView => ({ ...ADMINS_VIEW, versions });
  const rows = async () => within(await screen.findByRole("region", { name: versionsTitle })).getAllByRole("row").slice(1);

  it("have a row each, newest first: name, patch or fix, announced on, the gameweek it takes effect from; the coming one marked", async () => {
    openScoring({ view: withVersions([FIX, PATCH]) });

    const [coming, fix, first] = (await rows()).map((row) => row.textContent);
    expect(coming).toBe(`26_27.2${KIND_WORDS.patch}${dayWords(PATCH.announcedAt)}GW11${comingWords}`);
    expect(fix).toBe(`26_27.1${KIND_WORDS.fix}${dayWords(FIX.announcedAt)}GW7`);
    expect(first).toBe(`${firstSetWords}GW1`);
  });

  it("open one at a time under the list, the coming one first, with its notes; only that one can be withdrawn", async () => {
    openScoring({ view: withVersions([FIX, PATCH]) });
    const coming = within(await screen.findByRole("region", { name: PATCH.name }));
    expect(coming.getByRole("button", { name: withdrawWords })).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: openVersionLabel(FIX.name) }));
    const fix = within(screen.getByRole("region", { name: FIX.name }));
    expect(fix.getByText(effectWords(FIX.fromGameweek, FIX.takesEffectAt))).toBeTruthy();
    expect(fix.getByRole("link").getAttribute("href")).toBe("/patch-notes#version-26_27.1");
    expect(fix.queryByRole("button", { name: withdrawWords })).toBeNull();
  });

  it("withdraw the coming patch on a confirm", async () => {
    const app = openScoring({ view: withVersions([FIX, PATCH]) });
    await pressToAsk(withdrawWords, withdrawAsked(PATCH.name));
    expect(app.scoring.withdraw).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: withdrawAsked(PATCH.name).yes }));

    expect(app.scoring.withdraw).toHaveBeenCalledExactlyOnceWith(PATCH.id);
    await waitFor(() => expect(screen.queryByRole("button", { name: withdrawAsked(PATCH.name).yes })).toBeNull());
  });
});

describe("S14.34: Live changes values only", () => {
  it("says how a category scores, with nothing to add, remove or score another way", async () => {
    openScoring();
    await choose("Assists");

    expect(screen.getByText(new RegExp(valuesOnlyWords))).toBeTruthy();
    for (const role of ["radio", "checkbox"]) expect(screen.queryByRole(role)).toBeNull();
    for (const name of [addWords, makeOwnStatWords]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("shows what a changed value was, and lists the change over the save", async () => {
    openScoring();
    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "4");

    const row = box(columnWords.points, everyoneWords).closest("tr")!;
    expect(within(row).getByText("3")).toBeTruthy();
    expect(screen.getByText("3 → 4")).toBeTruthy();
  });

  it("S14.48: while a patch waits, fixes the set in force, not the patch's, and says the fix goes into the patch too", async () => {
    const coming: ScoringVersion = { id: "v1" as Id<"siteScoring">, name: "26_27.1", kind: "patch", announcedAt: Date.now(), takesEffectAt: Date.now() + WEEK_MS, fromGameweek: 11 };
    const app = openScoring({ view: { ...ADMINS_VIEW, part: withAssists(5), revision: coming.id, versions: [coming] } });
    await choose("Assists");

    expect(box(columnWords.points, everyoneWords).value).toBe("3");
    expect(within(screen.getByRole("region", { name: "26_27.1" })).getByText("Assists: 3 → 5")).toBeTruthy();

    await retype(columnWords.points, everyoneWords, "4");
    await pressToAsk(saveFixWords, saveLiveWhileWaitingAsked("26_27.1"));
    await userEvent.click(screen.getByRole("button", { name: saveLiveWhileWaitingAsked("26_27.1").yes }));
    expect(app.scoring.save).toHaveBeenCalledExactlyOnceWith(withAssists(4), REVISION);
  });
});

describe("the changes not announced", () => {
  it("mark each category new or changed against the live set, and list the changes beside Announce", async () => {
    const drafted = withAssists(5);
    const part: Scoring = { ...drafted, rules: [...drafted.rules, { shape: "perAction", stat: "tackles", values: { all: 1 } }] };
    openScoring({ view: { ...ADMINS_VIEW, draft: { part, savedAt: DRAFT_SAVED_AT } } });
    await openDraftTab();

    const marked = within(await categories()).getAllByRole("button").map((row) => row.textContent);
    expect(marked).toContain(`Assists${changeMarks.changed}5`);
    expect(marked).toContain(`Tackles${changeMarks.new}1`);
    expect(marked).toContain("Own goals−2");
    const announcing = within(screen.getByRole("region", { name: announceWords }));
    expect(announcing.getAllByRole("listitem").map((line) => line.textContent)).toEqual(["Assists: 3 → 5", "Tackles: newly scored, 1 per action"]);
  });
});
