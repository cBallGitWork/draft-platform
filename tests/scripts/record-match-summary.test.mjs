// The recorder's summary: the one line each saved poll sums up as, and `--summary` over a folder of
// them. Running the recorder itself is tested in record-match.test.mjs.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { SM_STATE } from "../../convex/football/sportmonks/sportmonksIds.ts";
import { recordedMatch } from "../support/recorded/gw6.payloads.ts";
import { recordedLiveCommentary } from "../support/recorded/live.payloads.ts";
import { summarise } from "../../scripts/record-match.mjs";
import { commentaryChanges, summaryLine } from "../../scripts/record-match-summary.mjs";
import { bodyOf, KICKOFF } from "../support/scripts/recordMatch.harness.mjs";
import { scratchDir } from "../support/scripts/scratchDir.mjs";

const POLLED_AT_KICKOFF = new Date(KICKOFF).toISOString();
const [HULL, EVERTON] = recordedMatch().participants.map(({ id }) => id);

const matchRead = (match) => ({ kind: "match", body: bodyOf(match) });
const sheetsRead = (match) => ({ kind: "teamSheets", body: bodyOf(match) });
const pollOf = (...reads) => ({ polledAt: POLLED_AT_KICKOFF, reads });

test("a finished match's poll sums up as its state, newest line, team stats, home first, and its sheets", () => {
  const match = recordedMatch();
  expect(summaryLine({ polledAt: "2026-10-11T14:58:30.000Z", reads: [matchRead(match), sheetsRead(match)] })).toBe(
    "14:58:30 UTC  |  state 5, clock -  |  commentary: 106, newest 1' \"Match ends, Hull City 2, Everton 2.\" (2855376)  |  " +
      "shots 9-15, on target 5-7, possession 34.8-65.2, corners 7-6, yellows 2-?  |  named 20+20, confirmed true",
  );
});

test("a body it cannot sum up is said, and the rest of the poll still is", () => {
  const saved = pollOf({ kind: "match", body: { message: "No result(s) found" } }, sheetsRead({ id: 1 }));
  expect(summaryLine(saved)).toBe("13:00:00 UTC  |  match UNREADABLE: No result(s) found  |  named 0+0, confirmed not said");
});

test("before kickoff, a poll sums up as no commentary, no team stats and no one named", () => {
  const match = { state_id: SM_STATE.notStarted, comments: [], statistics: [], lineups: [], metadata: [] };
  expect(summaryLine(pollOf(matchRead(match), sheetsRead(match)))).toBe(
    "13:00:00 UTC  |  state 1, clock -  |  commentary: none  |  team stats: none  |  named 0+0, confirmed not said",
  );
});

test("the clock is the minute of the half being played", () => {
  const periods = [{ ticking: false, minutes: 45 }, { ticking: true, minutes: 58 }];
  expect(summaryLine(pollOf(matchRead({ state_id: SM_STATE.secondHalf, periods })))).toContain("|  state 22, clock 58  |");
});

test("a match read with no state says so, and still sums up the rest", () => {
  expect(summaryLine(pollOf(matchRead({ comments: [] })))).toBe(
    "13:00:00 UTC  |  state UNREADABLE (undefined), clock -  |  commentary: none  |  team stats: none",
  );
});

test("a failed read saved with no cause still sums up", () => {
  expect(summaryLine(pollOf({ kind: "match", error: "fetch failed" }))).toBe("13:00:00 UTC  |  match FAILED: fetch failed");
});

const SHEETS_LINE = "UTC  |  named 0+0, confirmed not said";

test("a summary names a cut-off poll file and goes on to the next", () => {
  const dir = scratchDir("record-match-summary-");
  const lines = [];
  vi.spyOn(console, "log").mockImplementation((line) => lines.push(line));
  const sheetsPoll = (polledAt) => JSON.stringify({ polledAt, reads: [sheetsRead({ id: 1 })] });
  writeFileSync(join(dir, "2026-10-11T13-00-00.000Z.json"), sheetsPoll(POLLED_AT_KICKOFF));
  writeFileSync(join(dir, "2026-10-11T13-00-30.000Z.json"), sheetsPoll("2026-10-11T13:00:30.000Z").slice(0, 20));
  writeFileSync(join(dir, "2026-10-11T13-01-00.000Z.json"), sheetsPoll("2026-10-11T13:01:00.000Z"));

  summarise(dir);

  expect(lines).toHaveLength(3);
  expect(lines[0]).toBe(`13:00:00 ${SHEETS_LINE}`);
  expect(lines[1]).toMatch(/^2026-10-11T13-00-30\.000Z\.json UNREADABLE: .+/);
  expect(lines[2]).toBe(`13:01:00 ${SHEETS_LINE}`);
});

