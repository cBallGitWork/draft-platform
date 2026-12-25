// The picked goal beside its match on the Matches tab (#3967, part of #2335; spec/07 S07.11, S07.18,
// S07.19, S07.20; docs/design/approved/admin-matches/1440-goal.png and 1440-goal-given.png).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { giveBackWords, goalTitle, ownGoalChoiceWords, ownGoalPickWords, pickGoalLabel, saveWords, sportmonksNote, whoScoredWords, winningGoalWords } from "../../../src/admin/matchesTab/words";
import { ADMIN_MATCHES_PATH } from "../../../src/admin/paths";
import type { GameweekMatch, PlayedMatch } from "../../../src/admin/seam";
import { admin, openApp } from "../../support/src/shell.harness";

const ARSENAL_CHELSEA: GameweekMatch = { fixtureCode: 141, match: "Arsenal v Chelsea", kickoff: Date.parse("2026-12-06T12:30:00Z"), score: null, move: null };
const [SAKA, HAVERTZ, PALMER] = [
  { playerCode: 11, name: "Bukayo Saka", position: "W" as const },
  { playerCode: 12, name: "Kai Havertz", position: "ST" as const },
  { playerCode: 21, name: "Cole Palmer", position: "CAM" as const },
];
const FULL_MATCH = { started: true, minutes: 90, goals: 0, assists: 0, sources: { minutes: "sportmonks", goals: "sportmonks", assists: "sportmonks" } as const, noStats: false, newer: false };
const scored = ({ playerCode, name }: { playerCode: number; name: string }) => ({ playerCode, name });
type Goal = PlayedMatch["goals"][number];
/** Saka's goal on 67', the winner of a 1–0 (1440-goal.png). */
const SAKAS_GOAL: Goal = {
  eventId: 7,
  minute: "67'",
  clubCode: 1,
  scorer: scored(SAKA),
  ownGoal: false,
  sportmonks: scored(SAKA),
  moved: false,
  winner: true,
  answer: { men: [SAKA, HAVERTZ], otherMen: [PALMER], canWin: true },
};
/** The same goal given to Havertz (1440-goal-given.png). */
const GIVEN: Goal = { ...SAKAS_GOAL, scorer: scored(HAVERTZ), moved: true };

function openGoal(goal: Goal, { locked = false, goals = [goal] }: { locked?: boolean; goals?: Goal[] } = {}) {
  const match: PlayedMatch = {
    state: locked ? "locked" : "provisional",
    locksAt: null,
    goals,
    sides: [
      { clubCode: 1, name: "Arsenal", marks: { noStats: 0, newer: 0 }, men: [SAKA, HAVERTZ].map((man) => ({ ...FULL_MATCH, ...man })) },
      { clubCode: 2, name: "Chelsea", marks: { noStats: 0, newer: 0 }, men: [{ ...FULL_MATCH, ...PALMER }] },
    ],
  };
  return openApp(ADMIN_MATCHES_PATH, admin, { admin: { gameweekMatches: [ARSENAL_CHELSEA], playedMatches: { [ARSENAL_CHELSEA.fixtureCode]: match } } }).admin;
}

/** Presses the goal's scorer in the match's goals and gives back the goal's panel. */
async function pickGoal(goal: Goal) {
  await userEvent.click(await screen.findByRole("button", { name: pickGoalLabel(goal.scorer!.name, goal.minute) }));
  return within(screen.getByRole("region", { name: goalTitle(goal.scorer!.name, goal.minute) }));
}

