// Making an own stat in the rules editor (#262; spec/14, Own stats): it joins the set with the
// scoring, is listed by its name, priced like any category, and one that can't be made says why.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { categoryName } from "../../../convex/scoring/categories";
import { statHolding } from "../../../convex/scoring/ownStats";
import {
  addCategoryLabel,
  addPartWords,
  addWords,
  columnWords,
  discardStatWords,
  everyoneWords,
  makeOwnStatWords,
  makeWords,
  ownStatNameLabel,
  ownStatProblemWords,
  ownStatShortCodeLabel,
  partStatLabel,
  partWeightLabel,
  pricingWords,
  removeCategoryWords,
  takenWords,
} from "../../../src/scoring/words";
import { categories, draftedRule, draftedSet, openNotAnnounced, retype, saveDraft } from "../../support/src/scoringScreen.harness";

/** The catalogue stat with this short code. */
const codeHolder = (shortCode: string) => statHolding("shortCode", shortCode)!;
const KEY = "league:tackles_clearances";

/** Opens the maker and types a name and short code, leaving its one stat as it starts. */
async function startMaking(name: string, shortCode: string) {
  await userEvent.click(await screen.findByRole("button", { name: makeOwnStatWords }));
  if (name !== "") await userEvent.type(screen.getByRole("textbox", { name: ownStatNameLabel }), name);
  if (shortCode !== "") await userEvent.type(screen.getByRole("textbox", { name: ownStatShortCodeLabel }), shortCode);
}

/** Tackles + 0.5 × clearances, made. */
async function makeTacklesAndClearances() {
  await startMaking("Tackles + clearances", "T+C");
  await userEvent.selectOptions(screen.getByRole("combobox", { name: partStatLabel(1) }), "Tackles");
  await userEvent.click(screen.getByRole("button", { name: addPartWords }));
  await userEvent.selectOptions(screen.getByRole("combobox", { name: partStatLabel(2) }), "Clearances");
  await retypeWeight(2, "0.5");
  await userEvent.click(screen.getByRole("button", { name: makeWords }));
}

async function retypeWeight(part: number, text: string) {
  await userEvent.clear(screen.getByRole("textbox", { name: partWeightLabel(part) }));
  await userEvent.type(screen.getByRole("textbox", { name: partWeightLabel(part) }), text);
}

describe("making an own stat", () => {
  it("saves it with the set, listed and opened by its name, priced like any category", async () => {
    const app = await openNotAnnounced();
    await makeTacklesAndClearances();

    expect(within(await categories()).getByRole("button", { name: /^Tackles \+ clearances/ })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Tackles + clearances" })).toBeTruthy();
    await userEvent.click(screen.getByRole("radio", { name: pricingWords.byArea }));
    await saveDraft();

    expect(draftedSet(app).ownStats).toEqual([
      { stat: KEY, name: "Tackles + clearances", shortCode: "T+C", parts: [{ stat: "total_tackle", weight: 1 }, { stat: "total_clearance", weight: 0.5 }] },
    ]);
    expect(draftedRule(app, KEY)?.values).toHaveProperty("byArea");
  });

  it("takes negative weights: shots less shots on target", async () => {
    const app = await openNotAnnounced();
    await startMaking("Wayward shots", "WAY");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: partStatLabel(1) }), "Shots");
    await userEvent.click(screen.getByRole("button", { name: addPartWords }));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: partStatLabel(2) }), categoryName("ontarget_scoring_att"));
    await retypeWeight(2, "-1");
    await userEvent.click(screen.getByRole("button", { name: makeWords }));
    await retype(columnWords.points, everyoneWords, "-1");
    await saveDraft();

    expect(draftedSet(app).ownStats?.[0].parts).toEqual([{ stat: "total_scoring_att", weight: 1 }, { stat: "ontarget_scoring_att", weight: -1 }]);
    expect(draftedSet(app).rules.at(-1)?.values).toEqual({ all: -1 });
  });

  it.each([
    ["no name", "", "T+C", ownStatProblemWords.name],
    ["no short code", "Tackles + clearances", "", ownStatProblemWords.shortCode],
  ])("refuses one with %s, saying why, and adds nothing", async (_, name, shortCode, reason) => {
    await openNotAnnounced();
    await startMaking(name, shortCode);
    await userEvent.click(screen.getByRole("button", { name: makeWords }));

    expect((await screen.findByRole("alert")).textContent).toBe(reason);
    expect(within(await categories()).queryByRole("button", { name: /^Tackles \+ clearances/ })).toBeNull();
  });

  it.each([
    ["name", " tackles ", "OWN", takenWords.name()],
    ["short code", "Tackles + clearances", "tkl", takenWords.shortCode("tkl", codeHolder("tkl"))],
  ])("refuses a %s a catalogue stat has as it is typed, beside its box, and makes nothing (#212)", async (field, name, shortCode, reason) => {
    await openNotAnnounced();
    await startMaking(name, shortCode);

    expect(screen.getByText(reason)).toBeTruthy();
    const box = screen.getByRole("textbox", { name: field === "name" ? ownStatNameLabel : ownStatShortCodeLabel });
    expect(box.getAttribute("aria-invalid")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: makeWords }));
    expect(screen.getByRole("button", { name: makeWords })).toBeTruthy();
  });

  it("refuses a short code another of the site's own stats has", async () => {
    await openNotAnnounced();
    await makeTacklesAndClearances();
    await startMaking("Another", "T+C");

    expect(screen.getByText(takenWords.shortCode("T+C", "Tackles + clearances"))).toBeTruthy();
  });

  it("says what it counts, and Discard drops it", async () => {
    await openNotAnnounced();
    await startMaking("Half tackles", "HT");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: partStatLabel(1) }), "Tackles");
    await retypeWeight(1, "0.5");
    expect(screen.getByText("0.5 × Tackles")).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: discardStatWords }));
    expect(screen.queryByRole("button", { name: makeWords })).toBeNull();
    expect(within(await categories()).queryByRole("button", { name: /^Half tackles/ })).toBeNull();
  });

  it("refuses a weight left without a number", async () => {
    await openNotAnnounced();
    await startMaking("Tackles + clearances", "T+C");
    await userEvent.clear(screen.getByRole("textbox", { name: partWeightLabel(1) }));
    await userEvent.click(screen.getByRole("button", { name: makeWords }));

    expect(screen.getByText(ownStatProblemWords.weight)).toBeTruthy();
  });

  it("offers its category again once removed on the draft patch (S14.34: only a patch removes one)", async () => {
    const app = await openNotAnnounced();
    await makeTacklesAndClearances();
    await userEvent.click(screen.getByRole("button", { name: removeCategoryWords }));
    await userEvent.selectOptions(screen.getByRole("combobox", { name: addCategoryLabel }), "Tackles + clearances");
    await userEvent.click(screen.getByRole("button", { name: addWords }));
    await saveDraft();

    const drafted = draftedSet(app);
    expect(drafted.ownStats).toHaveLength(1);
    expect(drafted.rules.find((rule) => rule.stat === KEY)).toEqual({ shape: "perAction", stat: KEY, values: { all: 0 } });
  });
});
