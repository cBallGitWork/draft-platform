// Player scoring and the rules editor (#30, #354; spec/14, Who owns it, and The rules editor):
// reached from "Your leagues" by anyone in the league, and edited by the admin alone; each category
// in full names with one value, everything else behind a tick box; and the whole set saved from the
// gameweek the server gives, or the reason it wasn't.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import type { Scoring } from "../../../src/scoring/editing";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { gameweekWords } from "../../../src/shared/when/words";
import {
  addWords,
  bandFromWords,
  bandRowWords,
  blankBoxWords,
  boxLabel,
  columnWords,
  everyoneWords,
  fractionsReadWords,
  limitWords,
  loadingWords,
  minutesWords,
  pricingWords,
  readOnlyWords,
  removeCategoryWords,
  savedWords,
  saveFixWords,
  SCORING_TITLE,
  shapeWords,
  wholePointsWords,
} from "../../../src/scoring/words";
import { discardWords, unchangedWords } from "../../../src/rules/words";
import { ADMINS_VIEW, CHANGES_FROM } from "../../support/src/scoring.harness";
import { refusalBeside } from "../../support/src/describedBy";
import { box, categories, choose, draftedSet, openNotAnnounced, openScoring, retype, save, saveDraft, savedSet, SCORING_PAGE } from "../../support/src/scoringScreen.harness";
import { adminSeeing, coCommissioned, commissioner, expectSentToLeagues, league, managerIn, newcomer, openApp, withNoPart } from "../../support/src/shell.harness";

const PAGE = SCORING_PAGE;

describe("reaching Player scoring", () => {
  it.each([
    ["the commissioner", commissioner],
    ["the co-commissioner", managerIn(coCommissioned)],
    ["a manager", managerIn(league)],
    ["the admin, with no part in the league", adminSeeing(withNoPart(league))],
  ])("%s opens it from the league's row on Your leagues", async (_, session) => {
    const app = openApp(LEAGUES_PATH, session);
    await userEvent.click(await screen.findByRole("link", { name: SCORING_TITLE }));

    expect(await screen.findByRole("heading", { level: 1, name: SCORING_TITLE })).toBeTruthy();
    expect(app.path()).toBe(PAGE);
    expect(app.scoring.useScoring).toHaveBeenCalled();
  });

  it("someone with no part in the league is sent back to Your leagues", async () => {
    await expectSentToLeagues(PAGE, newcomer);
  });
});

