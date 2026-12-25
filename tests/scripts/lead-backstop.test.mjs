import { describe, expect, test } from "vitest";
import { runLeadStep, workflowEnv } from "../support/scripts/lead.harness.mjs";

// The nights GitHub's schedule doesn't start the tests, the lead does, and the bots' seasons with them
// (#3077): from 24 Dec 2026 they had never once played on main, as only a scheduled run set them off.

const GAP_HOURS = Number(workflowEnv.NIGHTLY_GAP_HOURS);
const ago = (hours) => new Date(Date.now() - hours * 60 * 60 * 1000).toISOString().replace(/\.\d+Z$/, "Z");

/** The workflows a pass starts, after a last full run this many hours ago. */
function started(hoursAgo, env) {
  const { status, stderr, changes } = runLeadStep("The nightly backstop", { "run list --workflow verify.yml": [{ event: "schedule", createdAt: ago(hoursAgo) }] }, env);
  expect(stderr).toBe("");
  expect(status).toBe(0);
  return changes.map(([, , workflow]) => workflow);
}

describe("the nightly backstop", () => {
  test("a night with no full run starts one, and the bots' seasons", () => {
    expect(started(GAP_HOURS + 1)).toEqual(["verify.yml", "season.yml"]);
  });

  test("a full run inside the gap starts neither", () => {
    expect(started(GAP_HOURS - 1)).toEqual([]);
  });

  test("a dry run only says what it would do", () => {
    expect(started(GAP_HOURS + 1, { DRY_RUN: "true" })).toEqual([]);
  });
});
