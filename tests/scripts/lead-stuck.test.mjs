import { describe, expect, test } from "vitest";
import { runLeadStep, workflowEnv } from "../support/scripts/lead.harness.mjs";

// A red pull request past its fix round, from the "Fill the builders" step in a dry run: on 30 Dec 2026 the lead
// closed eight good ones whose checks had failed on main's own fault, fixed since (#4960).

const HOUR_MS = 60 * 60 * 1000;
const ago = (hours) => new Date(Date.now() - hours * HOUR_MS).toISOString().replace(/\.\d+Z$/, "Z");
const LONG_AGO = Number(workflowEnv.STUCK_HOURS) + 2;

const mainRun = (hoursAgo, conclusion = "success") => ({ event: "schedule", status: "completed", conclusion, url: "https://main", headSha: "green", createdAt: ago(hoursAgo) });
const redPull = (number, labels = []) => ({
  number,
  isDraft: false,
  headRefName: `feat/${number}`,
  headRefOid: `head-${number}`,
  author: { login: "builder" },
  body: `Closes #${number + 1000}`,
  labels: [workflowEnv.FIXED_LABEL, ...labels].map((name) => ({ name })),
  statusCheckRollup: [{ name: "verify", conclusion: "FAILURE", startedAt: ago(LONG_AGO), detailsUrl: `https://github.com/o/r/actions/runs/${number}/job/1` }],
  mergeable: "MERGEABLE",
  createdAt: ago(LONG_AGO),
  isCrossRepository: false,
});

/** The step over these red pull requests, their checks run LONG_AGO, given main's full runs and GitHub's word on how far behind they are. */
function fill({ pulls = [redPull(1)], mainRuns = [mainRun(1)], newest = [], compare = { behind_by: 3 } } = {}) {
  return runLeadStep(
    "Fill the builders",
    {
      "run list --workflow claude-build.yml": [],
      "--commit abc": newest,
      "run list --workflow verify.yml": mainRuns,
      "run view": { createdAt: ago(LONG_AGO) },
      "/compare/": compare,
      "commits/main": { sha: "abc" },
      "issue list": [],
      "pr list --state open": pulls,
      "pr list": [],
      "--json title,body,headRefName": [],
      "--json commits": { commits: [{ committedDate: ago(LONG_AGO) }] },
      "issue view": { body: "" },
      "pr view": { comments: [] },
    },
    { DRY_RUN: "true", TOKEN_DEAD: "false", SWEEP: "false", PIPELINE_STOP: "", DISPATCH_TOKEN: "t", GITHUB_REF_NAME: "main" },
  );
}

/** What that pass did with them. */
function pass(given) {
  const { status, stdout, stderr } = fill(given);
  expect(stderr).toBe("");
  expect(status).toBe(0);
  const numbers = (line) => [...stdout.matchAll(line)].map(([, number]) => Number(number));
  return { updated: numbers(/^Updating #(\d+) from main/gm), closed: numbers(/^Closing #(\d+):/gm), labelled: [...stdout.matchAll(/^Labelling (.+)$/gm)].map(([, said]) => said) };
}

// each pass is the step's own shell, with a process for every `gh` it calls: slow on a busy machine
const PASSES = { timeout: 30_000 };

describe("a red pull request past its fix round", PASSES, () => {
  test("is updated from main, not closed, when main went green after its checks failed", () => {
    expect(pass()).toEqual({ updated: [1], closed: [], labelled: [`#1 ${workflowEnv.UPDATED_LABEL}`] });
  });

  test("is closed when it is still red after that update", () => {
    expect(pass({ pulls: [redPull(1, [workflowEnv.UPDATED_LABEL])] })).toEqual({ updated: [], closed: [1], labelled: [`#1001 ${workflowEnv.STUCK_LABEL}`] });
  });

  test("is closed when its checks failed after main's last green run", () => {
    expect(pass({ mainRuns: [mainRun(LONG_AGO + 1)] })).toMatchObject({ updated: [], closed: [1] });
  });

  test("is closed when its branch already holds main's green commit", () => {
    expect(pass({ compare: { behind_by: 0 } })).toMatchObject({ updated: [], closed: [1] });
  });

  test("is closed when it conflicts with main too, as GitHub can't update it", () => {
    expect(pass({ pulls: [{ ...redPull(1), mergeable: "CONFLICTING" }] })).toMatchObject({ updated: [], closed: [1] });
  });

  test("is closed when main has no green run to go by", () => {
    expect(pass({ mainRuns: [mainRun(1, "failure")] })).toMatchObject({ updated: [], closed: [1] });
  });

  test("waits, with others red too, until main's newest commit has been checked", () => {
    const pulls = [redPull(1), redPull(2)];
    expect(pass({ pulls })).toMatchObject({ updated: [], closed: [] });
    expect(pass({ pulls, newest: [mainRun(0)] })).toMatchObject({ updated: [1, 2], closed: [] });
  });

  test("a read GitHub refuses fails the step, and closes nothing", () => {
    const { status, stdout } = fill({ compare: null });
    expect(status).not.toBe(0);
    expect(stdout).not.toContain("Closing");
  });

  test("waits while main is red", () => {
    expect(pass({ newest: [mainRun(0, "failure")] })).toMatchObject({ updated: [], closed: [] });
  });
});
