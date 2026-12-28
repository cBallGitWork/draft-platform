// The dashboard's Guide tab (spec/23 S23.13; docs/design/approved/admin, Guide): the Guide's sections
// and entries down the left, the open entry on the right, its text saved for managers at once.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { LISTED_FORMATIONS } from "../../../convex/guide/formationEntries";
import { ADMIN_GUIDE_PATH, ADMIN_PATH } from "../../../src/admin/paths";
import { adminTabsLabel, guideTabWords } from "../../../src/admin/words";
import type { GuideSection } from "../../../src/guide/seam";
import { guideEditWords } from "../../../src/admin/guideTab/words";
import { pressAndSayYes } from "../../support/src/confirm";
import { admin, openApp } from "../../support/src/shell.harness";

const entryId = (title: string) => `entry-${title}` as Id<"guideEntries">;
const section = (title: string, entries: readonly string[], formations = false): GuideSection => ({
  sectionId: `section-${title}` as Id<"guideSections">,
  title,
  entries: [
    ...entries.map((entry) => ({ entryId: entryId(entry), title: entry })),
    ...(formations ? LISTED_FORMATIONS.map(({ kind, name }) => ({ formation: { kind, name }, title: name })) : []),
  ],
});

const [FIRST_PRESET] = LISTED_FORMATIONS.filter((each) => each.kind === "preset");
const guide = {
  sections: [section("The basics", ["The table"]), section("Tactics", ["Roles", "Runs"], true)],
  texts: { "The table": "Three for a win.", Roles: "A role is what you tell a starter to do.", [FIRST_PRESET.name]: FIRST_PRESET.text },
};

const openGuideTab = () => openApp(ADMIN_GUIDE_PATH, admin, { guide });
const entryPanel = (title: string) => screen.findByRole("region", { name: title });
/** A section's row, or one of Tactics' formation rows: its name, then how many entries it holds. */
const fold = (name: string) => screen.findByRole("button", { name: new RegExp(`^${name}`) });

