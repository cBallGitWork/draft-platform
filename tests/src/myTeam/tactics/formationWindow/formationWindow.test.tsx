// The formation window, against its approved picture (docs/design/approved/team/, "The formation
// window"; #1159): each group's heading and its sample mark, the tiles' parts, the preview's lines
// in the picture's order, and the Save preset… tile on Your presets.

import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  appliesPlanWords,
  CLASSIC_FORMATIONS,
  classicFormationsLine,
  descriptionPlaceholder,
  inUseWords,
  modernPlaceholder,
  sampleTextWords,
  savePresetLine,
  savePresetWords,
  subtitlePlaceholder,
  unlocksHead,
  costsWords,
  gainsHead,
  losesHead,
  noRolesChangedWords,
  WINDOW_TITLE,
  YOUR_PRESETS,
  yourPresetsLine,
} from "../../../../../src/myTeam/tactics/formationWindow/words";
import { FIRST_CLASSIC_FORMATIONS } from "../../../../../convex/lineup/classicFormations";
import { presetDescriptionOf, TWO_AT_THE_BACK } from "../../../../../convex/lineup/presets";
import { allFormationsWords } from "../../../../../src/myTeam/tactics/words";
import { planSlotsOf } from "../../../../../src/myTeam/tactics/savedPlans";
import { OPEN_PICKED } from "../../../../support/src/tactics.harness";
import { IN_A_442, openedPitch } from "../../../../support/src/tacticsScreen.harness";

/** The window, opened from All formations; with `in442`, over a side standing in the 4-4-2. */
const opened = async (in442 = false) => {
  await openedPitch(in442 ? IN_A_442 : undefined);
  await userEvent.click(screen.getByRole("button", { name: allFormationsWords }));
  return within(screen.getByRole("region", { name: WINDOW_TITLE }));
};

const headingOf = (name: string) => screen.getByRole("heading", { level: 3, name: new RegExp(`^${name}`) });

