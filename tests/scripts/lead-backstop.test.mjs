import { describe, expect, test } from "vitest";
import { runLeadStep, workflowEnv } from "../support/scripts/lead.harness.mjs";

// The nights GitHub's schedule doesn't start the tests, the lead does, and the bots' seasons with them
// (#3077): from 24 Dec 2026 they had never once played on main, as only a scheduled run set them off.

const GAP_HOURS = Number(workflowEnv.NIGHTLY_GAP_HOURS);
const REST_HOURS = Number(workflowEnv.NIGHT_REST_HOURS);
const AFTERNOON = "2026-12-26T14:00:00Z";
const BEFORE_THE_MOVE = "2026-12-26T05:19:00Z";
const BOTH = ["verify.yml", "season.yml"];

/** The workflows a pass at `now` starts, after a last full run this many hours before it, on `tested` while main is at "new". */
function started(hoursAgo, { now = AFTERNOON, tested = "old", env = {} } = {}) {
  const createdAt = new Date(Date.parse(now) - hoursAgo * 60 * 60 * 1000).toISOString().replace(/\.\d+Z$/, "Z");
  const answers = { "run list --workflow verify.yml": [{ event: "schedule", createdAt, headSha: tested }], "commits/main": { sha: "new" } };
  const { status, stderr, changes } = runLeadStep("The nightly backstop", answers, { NOW: now, ...env });
  expect(stderr).toBe("");
  expect(status).toBe(0);
  return changes.map(([, , workflow]) => workflow);
}

describe("the nightly backstop", () => {
  test("a night with no full run starts one, and the bots' seasons", () => {
    expect(started(GAP_HOURS + 1)).toEqual(BOTH);
  });

  test("a full run inside the gap starts neither", () => {
    expect(started(GAP_HOURS - 1)).toEqual([]);
  });

  test("a dry run only says what it would do", () => {
    expect(started(GAP_HOURS + 1, { env: { DRY_RUN: "true" } })).toEqual([]);
  });

  test("before the morning's move to live, a newest commit with no full run gets one, though one ran the lunchtime before", () => {
    expect(started(17, { now: BEFORE_THE_MOVE })).toEqual(BOTH);
  });

  test("before the move, a newest commit that has had its full run gets no other", () => {
    expect(started(17, { now: BEFORE_THE_MOVE, tested: "new" })).toEqual([]);
  });

  test("a merge after the night's run doesn't start a second", () => {
    expect(started(REST_HOURS - 1, { now: BEFORE_THE_MOVE })).toEqual([]);
  });

  test("the hours are London's: in summer, 03:19 UTC is inside them and 06:19 UTC is past them", () => {
    expect(started(17, { now: "2026-07-01T03:19:00Z" })).toEqual(BOTH);
    expect(started(17, { now: "2026-07-01T06:19:00Z" })).toEqual([]);
  });

  test("no full run on record starts one", () => {
    const { status, changes } = runLeadStep("The nightly backstop", { "run list --workflow verify.yml": [] });
    expect(status).toBe(0);
    expect(changes.map(([, , workflow]) => workflow)).toEqual(BOTH);
  });

  test("a read GitHub refuses fails the step, and starts nothing", () => {
    const { status, changes } = runLeadStep("The nightly backstop", { "run list --workflow verify.yml": null });
    expect(status).not.toBe(0);
    expect(changes).toEqual([]);
  });
});
