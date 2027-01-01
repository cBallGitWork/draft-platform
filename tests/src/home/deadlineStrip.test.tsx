// League home's title plate and deadline strip (#1976; docs/design/approved/home/1440.png), as Craig
// answered on #1976 (13 Nov 2026): when this gameweek locks, the reader's lineup by its first
// flagged starter, Set or Not set, the next waiver run with his claims waiting, and his place in the
// table, none of them opening anything. `S12.9`, `S12.10`

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { FlaggedStarter } from "../../../convex/home/yourGameweek";
import { DAY_MS, HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { firstRunFrom, latestRunAt } from "../../../convex/waivers/waiverTimes";
import { draftBoxLabel, draftStateWords, lineupBoxLabel, lineupNotSetWords, lineupSetWords, locksLabel, noDraftStartWords, noFigureWords, notFinalInLineWords, seasonBoxLabel, seasonOverWords, stripBoxes, stripLabel, weekdayTimeWords } from "../../../src/home/words";
import { menShortWords } from "../../../src/shared/words";
import { homeFixture, homeRow, quietYours } from "../../support/src/home.harness";
import { withHome } from "../../support/src/homeScreen.harness";
import { league } from "../../support/src/shell.harness";

const gameweekNine = { gameweek: 9, fixtures: [homeFixture("Team 1", "Team 2")], byes: [] };
/** League home in gameweek 9's head-to-heads, the gameweek the strip shows. */
const inNine = { stage: { kind: "season", gameweek: 9 }, thisGameweek: gameweekNine } as const;
const MONDAY_EIGHT = [{ day: "monday", hour: 20, minute: 0 }] as const;
/** Monday's latest 20:00 run made, so none is due when a test runs in the minutes after one (S08.39). */
const mondayMade = { ...quietYours.runState, ranAt: latestRunAt([...MONDAY_EIGHT], Date.now()) };
const flagged = (name: string, availability: FlaggedStarter["availability"], playerCode = name.length) => ({ playerCode, name, availability, kickoff: null });
const boxes = async () => within(await screen.findByRole("list", { name: stripLabel })).getAllByRole("listitem").map((box) => box.textContent);

describe("the title plate and the deadline strip", () => {
  it("S12.84: titles the page with the league, unseen, and the strip reads when it locks, the lineup, claims and the table", async () => {
    const deadline = Date.now() + DAY_MS + 17 * HOUR_MS + 30 * MINUTE_MS;
    withHome({
      ...inNine,
      deadline,
      table: [homeRow(1, "Kroos Control", { points: 19 }), homeRow(2, "Saka Potatoes", { points: 18, mine: true })],
      yours: { ...quietYours, lineup: { gameweek: 9, set: true, starting: 11, flagged: [flagged("Saka", "doubtful"), flagged("Watkins", "out")], lastKickoff: null }, waiverRuns: [...MONDAY_EIGHT], claims: 2 },
    });
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(league.name);
    const [locks, lineup, claims, table] = stripBoxes(locksLabel(9));
    expect(await boxes()).toEqual([
      `${locks} ${weekdayTimeWords(deadline)} in 1d 17h`,
      `${lineup} Saka doubtful and 1 more`,
      `${claims} ${weekdayTimeWords(firstRunFrom([...MONDAY_EIGHT], Date.now())!)}, 2 bids`,
      `${table} 2nd, 18 pts, 1 behind 1st`,
    ]);
    // No outline left in it, and nothing to open.
    const strip = screen.getByRole("list", { name: stripLabel });
    expect(within(strip).queryByRole("img")).toBeNull();
    expect(within(strip).queryByRole("link")).toBeNull();
  });

  it.each([
    ["his name and out", { gameweek: 9, set: true, starting: 11, flagged: [flagged("Watkins", "out")], lastKickoff: null }, "Watkins out"],
    ["his name and doubtful", { gameweek: 9, set: true, starting: 11, flagged: [flagged("Tonali", "doubtful")], lastKickoff: null }, "Tonali doubtful"],
    ["Set with nobody flagged", { gameweek: 9, set: true, starting: 11, flagged: [], lastKickoff: null }, lineupSetWords],
    ["Not set with no lineup saved", { gameweek: 9, set: false, starting: 0, flagged: [], lastKickoff: null }, lineupNotSetWords],
    ["S12.81 two men short with nine men", { gameweek: 9, set: true, starting: 9, flagged: [], lastKickoff: null }, "Two men short"], // one-home-ok: pins the exact words a manager reads
    ["S12.81 a man short with ten men, before a doubtful one", { gameweek: 9, set: true, starting: 10, flagged: [flagged("Tonali", "doubtful")], lastKickoff: null }, menShortWords(1)],
    ["S12.81 Set with eleven men", { gameweek: 9, set: true, starting: 11, flagged: [], lastKickoff: null }, lineupSetWords],
  ])("Your line-up says %s", async (_, lineup, words) => {
    withHome({ ...inNine, yours: { ...quietYours, lineup } });
    expect((await boxes())[1]).toBe(`${stripBoxes(locksLabel(9))[1]} ${words}`);
  });

  it("S08.34 a run after the deadline that brings in changed run times never shows by the old ones", async () => {
    // Monday's 20:00 run comes after the deadline, from when the league has no run times.
    const monday = firstRunFrom([...MONDAY_EIGHT], Date.now())!;
    const deadline = monday - MINUTE_MS;
    withHome({
      ...inNine,
      deadline,
      yours: { ...quietYours, waiverRuns: [...MONDAY_EIGHT], laterWaiverRuns: [{ since: 9, runs: [] }], deadlines: [{ gameweek: 9, deadline }], runState: mondayMade, claims: 2 },
    });
    expect((await boxes())[2]).toBe(`${stripBoxes(locksLabel(9))[2]} ${noFigureWords}`);
  });

  it("S08.34 changed run times show once the next run falls after the deadline that brings them in", async () => {
    const deadline = Date.now() - MINUTE_MS;
    const tuesday = { day: "tuesday", hour: 9, minute: 0 } as const;
    withHome({
      ...inNine,
      deadline,
      yours: { ...quietYours, waiverRuns: [...MONDAY_EIGHT], laterWaiverRuns: [{ since: 9, runs: [tuesday] }], deadlines: [{ gameweek: 9, deadline }], claims: 2 },
    });
    expect((await boxes())[2]).toBe(`${stripBoxes(locksLabel(9))[2]} ${weekdayTimeWords(firstRunFrom([tuesday], deadline)!)}, 2 bids`);
  });

  it.each([
    ["locks before the next run", () => firstRunFrom([...MONDAY_EIGHT], Date.now())! - MINUTE_MS, []],
    ["is under way", () => Date.now() - DAY_MS, [9]],
  ])("S08.11 while the gameweek %s, bids settle after its last match, as Claims says", async (_, deadlineNow, underWay) => {
    const deadline = deadlineNow();
    withHome({ ...inNine, deadline, yours: { ...quietYours, waiverRuns: [...MONDAY_EIGHT], deadlines: [{ gameweek: 9, deadline }], runState: { ...mondayMade, underWay }, claims: 2 } });
    expect((await boxes())[2]).toBe(`${stripBoxes(locksLabel(9))[2]} After GW9's last match, 2 bids`); // one-home-ok: pins the exact words a manager reads
  });

  it("once a run is made, even in its own minute, the box says when the next one settles", async () => {
    const runs = [...MONDAY_EIGHT, { day: "tuesday", hour: 9, minute: 0 }] as const;
    const made = firstRunFrom([...runs], Date.now())!;
    withHome({ ...inNine, yours: { ...quietYours, waiverRuns: [...runs], runState: { ...quietYours.runState, ranAt: made }, claims: 2 } });
    expect((await boxes())[2]).toBe(`${stripBoxes(locksLabel(9))[2]} ${weekdayTimeWords(firstRunFrom([...runs], made + 1)!)}, 2 bids`);
  });

  it("S08.39 a run its time has passed is still the one the box names, until it is made", async () => {
    const due = latestRunAt([...MONDAY_EIGHT], Date.now())!;
    withHome({ ...inNine, yours: { ...quietYours, waiverRuns: [...MONDAY_EIGHT], runState: { ...quietYours.runState, ranAt: due - WEEK_MS }, claims: 2 } });
    expect((await boxes())[2]).toBe(`${stripBoxes(locksLabel(9))[2]} ${weekdayTimeWords(due)}, 2 bids`);
  });

  it("S08.11 once the gameweek's last match is over, the box says when bids settle", async () => {
    const deadline = Date.now() - DAY_MS;
    withHome({ ...inNine, deadline, yours: { ...quietYours, waiverRuns: [...MONDAY_EIGHT], deadlines: [{ gameweek: 9, deadline }], claims: 2 } });
    expect((await boxes())[2]).toBe(`${stripBoxes(locksLabel(9))[2]} ${weekdayTimeWords(firstRunFrom([...MONDAY_EIGHT], Date.now())!)}, 2 bids`);
  });

  it("on top of the table, says how far ahead of 2nd", async () => {
    withHome({ ...inNine, table: [homeRow(1, "Saka Potatoes", { points: 21, mine: true }), homeRow(2, "Kroos Control", { points: 18 })] });
    expect((await boxes())[3]).toBe(`${stripBoxes(locksLabel(9))[3]} 1st, 21 pts, 3 ahead of 2nd`);
  });

  it("in total points, the Table box has only place and points", async () => {
    withHome({ format: "totalPoints", ...inNine, table: [homeRow(1, "Kroos Control", { points: 40 }), homeRow(2, "Saka Potatoes", { points: 30, mine: true })] });
    expect((await boxes())[3]).toBe(`${stripBoxes(locksLabel(9))[3]} 2nd, 30 pts`);
  });

  it("S10.30 says his place and points aren't final while the gameweek is being played", async () => {
    withHome({ ...inNine, tableLive: true, table: [homeRow(1, "Kroos Control", { points: 3 }), homeRow(2, "Saka Potatoes", { points: 0, mine: true })] });
    expect((await boxes())[3]).toBe(`${stripBoxes(locksLabel(9))[3]} 2nd, 0 pts, 3 behind 1st, ${notFinalInLineWords}`);
  });

  it.each([[1, "1 pt"], [0, "0 pts"], [2, "2 pts"]])("S12.87 counts %i as %s", async (points, words) => { // one-home-ok: pins the exact words a manager reads
    withHome({ format: "totalPoints", stage: { kind: "season", gameweek: 9 }, thisGameweek: null, table: [homeRow(1, "Saka Potatoes", { points, mine: true })] });
    expect((await boxes())[3]).toBe(`${stripBoxes(locksLabel(9))[3]} 1st, ${words}`);
  });

  it("for someone running no team, with no deadline yet, every box reads —", async () => {
    withHome({ ...inNine, deadline: null, yours: null, table: [homeRow(1, "Kroos Control"), homeRow(2, "Saka Potatoes")] });
    expect(await boxes()).toEqual(stripBoxes(locksLabel(9)).map((box) => `${box} ${noFigureWords}`));
  });

  it("S12.22 before the draft, the first box says when it starts and the strip shows with no gameweek drawn", async () => {
    const startsAt = Date.now() + 2 * DAY_MS + 3 * HOUR_MS + 30 * MINUTE_MS;
    withHome({ format: "totalPoints", stage: { kind: "draft", startsAt }, thisGameweek: null, yours: null, table: [] });
    expect(await boxes()).toEqual([`${draftBoxLabel} ${weekdayTimeWords(startsAt)} in 2d 3h`, ...stripBoxes(draftBoxLabel).slice(1).map((box) => `${box} ${noFigureWords}`)]);
  });

  it("S12.79 before the draft with no start set, the first box says so in words", async () => {
    withHome({ stage: { kind: "draft", startsAt: null }, thisGameweek: gameweekNine });
    expect((await boxes())[0]).toBe(`${draftBoxLabel} ${noDraftStartWords}`);
  });

  it.each(["live", "paused", "ending"] as const)("S12.22 once the draft has started, the first box says it is %s as the draft room does, with no time", async (state) => {
    withHome({ stage: { kind: "drafting", state }, thisGameweek: null, yours: null, table: [] });
    expect((await boxes())[0]).toBe(`${draftBoxLabel} ${draftStateWords[state]}`);
  });

  it("S12.22 in a gameweek, the first box says when it locks", async () => {
    const deadline = Date.now() + HOUR_MS + 30 * MINUTE_MS;
    withHome({ ...inNine, deadline });
    expect((await boxes())[0]).toBe(`${locksLabel(9)} ${weekdayTimeWords(deadline)} in 1h 30m`);
  });

  it("S12.22 in total points, with no head-to-heads drawn, the strip still says when this gameweek locks", async () => {
    const deadline = Date.now() + HOUR_MS + 30 * MINUTE_MS;
    withHome({
      format: "totalPoints",
      stage: { kind: "season", gameweek: 9 },
      thisGameweek: null,
      deadline,
      yours: { ...quietYours, lineup: { ...quietYours.lineup!, gameweek: 9 } },
      table: [homeRow(1, "Kroos Control", { points: 40 }), homeRow(2, "Saka Potatoes", { points: 30, mine: true })],
    });
    const [, lineup, claims, table] = stripBoxes(locksLabel(9));
    expect(await boxes()).toEqual([`${locksLabel(9)} ${weekdayTimeWords(deadline)} in 1h 30m`, `${lineup} ${lineupNotSetWords}`, `${claims} ${noFigureWords}`, `${table} 2nd, 30 pts`]);
  });

  it("S12.22 in total points once the season is over, the first box says so", async () => {
    withHome({ format: "totalPoints", stage: { kind: "over" }, thisGameweek: null, deadline: Date.now() - DAY_MS });
    expect((await boxes())[0]).toBe(`${seasonBoxLabel} ${seasonOverWords}`);
  });

  it("S12.22 S12.10 once this gameweek's deadline has passed, the first box counts down to the next one's", async () => {
    const next = Date.now() + DAY_MS + 30 * MINUTE_MS;
    withHome({ stage: { kind: "season", gameweek: 9 }, thisGameweek: gameweekNine, deadline: Date.now() - 6 * DAY_MS, nextDeadline: { gameweek: 10, deadline: next } });
    expect((await boxes())[0]).toBe(`${locksLabel(10)} ${weekdayTimeWords(next)} in 1d 0h`);
  });

  describe("S12.22 S12.16 Your line-up names its gameweek where the first box counts down to another's (#4533)", () => {
    /** Taken when each test runs, not when the file loads, so a slow run can't eat into the countdown (#4763). */
    const passed = () => ({ stage: { kind: "season", gameweek: 9 }, thisGameweek: gameweekNine, deadline: Date.now() - DAY_MS, nextDeadline: { gameweek: 10, deadline: Date.now() + DAY_MS + 30 * MINUTE_MS } }) as const;
    const inGameweek = (gameweek: number) => ({ ...quietYours, lineup: { gameweek, set: true, starting: 11, flagged: [flagged("Dibling", "out")], lastKickoff: null } });

    it("locked with a starter still to come, the box keeps gameweek 9's line-up and says so beside GW10's deadline", async () => {
      const now = passed();
      withHome({ ...now, yours: inGameweek(9) });
      expect((await boxes()).slice(0, 2)).toEqual([`${locksLabel(10)} ${weekdayTimeWords(now.nextDeadline.deadline)} in 1d 0h`, `${lineupBoxLabel(9)} Dibling out`]);
    });

    it("once it has moved on to gameweek 10's line-up, the box reads Your line-up again", async () => {
      withHome({ ...passed(), yours: inGameweek(10) });
      expect((await boxes())[1]).toBe(`${stripBoxes(locksLabel(10))[1]} Dibling out`);
    });

    it("before the league's first gameweek, beside an earlier deadline still to come, the box names the league's", async () => {
      withHome({ stage: { kind: "season", gameweek: 22 }, thisGameweek: gameweekNine, deadline: Date.now() + 8 * DAY_MS, nextDeadline: { gameweek: 21, deadline: Date.now() + DAY_MS }, yours: inGameweek(22) });
      expect((await boxes())[1]).toBe(`${lineupBoxLabel(22)} Dibling out`);
    });

    it("once the season is over, the box reads Your line-up", async () => {
      withHome({ stage: { kind: "over" }, thisGameweek: gameweekNine, deadline: Date.now() - DAY_MS, yours: inGameweek(38) });
      expect((await boxes())[1]).toBe(`${stripBoxes(seasonBoxLabel)[1]} Dibling out`);
    });
  });

  it("S12.22 S13.16 before the league's first gameweek has begun, the first box counts down to an earlier gameweek's deadline still to come", async () => {
    const [earlier, first] = [Date.now() + DAY_MS + 30 * MINUTE_MS, Date.now() + 8 * DAY_MS];
    withHome({ stage: { kind: "season", gameweek: 9 }, thisGameweek: gameweekNine, deadline: first, nextDeadline: { gameweek: 8, deadline: earlier } });
    expect((await boxes())[0]).toBe(`${locksLabel(8)} ${weekdayTimeWords(earlier)} in 1d 0h`);
  });

  it("S12.38 once this gameweek's deadline has passed and the next has no kickoff time yet, the first box names the next with a dash", async () => {
    withHome({ stage: { kind: "season", gameweek: 9 }, thisGameweek: gameweekNine, deadline: Date.now() - DAY_MS, nextDeadline: { gameweek: 10, deadline: null } });
    expect((await boxes())[0]).toBe(`${locksLabel(10)} ${noFigureWords}`);
  });

  it("S12.22 in the last gameweek, with no deadline to come, the first box keeps its own with no countdown", async () => {
    const passed = Date.now() - DAY_MS;
    withHome({ stage: { kind: "season", gameweek: 9 }, thisGameweek: gameweekNine, deadline: passed, nextDeadline: null });
    expect((await boxes())[0]).toBe(`${locksLabel(9)} ${weekdayTimeWords(passed)}`);
  });

  it("S12.22 once the season is over, the first box says so and the strip keeps its four boxes", async () => {
    withHome({ stage: { kind: "over" }, thisGameweek: gameweekNine, deadline: Date.now() - DAY_MS, yours: null, table: [] });
    expect(await boxes()).toEqual([`${seasonBoxLabel} ${seasonOverWords}`, ...stripBoxes(seasonBoxLabel).slice(1).map((box) => `${box} ${noFigureWords}`)]);
  });

  it("with no gameweek drawn, has neither the gameweek nor the strip", async () => {
    withHome({ stage: { kind: "season", gameweek: null }, thisGameweek: null });
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(league.name);
    expect(screen.queryByRole("list", { name: stripLabel })).toBeNull();
  });
});
