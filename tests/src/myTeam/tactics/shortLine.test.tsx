// My team's Tactics tab with a slot empty (spec/05 `S05.99`): in place of "Leave it" (`S05.91`) it
// says how many men short, and each slot nobody on the bench can play, as the pitch labels it.

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FIRST_RULES } from "../../../../convex/rules/firstRules";
import { leaveItLine } from "../../../../src/myTeam/tactics/standing";
import { leaveItWords, selectionTableLabel } from "../../../../src/myTeam/tactics/words";
import { menShortWords } from "../../../../src/shared/words";
import { TACTICS_GAMEWEEK } from "../../../support/src/tactics.harness";
import { IN_A_442, openTacticsTab } from "../../../support/src/tacticsScreen.harness";

const { squad, lineup } = IN_A_442.tactics;
const LEAVE_IT = leaveItWords(TACTICS_GAMEWEEK);
const DM = { area: "defensiveMidfield" as const, lane: "centre" as const };
const WB = { area: "defensiveMidfield" as const, lane: "left" as const };
// The 4-4-2's centre midfielders, who play the middle of midfield (S06.19), never wing back.
const [cm, otherCm] = lineup.starters.filter(({ area, lane }) => area === "midfield" && lane !== "left" && lane !== "right");
const nine = lineup.starters.filter((starter) => starter !== cm && starter !== otherCm);
const members = (without: readonly number[]) => new Map(squad.filter(({ playerCode }) => !without.includes(playerCode)).map((member) => [member.playerCode, member]));
/** Everyone but `without`, with `playerCode` an AM only: he fills in at CM, and is two rows from WB (S06.26). */
const withAnAm = (playerCode: number, without: readonly number[] = []) => {
  const held = members(without);
  return held.set(playerCode, { ...held.get(playerCode)!, positions: ["CAM"] });
};
const cellOf = ({ area, lane }: { area: typeof DM.area | (typeof cm)["area"]; lane: typeof DM.lane | (typeof cm)["lane"] }) => ({ area, lane });

describe("the line in place of Leave it", () => {
  it("S05.99 names each slot nobody can play, two men short", () => {
    const draft = { ...lineup, starters: nine, bench: [] };
    expect(leaveItLine(LEAVE_IT, draft, members([cm.playerCode, otherCm.playerCode]), FIRST_RULES, [...nine, DM, cellOf(cm)], null)).toBe("Two men short: nobody can play DM or CM."); // one-home-ok: pins the exact words a manager reads
  });

  it("S05.99 a slot a bench man could fill says no nobody can play, only how many short", () => {
    const ten = { ...lineup, starters: [...nine, otherCm], bench: [cm.playerCode] };
    expect(leaveItLine(LEAVE_IT, ten, members([]), FIRST_RULES, [...ten.starters, cellOf(cm)], null)).toBe("A man short."); // one-home-ok: pins the exact words a manager reads
  });

  it("S05.108 a slot a bench man may only fill in at says no nobody can play either", () => {
    // Rudoni's case: an AM on the bench, and a man short at CM.
    const ten = { ...lineup, starters: [...nine, otherCm], bench: [cm.playerCode] };
    expect(leaveItLine(LEAVE_IT, ten, withAnAm(cm.playerCode), FIRST_RULES, [...ten.starters, cellOf(cm)], null)).toBe("A man short."); // one-home-ok: pins the exact words a manager reads
  });

  it("S05.99 says the count once where the toolbar's alert says it", () => {
    const draft = { ...lineup, starters: nine, bench: [otherCm.playerCode] };
    const slots = [...nine, WB, cellOf(otherCm)];
    expect(leaveItLine(LEAVE_IT, draft, withAnAm(otherCm.playerCode, [cm.playerCode]), FIRST_RULES, slots, "Two men short")).toBe("Nobody can play WB."); // one-home-ok: pins the exact words a manager reads
    expect(leaveItLine(LEAVE_IT, { ...draft, starters: [...nine, cm], bench: [otherCm.playerCode] }, members([]), FIRST_RULES, [...nine, cm, cellOf(otherCm)], menShortWords(1))).toBeNull();
  });

  it("S05.99 S05.91 is Leave it with eleven, and nothing while Away mode says nothing", () => {
    expect(leaveItLine(LEAVE_IT, lineup, members([]), FIRST_RULES, lineup.starters, null)).toBe(LEAVE_IT);
    expect(leaveItLine(null, { ...lineup, starters: nine, bench: [] }, members([]), FIRST_RULES, nine, null)).toBeNull();
  });
});

describe("on the Tactics tab", () => {
  const opened = () => screen.findByRole("table", { name: selectionTableLabel });

  it("S05.99 nine starting with nobody for DM or CM names both slots, and no Leave it shows", async () => {
    const without = [cm.playerCode, otherCm.playerCode];
    openTacticsTab({
      tactics: { ...IN_A_442.tactics, squad: squad.filter(({ playerCode }) => !without.includes(playerCode)), lineup: { ...lineup, starters: nine, bench: [], vacated: [{ ...DM, playerCode: otherCm.playerCode }, cm] } },
    });
    await opened();
    expect(screen.getByText("Two men short: nobody can play DM or CM.")).toBeTruthy(); // one-home-ok: pins the exact words a manager reads
    expect(screen.queryByText(LEAVE_IT)).toBeNull();
  });

  it("S05.99 eleven starting brings Leave it back", async () => {
    openTacticsTab(IN_A_442);
    await opened();
    expect(screen.getByText(LEAVE_IT)).toBeTruthy();
    expect(screen.queryByText(/nobody can play/)).toBeNull();
  });

  it("S05.99 a slot a bench man could fill says no nobody can play", async () => {
    openTacticsTab({ tactics: { ...IN_A_442.tactics, lineup: { ...lineup, starters: [...nine, otherCm], bench: [cm.playerCode], vacated: [cm] } } });
    await opened();
    expect(screen.queryByText(/nobody can play/i)).toBeNull();
    expect(screen.queryByText(LEAVE_IT)).toBeNull();
  });
});
