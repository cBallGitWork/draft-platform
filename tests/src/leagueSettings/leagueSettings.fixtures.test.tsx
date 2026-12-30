// League settings' Fixtures tab (#1034, docs/design/approved/settings/1440.png): the format (S03.1),
// double gameweeks, the deadline (S03.3) and the table's tie-breaks, moved Up and Down (S03.2),
// saved with the rest of the settings, and no play-off rows until play-offs are built (S12.64). The
// odd team out and games a gameweek are leagueSettings.test.tsx's; the scoring start,
// leagueSettings.scoringStart.test.tsx's.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { LeagueSettings } from "../../../convex/rules/leagueSettingsPart";
import { TABLE_PATH } from "../../../src/frame/menu";
import {
  blankDeadlineWords,
  deadlineLabel,
  doubleGameweekWords,
  formatHint,
  formatWords,
  moveDownLabel,
  moveUpLabel,
  RULES_TITLE,
  swapMatchupsWords,
  tableTitle,
  tieBreaksLabel,
  tieBreakWords,
} from "../../../src/leagueSettings/words";
import { refusalBeside } from "../../support/src/describedBy";
import { REVISION } from "../../support/src/leagueSettings.harness";
import { box, fill, FIRST_SETTINGS, openedSettings, radio, RULES_PAGE, save, savedSettings } from "../../support/src/leagueSettingsScreen.harness";
import { league, managerIn, openApp } from "../../support/src/shell.harness";
import { CHANGES_FROM } from "../../support/src/scoring.harness";

const button = (name: string) => screen.getByRole("button", { name }) as HTMLButtonElement;
const withSettings = (part: Partial<LeagueSettings>) => ({ view: { part: { ...FIRST_SETTINGS, ...part }, revision: REVISION, changesFrom: CHANGES_FROM } });
/** The tie-breaks' names as listed, top first. */
const shownOrder = () =>
  within(screen.getByRole("list", { name: tieBreaksLabel }))
    .getAllByRole("listitem")
    .map((item) => Object.values(tieBreakWords).find((words) => item.textContent?.includes(words)));
/** Every tie-break, in the order the league holds them. */
const THREE = { tieBreaks: ["pointsFor", "headToHead", "pointsAgainst"] } as const satisfies Partial<LeagueSettings>;

describe("the way to the matchup swap (S01.15)", () => {
  const swapLink = () => screen.queryByRole("link", { name: swapMatchupsWords });

  it("opens the Table page from Commissioner in a head-to-head league", async () => {
    await openedSettings();

    expect(swapLink()?.getAttribute("href")).toBe(TABLE_PATH);
  });

  it("isn't there in a total points league, which has no matchups", async () => {
    await openedSettings(withSettings({ format: "totalPoints" }));

    expect(swapLink()).toBeNull();
  });

  it("isn't on the managers' Rules page", async () => {
    openApp(RULES_PAGE, managerIn(league), { leagueSettings: {} });
    await screen.findByRole("heading", { level: 1, name: RULES_TITLE });

    expect(swapLink()).toBeNull();
  });
});

describe("the format and double gameweeks", () => {
  it("open on a new league's, head-to-head with both matches counting, saying when the format locks", async () => {
    await openedSettings();

    expect(radio(formatWords.headToHead).checked).toBe(true);
    expect(radio(doubleGameweekWords.bothMatches).checked).toBe(true);
    expect(screen.getByText(formatHint)).toBeTruthy();
  });

  it("save total points and best match with the rest of the settings", async () => {
    const app = await openedSettings();
    await userEvent.click(radio(formatWords.totalPoints));
    await userEvent.click(radio(doubleGameweekWords.bestMatch));
    await save();

    expect(savedSettings(app)).toEqual({ ...FIRST_SETTINGS, format: "totalPoints", doubleGameweek: "bestMatch" });
  });
});

describe("the deadline", () => {
  it("shows the league's minutes, and saves a change", async () => {
    const app = await openedSettings();
    expect(box(deadlineLabel).value).toBe(String(FIRST_SETTINGS.deadline.minutesBeforeFirstKickoff));
    await fill(deadlineLabel, "90");
    await save();

    expect(savedSettings(app).deadline).toEqual({ minutesBeforeFirstKickoff: 90 });
  });

  it("left empty, isn't sent, and says so beside its box", async () => {
    const app = await openedSettings();
    await fill(deadlineLabel, "");
    await save();

    expect(app.leagueSettings.save).not.toHaveBeenCalled();
    expect(refusalBeside(box(deadlineLabel))).toBe(blankDeadlineWords);
  });
});

describe("the tie-breaks", () => {
  it("list the league's in order, the first's Up and the last's Down off", async () => {
    await openedSettings(withSettings(THREE));

    expect(shownOrder()).toEqual(THREE.tieBreaks.map((tieBreak) => tieBreakWords[tieBreak]));
    expect(button(moveUpLabel(tieBreakWords.pointsFor)).disabled).toBe(true);
    expect(button(moveDownLabel(tieBreakWords.pointsFor)).disabled).toBe(false);
    expect(button(moveDownLabel(tieBreakWords.pointsAgainst)).disabled).toBe(true);
  });

  it("save in the order the commissioner moves them to", async () => {
    const app = await openedSettings(withSettings(THREE));
    await userEvent.click(button(moveUpLabel(tieBreakWords.pointsAgainst)));
    await userEvent.click(button(moveDownLabel(tieBreakWords.pointsFor)));
    const moved = ["pointsAgainst", "pointsFor", "headToHead"] as const;
    expect(shownOrder()).toEqual(moved.map((tieBreak) => tieBreakWords[tieBreak]));
    await save();

    expect(savedSettings(app).tieBreaks).toEqual(moved);
  });
});

describe("the play-offs, which no rule holds yet (S03.6)", () => {
  it("LG-192 S12.64: the Table panel shows no Play-off teams or Play-off legs until play-offs are built", async () => {
    await openedSettings();
    const table = within(screen.getByRole("region", { name: tableTitle }));

    expect(table.queryByText(/play-off/i)).toBeNull();
    expect(table.queryByRole("textbox")).toBeNull();
  });
});