/** A match holding only these lines of commentary. */
const matchWith = (...comments) => ({ state_id: SM_STATE.firstHalf, comments });
const line = (id, comment) => ({ id, comment, minute: null, extra_minute: null, order: id });

test("commentary changes count the lines added, gone and changed between two reads", () => {
  const before = matchWith(line(3, "Foul by Hutchinson."), line(2, "Corner."), line(1, "Kick off."));
  const after = matchWith(line(4, "Goal!"), line(2, "Corner, conceded by Morato."), line(1, "Kick off."));

  expect(commentaryChanges(before, after)).toBe("+1 -1 ~1");
  expect(commentaryChanges(after, after)).toBe("+0 -0 ~0");
});

test("a line counts as changed when any part of it differs, not only its text", () => {
  expect(commentaryChanges(matchWith(line(1, "Goal!")), matchWith({ ...line(1, "Goal!"), is_goal: true }))).toBe("+0 -0 ~1");
});

test("commentary changes are unknown when either read has no lines to compare", () => {
  expect(commentaryChanges(undefined, matchWith())).toBeNull();
  expect(commentaryChanges(matchWith(), { id: 1 })).toBeNull();
});

// 49': 42 lines, two gone by full time; full time: 94, the first goal's reworded (live.payloads.ts). Recorded
// from the Premier League's stream, whose lines Sportmonks' text commentary has the words of.
test("from the 49th minute to full time on 23 Oct, 54 lines came, 2 went and the first goal's changed", () => {
  const added = 94 - (42 - 2);
  const linesOf = (moment) => matchWith(...recordedLiveCommentary(moment));
  expect(commentaryChanges(linesOf("withVanished"), linesOf("final"))).toBe(`+${added} -2 ~1`);
});

test("given the match read before it, a poll's line says how the commentary changed", () => {
  const saved = pollOf(matchRead(matchWith(line(1, "Kick off."), { ...line(2, "Corner."), minute: 45, extra_minute: 2 })));
  expect(summaryLine(saved, matchWith(line(1, "Kick off.")))).toContain("|  commentary: 2, newest 45+2' \"Corner.\" (2), +1 -0 ~0  |");
  expect(summaryLine(saved)).toContain("|  commentary: 2, newest 45+2' \"Corner.\" (2)  |");
});

test("a team stat a side has none of is a question mark, not a nought", () => {
  const match = recordedMatch();
  match.statistics = match.statistics.filter((stat) => stat.participant_id === HULL);
  expect(match.participants.map(({ id }) => id)).toEqual([HULL, EVERTON]);
  expect(summaryLine(pollOf(matchRead(match)))).toContain("|  shots 9-?, on target 5-?, ");
});

test("a summary says how the commentary changed from one poll to the next, past a poll whose read failed", () => {
  const dir = scratchDir("record-match-summary-");
  const lines = [];
  vi.spyOn(console, "log").mockImplementation((logged) => lines.push(logged));
  const savePoll = (file, polledAt, read) => writeFileSync(join(dir, file), JSON.stringify({ polledAt, reads: [read] }));
  savePoll("2026-10-11T13-00-00.000Z.json", POLLED_AT_KICKOFF, matchRead(matchWith(line(1, "Kick off."))));
  savePoll("2026-10-11T13-00-30.000Z.json", "2026-10-11T13:00:30.000Z", { kind: "match", error: "fetch failed" });
  savePoll("2026-10-11T13-01-00.000Z.json", "2026-10-11T13:01:00.000Z", matchRead(matchWith(line(2, "Corner."), line(1, "Kick-off."))));

  summarise(dir);

  expect(lines).toEqual([
    "13:00:00 UTC  |  state 2, clock -  |  commentary: 1, newest -' \"Kick off.\" (1)  |  team stats: none",
    "13:00:30 UTC  |  match FAILED: fetch failed",
    "13:01:00 UTC  |  state 2, clock -  |  commentary: 2, newest -' \"Corner.\" (2), +1 -0 ~1  |  team stats: none",
  ]);
});