describe("the Guide tab", () => {
  it("S23.13: the admin reaches it from the dashboard's tabs, and it opens the first entry", async () => {
    const app = openApp(ADMIN_PATH, admin, { guide });
    await userEvent.click(within(await screen.findByRole("navigation", { name: adminTabsLabel })).getByRole("link", { name: guideTabWords }));
    expect(app.path()).toBe(ADMIN_GUIDE_PATH);
    expect((within(await entryPanel("The table")).getByLabelText(guideEditWords.text) as HTMLTextAreaElement).value).toBe("Three for a win.");
  });

  it("S23.13, S23.15: the admin opens an entry, rewrites its title and text, and Save sends both", async () => {
    const app = openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(screen.getByRole("button", { name: "Roles" }));
    const panel = await entryPanel("Roles");
    expect((within(panel).getByLabelText(guideEditWords.section) as HTMLInputElement).value).toBe("Tactics");
    const title = within(panel).getByLabelText(guideEditWords.title);
    await userEvent.clear(title);
    await userEvent.type(title, "Player roles");
    const text = within(panel).getByLabelText(guideEditWords.text);
    await userEvent.clear(text);
    await userEvent.type(text, "A role moves his points.");
    await userEvent.click(within(panel).getByRole("button", { name: guideEditWords.save }));
    expect(app.guide.edits.editEntry).toHaveBeenCalledWith(entryId("Roles"), "Player roles", "A role moves his points.");
  });

  it("S23.16: a formation's entry is titled by its name, which can't be changed; Save sends its text alone", async () => {
    const app = openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(await fold(guideEditWords.presets));
    await userEvent.click(screen.getByRole("button", { name: FIRST_PRESET.name }));
    const panel = await entryPanel(FIRST_PRESET.name);
    const title = within(panel).getByLabelText(guideEditWords.title) as HTMLInputElement;
    expect(title.readOnly).toBe(true);
    await userEvent.type(title, "Mine");
    expect(title.value).toBe(FIRST_PRESET.name);
    const text = within(panel).getByLabelText(guideEditWords.text);
    await userEvent.clear(text);
    await userEvent.type(text, "Two up top.");
    await userEvent.click(within(panel).getByRole("button", { name: guideEditWords.save }));
    expect(app.guide.edits.editFormationEntry).toHaveBeenCalledWith({ kind: "preset", name: FIRST_PRESET.name }, "Two up top.");
    expect(app.guide.edits.editEntry).not.toHaveBeenCalled();
  });

  it("S23.13: the admin moves an entry down within its section, and the end ones can't go further", async () => {
    const app = openGuideTab();
    await userEvent.click(await fold("Tactics"));
    expect((screen.getByRole("button", { name: guideEditWords.moveUpLabel("Roles") }) as HTMLButtonElement).disabled).toBe(true);
    // Tactics' last row is the Classic sides block (S23.21).
    expect((screen.getByRole("button", { name: guideEditWords.moveDownLabel(guideEditWords.classics) }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.moveDownLabel("Roles") }));
    expect(app.guide.edits.moveEntry).toHaveBeenCalledWith(entryId("Roles"), "section-Tactics", 1);
  });

  it("S23.21: Up on the Formations row moves the whole block above the entry over it", async () => {
    const app = openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.moveUpLabel(guideEditWords.presets) }));
    // Tactics' rows: Roles, Runs, Formations, Classic sides.
    expect(app.guide.edits.moveFormationBlock).toHaveBeenCalledWith("preset", 1);
    expect(app.guide.edits.moveEntry).not.toHaveBeenCalled();
  });

  it("S23.21: Down on the entry over the Formations row moves the block up past it instead", async () => {
    const app = openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.moveDownLabel("Runs") }));
    expect(app.guide.edits.moveFormationBlock).toHaveBeenCalledWith("preset", 1);
    expect(app.guide.edits.moveEntry).not.toHaveBeenCalled();
  });

  it("S23.21: Down on the Formations row moves it under the Classic sides row", async () => {
    const app = openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.moveDownLabel(guideEditWords.presets) }));
    expect(app.guide.edits.moveFormationBlock).toHaveBeenCalledWith("preset", 3);
  });

  it("S23.16: a formation's entry moves only among Tactics' formation entries", async () => {
    const app = openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(await fold(guideEditWords.presets));
    const [, second] = LISTED_FORMATIONS.filter((each) => each.kind === "preset");
    expect((screen.getByRole("button", { name: guideEditWords.moveUpLabel(FIRST_PRESET.name) }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.moveUpLabel(second.name) }));
    expect(app.guide.edits.moveFormationEntry).toHaveBeenCalledWith({ kind: "preset", name: second.name }, 0);
    expect(app.guide.edits.moveEntry).not.toHaveBeenCalled();
  });

  it("S23.17: the admin moves an added entry to the foot of another section", async () => {
    const app = openGuideTab();
    await userEvent.click(await fold("Tactics"));
    const moveTo = screen.getByRole("combobox", { name: guideEditWords.moveToLabel("Roles") });
    expect(within(moveTo).queryByRole("option", { name: "Tactics" })).toBeNull();
    await userEvent.selectOptions(moveTo, "section-The basics");
    expect(app.guide.edits.moveEntry).toHaveBeenCalledWith(entryId("Roles"), "section-The basics", 1);
  });

  it("S23.16: a formation's entry offers no Move to", async () => {
    openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(await fold(guideEditWords.presets));
    expect(screen.queryByRole("combobox", { name: guideEditWords.moveToLabel(FIRST_PRESET.name) })).toBeNull();
    expect(screen.getByRole("combobox", { name: guideEditWords.moveToLabel("Runs") })).toBeTruthy();
  });

  it("S23.13: the admin adds an entry to the open section", async () => {
    const app = openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.addEntry("Tactics") }));
    const panel = await entryPanel(guideEditWords.newEntry);
    await userEvent.type(within(panel).getByLabelText(guideEditWords.title), "Captains");
    await userEvent.type(within(panel).getByLabelText(guideEditWords.text), "There are none.");
    await userEvent.click(within(panel).getByRole("button", { name: guideEditWords.save }));
    expect(app.guide.edits.addEntry).toHaveBeenCalledWith("section-Tactics", "Captains", "There are none.");
    expect(await entryPanel("The table")).toBeTruthy();
  });

  it("S23.13: a new entry half-written keeps its text while another entry is open (#4168)", async () => {
    const app = openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.addEntry("Tactics") }));
    const panel = await entryPanel(guideEditWords.newEntry);
    await userEvent.type(within(panel).getByLabelText(guideEditWords.title), "Waivers");
    await userEvent.type(within(panel).getByLabelText(guideEditWords.text), "They run on Tuesdays.");
    await userEvent.click(screen.getByRole("button", { name: "Roles" }));
    await entryPanel("Roles");
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.addEntry("Tactics") }));

    const back = await entryPanel(guideEditWords.newEntry);
    expect((within(back).getByLabelText(guideEditWords.title) as HTMLInputElement).value).toBe("Waivers");
    expect((within(back).getByLabelText(guideEditWords.text) as HTMLTextAreaElement).value).toBe("They run on Tuesdays.");
    await userEvent.click(within(back).getByRole("button", { name: guideEditWords.save }));
    expect(app.guide.edits.addEntry).toHaveBeenCalledWith("section-Tactics", "Waivers", "They run on Tuesdays.");
  });

  it("S23.13: an edit not saved to an entry stays while another entry is open (#4168)", async () => {
    openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(screen.getByRole("button", { name: "Roles" }));
    const text = within(await entryPanel("Roles")).getByLabelText(guideEditWords.text);
    await userEvent.type(text, " Or not.");
    await userEvent.click(screen.getByRole("button", { name: "The table" }));
    await entryPanel("The table");
    await userEvent.click(screen.getByRole("button", { name: "Roles" }));

    expect((within(await entryPanel("Roles")).getByLabelText(guideEditWords.text) as HTMLTextAreaElement).value).toBe("A role is what you tell a starter to do. Or not.");
  });

  it("S23.13: the admin removes an added entry", async () => {
    const app = openGuideTab();
    await pressAndSayYes(guideEditWords.removeEntry, guideEditWords.removeEntryAsked("The table"), await entryPanel("The table"));
    expect(app.guide.edits.removeEntry).toHaveBeenCalledWith(entryId("The table"));
  });

  it("S23.16: a formation's entry offers no Remove", async () => {
    openGuideTab();
    await userEvent.click(await fold("Tactics"));
    await userEvent.click(await fold(guideEditWords.presets));
    await userEvent.click(screen.getByRole("button", { name: FIRST_PRESET.name }));
    const panel = await entryPanel(FIRST_PRESET.name);
    expect(within(panel).queryByRole("button", { name: guideEditWords.removeEntry })).toBeNull();
  });

  it("S23.13: the admin moves a section, and the end ones can't go further", async () => {
    const app = openGuideTab();
    const up = (await screen.findByRole("button", { name: guideEditWords.moveUpLabel("The basics") })) as HTMLButtonElement;
    expect(up.disabled).toBe(true);
    expect((screen.getByRole("button", { name: guideEditWords.moveDownLabel("Tactics") }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.moveUpLabel("Tactics") }));
    expect(app.guide.edits.moveSection).toHaveBeenCalledWith("section-Tactics", 0);
  });

  it("S23.13: the admin renames a section in place", async () => {
    const app = openGuideTab();
    await userEvent.click(await screen.findByRole("button", { name: guideEditWords.renameLabel("The basics") }));
    const name = screen.getByLabelText(guideEditWords.sectionName("The basics"));
    await userEvent.clear(name);
    await userEvent.type(name, "Starting out{Enter}");
    expect(app.guide.edits.renameSection).toHaveBeenCalledWith("section-The basics", "Starting out");
    expect(await fold("The basics")).toBeTruthy();
  });

  it("S23.13: a refused rename says why and keeps the name being typed", async () => {
    const app = openGuideTab();
    app.guide.edits.renameSection.mockResolvedValue("That section has been removed.");
    await userEvent.click(await screen.findByRole("button", { name: guideEditWords.renameLabel("The basics") }));
    const name = screen.getByLabelText(guideEditWords.sectionName("The basics")) as HTMLInputElement;
    await userEvent.type(name, " again{Enter}");
    expect(await screen.findByText("That section has been removed.")).toBeTruthy();
    expect(name.isConnected && name.value).toBe("The basics again");
  });

  it("S23.13: the admin adds a section at the foot", async () => {
    const app = openGuideTab();
    await userEvent.type(await screen.findByLabelText(guideEditWords.newSectionName), "Draft day");
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.addSection }));
    expect(app.guide.edits.addSection).toHaveBeenCalledWith("Draft day");
    expect((screen.getByLabelText(guideEditWords.newSectionName) as HTMLInputElement).value).toBe("");
  });

  it("S23.14: only an empty section offers Remove section; one with entries says to move or remove them first", async () => {
    const app = openApp(ADMIN_GUIDE_PATH, admin, { guide: { ...guide, sections: [...guide.sections, section("Draft day", [])] } });
    await userEvent.click(await screen.findByRole("button", { name: guideEditWords.removeSectionLabel("Draft day") }));
    expect(app.guide.edits.removeSection).toHaveBeenCalledWith("section-Draft day");
    expect(screen.queryByRole("button", { name: guideEditWords.removeSectionLabel("The basics") })).toBeNull();
    expect(screen.getByText(guideEditWords.notEmpty)).toBeTruthy();
  });

  it("S23.14: a new entry being written closes when its section is removed", async () => {
    const app = openApp(ADMIN_GUIDE_PATH, admin, { guide: { ...guide, sections: [...guide.sections, section("Draft day", [])] } });
    await userEvent.click(await fold("Draft day"));
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.addEntry("Draft day") }));
    await entryPanel(guideEditWords.newEntry);
    app.guide.edits.removeSection.mockImplementation(async () => {
      app.guide.useSections.mockReturnValue(guide.sections);
      return null;
    });
    await userEvent.click(screen.getByRole("button", { name: guideEditWords.removeSectionLabel("Draft day") }));
    expect(await entryPanel("The table")).toBeTruthy();
    expect(screen.queryByRole("region", { name: guideEditWords.newEntry })).toBeNull();
  });

  it("S23.17: Tactics, which holds the formations, offers no Remove section and says it stays", async () => {
    openGuideTab();
    expect(await screen.findByText(guideEditWords.holdsFormations)).toBeTruthy();
    expect(screen.queryByRole("button", { name: guideEditWords.removeSectionLabel("Tactics") })).toBeNull();
  });

  it("S23.13: a refused save says why on the dashboard", async () => {
    const app = openGuideTab();
    app.guide.edits.editEntry.mockResolvedValue("Write the entry first.");
    const panel = await entryPanel("The table");
    await userEvent.click(within(panel).getByRole("button", { name: guideEditWords.save }));
    expect(await within(panel).findByText("Write the entry first.")).toBeTruthy();
  });
});