describe("the formation window", () => {
  it("heads Your presets and the Classics with their line and sample mark, as drawn", async () => {
    await opened();
    await userEvent.click(screen.getByRole("button", { name: `${YOUR_PRESETS}0` }));
    // A manager's own presets are real names now (#992): no sample mark.
    expect(headingOf(YOUR_PRESETS).textContent).toBe(`${YOUR_PRESETS}${yourPresetsLine}`);
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${CLASSIC_FORMATIONS}`) }));
    expect(headingOf(CLASSIC_FORMATIONS).textContent).toBe(`${CLASSIC_FORMATIONS}${classicFormationsLine}${sampleTextWords}`);
  });

  it("shows the Save preset… tile on Your presets, in place, its line under its name", async () => {
    await opened();
    await userEvent.click(screen.getByRole("button", { name: `${YOUR_PRESETS}0` }));
    expect(screen.getByRole("button", { name: `${savePresetWords}${savePresetLine}` })).toBeTruthy();
  });

  it("says a preset holds both team instructions wherever it says what one holds, but for one saved before they were (S05.12)", async () => {
    const [{ name: formation, cells }] = IN_A_442.tactics.presets;
    const slots = planSlotsOf({ starters: cells.map((cell, index) => ({ playerCode: index + 1, ...cell })), bench: [] });
    await openedPitch({ ...IN_A_442, plans: [{ name: "Safe", slots, instructions: OPEN_PICKED }, { name: "Old", slots }] });
    await userEvent.click(screen.getByRole("button", { name: allFormationsWords }));
    const window = within(screen.getByRole("region", { name: WINDOW_TITLE }));
    await userEvent.click(window.getByRole("button", { name: `${YOUR_PRESETS}2` }));
    for (const line of [yourPresetsLine, savePresetLine, classicFormationsLine]) expect(line).toMatch(/instructions/);
    await userEvent.click(window.getByRole("radio", { name: "Safe" }));
    expect(window.getByText(appliesPlanWords(formation, true)).textContent).toMatch(/both team instructions/);
    await userEvent.click(window.getByRole("radio", { name: "Old" }));
    expect(window.getByText(appliesPlanWords(formation, false)).textContent).not.toMatch(/instruction/);
  });

  it("gives each tile its name, its formation's tag, a subtitle waiting on Craig's words, its description and In use (S05.61)", async () => {
    const window = await opened(true);
    const tile = within(window.getByRole("radio", { name: "4-4-2" }));
    expect(tile.getAllByText("4-4-2")).toHaveLength(2);
    expect(tile.getByRole("img", { name: subtitlePlaceholder("4-4-2") })).toBeTruthy();
    expect(tile.getByText(presetDescriptionOf("4-4-2")!)).toBeTruthy();
    expect(tile.queryByRole("img", { name: descriptionPlaceholder("4-4-2") })).toBeNull();
    expect(tile.getByText(inUseWords)).toBeTruthy();
    expect(within(window.getByRole("radio", { name: "4-3-3" })).queryByText(inUseWords)).toBeNull();
  });

  it("shows the picked preset's description on its preview (S05.61)", async () => {
    const window = await opened(true);
    expect(window.getAllByText(presetDescriptionOf("4-4-2")!)).toHaveLength(2);
  });

  it("shows a classic formation's description on its tile and its preview (S05.61)", async () => {
    const window = await opened();
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${CLASSIC_FORMATIONS}`) }));
    const [classic] = FIRST_CLASSIC_FORMATIONS;
    await userEvent.click(window.getByRole("radio", { name: classic.name }));
    expect(within(window.getByRole("radio", { name: classic.name })).getByText(classic.description)).toBeTruthy();
    expect(window.getAllByText(classic.description)).toHaveLength(2);
  });

  it("S23.7 S05.61: shows the admin's held edit to a description, on the tile and the preview, at once", async () => {
    const app = await openedPitch(IN_A_442);
    await userEvent.click(screen.getByRole("button", { name: allFormationsWords }));
    const window = within(screen.getByRole("region", { name: WINDOW_TITLE }));
    act(() => app.myTeam.descriptionsHeld([{ kind: "preset", name: "4-4-2", text: "Two banks of four, Craig's words." }]));
    expect(window.getAllByText("Two banks of four, Craig's words.")).toHaveLength(2);
    expect(window.queryByText(presetDescriptionOf("4-4-2")!)).toBeNull();
    // An unedited one keeps Claude's.
    expect(window.getByText(presetDescriptionOf("4-3-3")!)).toBeTruthy();
  });

  /** The line beside a head of the preview's. */
  const lineOf = (window: Awaited<ReturnType<typeof opened>>, head: string) => window.getByText(head).nextElementSibling!.textContent;

  it("lists the preview's lines in the picture's order, Plus and Minus the roles it brings in and leaves out", async () => {
    const window = await opened(true);
    expect(window.getAllByRole("term").map((term) => term.textContent)).toEqual(["Applies", "Plus", "Minus", "Instructions", "Costs"]);
    // The formation in use keeps every role.
    expect(lineOf(window, gainsHead)).toBe(noRolesChangedWords);
    expect(lineOf(window, losesHead)).toBe(noRolesChangedWords);
    await userEvent.click(window.getByRole("radio", { name: "4-3-3" }));
    expect(lineOf(window, gainsHead)).not.toBe(noRolesChangedWords);
    expect(lineOf(window, losesHead)).not.toBe(noRolesChangedWords);
  });

  it("names the two team instructions he'd play on, and Costs what the back line scores in place of the site's (S05.19)", async () => {
    const window = await opened();
    const instructions = window.getByText(unlocksHead).nextElementSibling!;
    expect([...instructions.children].map((line) => line.textContent)).toEqual(["Play out from the back", "Keep it tight early"]);
    expect(costsWords(null)).toBe("None");
    expect(costsWords(TWO_AT_THE_BACK)).toBe("Keeper and defenders: clean sheet +3, −1 for every goal let in");
  });

  it("says each placeholder is to come, as the approved picture does (#3331)", () => {
    for (const words of [subtitlePlaceholder("4-4-2"), descriptionPlaceholder("4-4-2"), modernPlaceholder]) {
      expect(words).toMatch(/: to come$/);
    }
  });
});