describe("a goal on the Matches tab", () => {
  it("S07.18: a goal opens who scored it, Sportmonks' scorer named beside him, and Save muted", async () => {
    openGoal(SAKAS_GOAL);
    const panel = await pickGoal(SAKAS_GOAL);
    const who = panel.getByRole("radiogroup", { name: whoScoredWords });
    expect((within(who).getByRole("radio", { name: new RegExp(SAKA.name) }) as HTMLInputElement).checked).toBe(true);
    expect(within(who).getByText(SAKA.name).parentElement?.textContent).toContain(sportmonksNote);
    expect((panel.getByRole("button", { name: saveWords }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("S07.18: picking another man on its side and saving gives him the goal", async () => {
    const seam = openGoal(SAKAS_GOAL);
    const panel = await pickGoal(SAKAS_GOAL);
    await userEvent.click(panel.getByRole("radio", { name: new RegExp(HAVERTZ.name) }));
    await userEvent.click(panel.getByRole("button", { name: saveWords }));
    expect(seam.moveGoal).toHaveBeenCalledWith(ARSENAL_CHELSEA.fixtureCode, SAKAS_GOAL.eventId, HAVERTZ.playerCode);
  });

  it("S07.18: an own goal picks the man from the other side", async () => {
    const seam = openGoal(SAKAS_GOAL);
    const panel = await pickGoal(SAKAS_GOAL);
    await userEvent.click(panel.getByRole("radio", { name: ownGoalChoiceWords }));
    expect((panel.getByRole("button", { name: saveWords }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.selectOptions(panel.getByRole("combobox", { name: ownGoalPickWords("Chelsea") }), PALMER.name);
    await userEvent.click(panel.getByRole("button", { name: saveWords }));
    expect(seam.makeOwnGoal).toHaveBeenCalledWith(ARSENAL_CHELSEA.fixtureCode, SAKAS_GOAL.eventId, PALMER.playerCode);
  });

  it("S07.20: an own goal offers no winning goal tick", async () => {
    openGoal(SAKAS_GOAL);
    const panel = await pickGoal(SAKAS_GOAL);
    expect(panel.getByRole("checkbox", { name: winningGoalWords })).toBeTruthy();
    await userEvent.click(panel.getByRole("radio", { name: ownGoalChoiceWords }));
    expect(panel.queryByRole("checkbox", { name: winningGoalWords })).toBeNull();
  });

  it("S07.20: a goal that can't win, as in a draw, offers no winning goal tick", async () => {
    const drawn = { ...SAKAS_GOAL, winner: false, answer: { ...SAKAS_GOAL.answer!, canWin: false } };
    openGoal(drawn);
    expect((await pickGoal(drawn)).queryByRole("checkbox", { name: winningGoalWords })).toBeNull();
  });

  it("S07.11: ticking another goal as the winner saves the tick, which comes off the goal that had it", async () => {
    const earlier: Goal = { ...SAKAS_GOAL, eventId: 6, minute: "23'", scorer: scored(HAVERTZ), sportmonks: scored(HAVERTZ), winner: false };
    const seam = openGoal(earlier, { goals: [earlier, SAKAS_GOAL] });
    const panel = await pickGoal(earlier);
    await userEvent.click(panel.getByRole("checkbox", { name: winningGoalWords }));
    await userEvent.click(panel.getByRole("button", { name: saveWords }));
    expect(seam.tickWinningGoal).toHaveBeenCalledWith(ARSENAL_CHELSEA.fixtureCode, earlier.eventId);
  });

  it("S07.18: a goal given away shows its new scorer in the admin's ink, and gives it back to Sportmonks' scorer", async () => {
    const seam = openGoal(GIVEN);
    const scorerCell = (await screen.findByRole("button", { name: pickGoalLabel(HAVERTZ.name, GIVEN.minute) })).closest("td");
    expect(scorerCell?.className).toContain("text-overridden");
    const panel = await pickGoal(GIVEN);
    await userEvent.click(panel.getByRole("button", { name: giveBackWords(SAKA.name) }));
    expect(seam.giveGoalBack).toHaveBeenCalledWith(ARSENAL_CHELSEA.fixtureCode, GIVEN.eventId);
  });

  it("S07.19: once the match has locked the panel only shows the goal", async () => {
    openGoal(GIVEN, { locked: true });
    const panel = await pickGoal(GIVEN);
    expect((panel.getByRole("radio", { name: new RegExp(HAVERTZ.name) }) as HTMLInputElement).disabled).toBe(true);
    expect(panel.queryByRole("button", { name: saveWords })).toBeNull();
    expect(panel.queryByRole("button", { name: giveBackWords(SAKA.name) })).toBeNull();
  });
});