describe("#354 Done: for everyone but the admin, it shows the rules read only", () => {
  const openAsManager = () => openApp(PAGE, managerIn(league), { scoring: { view: { ...structuredClone(ADMINS_VIEW), canEdit: false } } });

  it("lists the categories and opens one, every control disabled, with nothing to add, remove or save", async () => {
    openAsManager();
    await choose("Assists");

    expect(box(columnWords.points, everyoneWords).value).toBe("3");
    // Disabled by the fieldset around them, so :disabled, not their own `disabled`.
    for (const control of [box(columnWords.points, everyoneWords), screen.getByRole("radio", { name: pricingWords.byArea }), screen.getByRole("radio", { name: shapeWords.perAction })]) {
      expect(control.matches(":disabled")).toBe(true);
    }
    for (const name of [addWords, removeCategoryWords, saveFixWords]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("says whether points can be fractions, and that only the admin changes them", async () => {
    openAsManager();
    await categories();

    expect(screen.getByText(fractionsReadWords)).toBeTruthy();
    expect(screen.getByText(readOnlyWords)).toBeTruthy();
    expect(screen.queryByRole("checkbox", { name: wholePointsWords })).toBeNull();
  });
});

it("shows the admin the values in force on a league's page too, never a waiting patch's (S14.28)", async () => {
  const patched = { ...structuredClone(FIRST_SCORING), rules: FIRST_SCORING.rules.map((rule) => (rule.stat === "assists" ? { ...rule, values: { all: 6 } } : rule)) } as Scoring;
  openApp(PAGE, adminSeeing(withNoPart(league)), { scoring: { view: { ...ADMINS_VIEW, part: patched } } });
  await choose("Assists");

  expect(box(columnWords.points, everyoneWords).value).toBe("3");
});

describe("what it opens on", () => {
  it("lists each category in full names with its one value, or how it's set, the first chosen", async () => {
    openScoring();
    const rows = within(await categories()).getAllByRole("button");

    expect(rows.map((row) => row.textContent)).toEqual([
      "MinutesBands",
      "Goals scoredBy area",
      "Assists3",
      "Clean sheetsBy area",
      "Goals concededBy area",
      "SavesBy area",
      "Penalties saved5",
      "Penalties missed−2",
      "Yellow cards−1",
      "Red cards−3",
      "Own goals−2",
    ]);
    expect(rows[0].getAttribute("aria-current")).toBe("true");
    expect(rows.slice(1).every((row) => !row.hasAttribute("aria-current"))).toBe(true);
  });

  it("opens a category priced the same for all on its one value, everything else behind a tick box", async () => {
    await openNotAnnounced();
    await choose("Assists");

    expect(screen.getByRole("heading", { level: 2, name: "Assists" })).toBeTruthy();
    expect(box(columnWords.points, everyoneWords).value).toBe("3");
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    for (const tick of [limitWords, minutesWords]) {
      expect((screen.getByRole("checkbox", { name: tick }) as HTMLInputElement).checked).toBe(false);
    }
    for (const key of [shapeWords.perAction, pricingWords.all]) expect((screen.getByRole("radio", { name: key }) as HTMLInputElement).checked).toBe(true);
  });

  it("says from which gameweek a change applies, and that nothing has changed yet", async () => {
    openScoring();
    await categories();

    expect(screen.getByText(gameweekWords(CHANGES_FROM))).toBeTruthy();
    expect(screen.getByText(unchangedWords)).toBeTruthy();
    expect((screen.getByRole("button", { name: saveFixWords }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("#30 Done: an edit saves, from the next gameweek", () => {
  it("saves the whole set with the one value changed, and says from when", async () => {
    const app = openScoring();
    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "4");
    await save();

    expect(app.scoring.save).toHaveBeenCalledOnce();
    expect(savedSet(app)).toEqual({
      ...FIRST_SCORING,
      rules: FIRST_SCORING.rules.map((rule) => (rule.stat === "assists" ? { ...rule, values: { all: 4 } } : rule)),
    });
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(savedWords(CHANGES_FROM)));
  });

  it.each([
    "The scoring set can't be saved: the Assists rule is worth 0.25; points are kept in tenths.",
    'The scoring set can\'t be saved: the own stat league:assists has the name "assists", which the catalogue\'s Assists has.',
  ])("shows why the server refused it: %s", async (refusal) => {
    const app = openScoring();
    app.scoring.save.mockResolvedValueOnce(refusal);
    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "0.25");
    await save();

    expect((await screen.findByRole("alert")).textContent).toBe(refusal);
    expect(refusalBeside(box(columnWords.points, everyoneWords))).toBeNull();
  });

  it("refuses a box left without a number itself, naming the category beside the box, and asks the server nothing (#645)", async () => {
    const app = openScoring();
    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "");
    expect(box(columnWords.points, everyoneWords).getAttribute("aria-invalid")).toBe("true");
    await save();

    expect((await screen.findByRole("alert")).textContent).toBe(blankBoxWords("Assists"));
    expect(refusalBeside(box(columnWords.points, everyoneWords))).toBe(blankBoxWords("Assists"));
    expect(app.scoring.save).not.toHaveBeenCalled();
  });

  it("says a refusal for a band's empty box beside that box, the cursor in it (#645)", async () => {
    openScoring();
    await choose("Minutes");
    const from = screen.getByRole("textbox", { name: boxLabel(bandFromWords, bandRowWords(everyoneWords, 2)) });
    await userEvent.clear(from);
    await save();

    expect((await screen.findByRole("alert")).textContent).toBe(blankBoxWords("Minutes"));
    expect(refusalBeside(from)).toBe(blankBoxWords("Minutes"));
    expect(document.activeElement).toBe(from);
  });

  it("a refusal whose box leaves the screen, as another category opens, moves to the save bar (#645)", async () => {
    openScoring();
    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "");
    await save();
    await screen.findByRole("alert");
    await choose("Yellow cards");

    expect(screen.getByRole("alert").textContent).toBe(blankBoxWords("Assists"));
    expect(refusalBeside(box(columnWords.points, everyoneWords))).toBeNull();
  });

  it("a save refused for boxes left without a number opens the first category it names, the cursor in its box (#645)", async () => {
    openScoring();
    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "");
    await choose("Yellow cards");
    await retype(columnWords.points, everyoneWords, "");
    await save();

    expect((await screen.findByRole("alert")).textContent).toBe(blankBoxWords("Assists"));
    expect(refusalBeside(box(columnWords.points, everyoneWords))).toBe(blankBoxWords("Assists"));
    expect(document.activeElement).toBe(box(columnWords.points, everyoneWords));
    expect(within(await categories()).getByRole("button", { current: true }).textContent).toMatch(/^Assists/);
  });

  it("takes Infinity typed in a box for no number, refusing it itself", async () => {
    const app = openScoring();
    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "Infinity");
    expect(box(columnWords.points, everyoneWords).getAttribute("aria-invalid")).toBe("true");
    await save();

    expect((await screen.findByRole("alert")).textContent).toBe(blankBoxWords("Assists"));
    expect(app.scoring.save).not.toHaveBeenCalled();
  });

  it("discards the changes made, back to the set as saved", async () => {
    openScoring();
    await choose("Assists");
    await retype(columnWords.points, everyoneWords, "4");
    await userEvent.click(screen.getByRole("button", { name: discardWords }));

    expect(box(columnWords.points, everyoneWords).value).toBe("3");
    expect(screen.getByText(unchangedWords)).toBeTruthy();
  });

  it("switches whole points only on", async () => {
    const app = await openNotAnnounced();
    await userEvent.click(await screen.findByRole("checkbox", { name: wholePointsWords }));
    await saveDraft();

    expect(draftedSet(app).wholePointsOnly).toBe(true);
  });
});

it("says the scoring is loading while the server answers, to screen readers too", async () => {
  openScoring({ loading: true });
  expect((await screen.findByRole("status")).textContent).toBe(loadingWords);
});
