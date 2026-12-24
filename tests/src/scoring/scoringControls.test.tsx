// The rules editor's controls in the Wells look (plate.md, Controls; src/ui/, src/rules/): each
// tick box is a real checkbox its whole row toggles, by pointer or keyboard; the Points keys are a
// radio group the arrow keys move; and Save says when there is nothing to save.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { discardWords } from "../../../src/rules/words";
import { columnWords, everyoneWords, limitWords, saveFixWords, saveLiveAsked, shapeLabel, shapeWords, wholePointsWords } from "../../../src/scoring/words";
import { cancelWords } from "../../../src/shared/controls/words";
import { pressToAsk } from "../../support/src/confirm";
import { box, categories, choose, draftedRule, draftedSet, openNotAnnounced, openScoring, retype, save, saveDraft } from "../../support/src/scoringScreen.harness";

const tickBox = (name: string) => screen.getByRole("checkbox", { name }) as HTMLInputElement;
const saveFixButton = () => screen.getByRole("button", { name: saveFixWords }) as HTMLButtonElement;
/** Live, with one value changed. */
async function openEdited() {
  const app = openScoring();
  await choose("Assists");
  await retype(columnWords.points, everyoneWords, "4");
  return app;
}
const pointsKey = (name: string) => screen.getByRole("radio", { name }) as HTMLInputElement;

describe("a tick box", () => {
  it("toggles from a click on its row, and back from a click on its words", async () => {
    await openNotAnnounced();
    await choose("Assists");
    await userEvent.click(tickBox(limitWords).closest("label")!);
    expect(tickBox(limitWords).checked).toBe(true);

    await userEvent.click(screen.getByText(limitWords));
    expect(tickBox(limitWords).checked).toBe(false);
  });

  it("toggles from the keyboard: Space on the focused box", async () => {
    const app = await openNotAnnounced();
    await categories();
    tickBox(wholePointsWords).focus();
    await userEvent.keyboard(" ");
    expect(tickBox(wholePointsWords).checked).toBe(true);
    await saveDraft();

    expect(draftedSet(app).wholePointsOnly).toBe(true);
  });

  it("stays a real checkbox, its drawn tick hidden from screen readers", async () => {
    await openNotAnnounced();
    await categories();
    const row = tickBox(wholePointsWords).closest("label");

    expect(row?.textContent).toBe(wholePointsWords);
    expect(row?.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("the Points keys", () => {
  it("are one radio group named Points, the rule's own kind chosen", async () => {
    await openNotAnnounced();
    await choose("Assists");

    expect(screen.getByRole("radiogroup", { name: shapeLabel })).toBeTruthy();
    expect(pointsKey(shapeWords.perAction).checked).toBe(true);
    expect(pointsKey(shapeWords.perCount).checked).toBe(false);
    expect(pointsKey(shapeWords.bands).checked).toBe(false);
  });

  it("move the choice with the arrow keys", async () => {
    const app = await openNotAnnounced();
    await choose("Assists");
    pointsKey(shapeWords.perAction).focus();
    await userEvent.keyboard("{ArrowRight}");

    expect(pointsKey(shapeWords.perCount).checked).toBe(true);
    expect(box(columnWords.every, everyoneWords).value).toBe("1");
    await saveDraft();
    expect(draftedRule(app, "assists")?.shape).toBe("perCount");
  });
});

describe("Discard and Save", () => {
  it("with nothing to save: no Discard, and Save disabled in the plain border", async () => {
    openScoring();
    await categories();

    expect(screen.queryByRole("button", { name: discardWords })).toBeNull();
    expect(saveFixButton().disabled).toBe(true);
    expect(saveFixButton().className).toBe("action-idle");
  });

  it("with a change: Discard beside Save, which is the action and enabled", async () => {
    await openEdited();

    expect(screen.getByRole("button", { name: discardWords }).className).toBe("secondary-action");
    expect(saveFixButton().disabled).toBe(false);
    expect(saveFixButton().className).toBe("action");
  });

  it("asks before a live save, as every league takes it at once, and Cancel saves nothing", async () => {
    const app = await openEdited();
    await pressToAsk(saveFixWords, saveLiveAsked);
    await userEvent.click(screen.getByRole("button", { name: cancelWords }));

    expect(app.scoring.save).not.toHaveBeenCalled();
    expect(saveFixButton().disabled).toBe(false);
  });

  it("Discard takes the question with it, so a later edit is asked about afresh", async () => {
    const app = await openEdited();
    await pressToAsk(saveFixWords, saveLiveAsked);
    await userEvent.click(screen.getByRole("button", { name: discardWords }));
    await retype(columnWords.points, everyoneWords, "5");

    expect(screen.queryByText(saveLiveAsked.question)).toBeNull();
    expect(saveFixButton().disabled).toBe(false);
    expect(app.scoring.save).not.toHaveBeenCalled();
  });

  it("Save is disabled while the save is on its way", async () => {
    const app = await openEdited();
    app.scoring.save.mockReturnValueOnce(new Promise(() => {}));
    await save();

    expect(saveFixButton().disabled).toBe(true);
    expect(saveFixButton().className).toBe("action");
  });
});
