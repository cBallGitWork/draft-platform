import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { runLeadStep, workflowEnv } from "../support/scripts/lead.harness.mjs";
import { REPO_ROOT } from "../support/scripts/repoRoot.mjs";

// The lead's alarms (#3060, #1995): for five days in December nothing merged, and for two in November
// nobody could sign in to the live site, and the board said nothing of either. These run the lead's own
// step, its shell and jq as they stand, against a `gh` that answers with GitHub's shapes.

const run = (id, title, at) => ({ id, display_title: title, created_at: at, html_url: `https://runs/${id}` });
const RELEASE = "release-check";
const signIn = (conclusion) => ({ jobs: [{ name: "ready", conclusion: "success" }, { name: "sign-in", conclusion }] });
const liveBuild = (state) => ({ sha: "53b867a18fed", statuses: [{ context: "Other", state: "failure" }, { context: "Vercel", state, target_url: "https://builds/1" }] });
const green = { isDraft: false, mergeable: "MERGEABLE", autoMergeRequest: {}, labels: [], statusCheckRollup: [{ conclusion: "SUCCESS" }, { state: "SUCCESS" }, { conclusion: "SKIPPED" }] };

/** GitHub on a day with nothing wrong: a merge today, no run that never started, and a sign-in that passed. */
const CLEAR = {
  "status=startup_failure": { workflow_runs: [] },
  "--state merged": [{ number: 1 }],
  "status=success": { workflow_runs: [run(10, RELEASE, "2026-12-23T07:20:00Z")] },
  "status=failure": { workflow_runs: [] },
  "runs/10/jobs": signIn("success"),
  "commits/release/status": liveBuild("success"),
  "issue list": [],
};

/** Runs the step with these answers over the clear day's; returns the board's lines and what it changed. */
function pass(answers, env) {
  const clear = Object.fromEntries(Object.entries(CLEAR).filter(([key]) => !(key in answers)));
  const { status, stdout, stderr, alarms, changes } = runLeadStep("Look for alarms", { ...answers, ...clear }, env);
  expect(stderr).toBe("");
  expect(status).toBe(0);
  const flag = (args, name) => args[args.indexOf(name) + 1];
  return {
    board: alarms,
    opened: changes.filter(([, verb]) => verb === "create").map((args) => ({ title: flag(args, "--title"), body: flag(args, "--body") })),
    closed: changes.filter(([, verb]) => verb === "close").map(([, , number]) => number),
    log: stdout,
  };
}

const neverStarted = (event, branch) => ({
  "status=startup_failure": { workflow_runs: [{ workflow_id: 7, name: "lane-auto", event, head_branch: branch }] },
  "workflows/7/runs": { workflow_runs: [{ conclusion: "startup_failure", html_url: "https://runs/7" }] },
});

describe("the lead's alarms", () => {
  test("a clear day writes no line, opens nothing and closes nothing", () => {
    expect(pass({})).toMatchObject({ board: "", opened: [], closed: [] });
  });

  test("a workflow that can't start heads the board and tells Craig, as lane-auto from 3 to 8 Dec", () => {
    const { board, opened } = pass(neverStarted("pull_request_target", "fix/some-build"));
    expect(board).toBe("- **GitHub won't start lane-auto.** Its newest run ended before any job began, and the run's page says why: https://runs/7\n");
    expect(opened).toHaveLength(1);
    expect(opened[0].title).toBe("GitHub won't start lane-auto");
    expect(opened[0].body).toContain("@craig ");
  });

  test("a workflow whose newest run did start is no alarm", () => {
    const { board } = pass({ ...neverStarted("pull_request_target", "fix/some-build"), "workflows/7/runs": { workflow_runs: [{ conclusion: null, html_url: "https://runs/8" }] } });
    expect(board).toBe("");
  });

  test("a branch's own broken copy of a workflow is no alarm, and main's is", () => {
    expect(pass(neverStarted("push", "chore/pipeline")).board).toBe("");
    expect(pass(neverStarted("push", "main")).board).toContain("lane-auto");
  });

  test("no merge for a day with a green pull request waiting is an alarm, naming it", () => {
    const { board, opened } = pass({ "--state merged": [], "--state open --limit 200": [{ number: 41, ...green }, { number: 42, ...green }] });
    expect(board).toBe("- **Merges have stopped.** Nothing has merged for 24 hours, with green pull requests waiting: #41, #42\n");
    expect(opened.map(({ title }) => title)).toEqual(["Merges have stopped"]);
  });

  test.each([
    ["a draft", { isDraft: true }],
    ["one that was never to merge by itself", { autoMergeRequest: null }],
    ["one that conflicts", { mergeable: "CONFLICTING" }],
    ["one waiting on Craig", { labels: [{ name: "lane:craig" }] }],
    ["one with a red check", { statusCheckRollup: [{ conclusion: "FAILURE" }] }],
    ["one with a check still running", { statusCheckRollup: [{ conclusion: "SUCCESS" }, { conclusion: "", status: "IN_PROGRESS" }] }],
    ["one with no checks yet", { statusCheckRollup: [] }],
  ])("a quiet day is no alarm: %s isn't waiting to merge", (_, change) => {
    expect(pass({ "--state merged": [], "--state open --limit 200": [{ number: 41, ...green, ...change }] }).board).toBe("");
  });

  test("a failed live sign-in stays an alarm while later releases skip theirs, until one passes", () => {
    const failed = { "status=failure": { workflow_runs: [run(20, RELEASE, "2026-12-23T08:00:00Z")] }, "runs/20/jobs": signIn("failure"), "runs/30/jobs": signIn("skipped"), "runs/40/jobs": signIn("success") };
    const old = run(10, RELEASE, "2026-12-22T07:20:00Z");
    const skipped = run(30, RELEASE, "2026-12-23T08:30:00Z");
    const later = pass({ ...failed, "status=success": { workflow_runs: [skipped, old] } });
    expect(later.board).toBe("- **Sign-in is failing on the live site.** The last check, on 2026-12-23, couldn't sign in: https://runs/20\n");
    expect(later.opened).toHaveLength(1);
    expect(pass({ ...failed, "status=success": { workflow_runs: [run(40, RELEASE, "2026-12-23T09:00:00Z"), skipped, old] } }).board).toBe("");
  });

  test("a failed sign-in on another site is no alarm for the live one", () => {
    const elsewhere = pass({ "status=failure": { workflow_runs: [run(20, workflowEnv.OTHER_SITE, "2026-12-23T08:00:00Z")] }, "runs/20/jobs": signIn("failure") });
    expect(elsewhere.board).toBe("");
    expect(readFileSync(join(REPO_ROOT, ".github/workflows/release-check.yml"), "utf8")).toContain(
      `run-name: "${RELEASE}\${{ inputs.site != '' && '${workflowEnv.OTHER_SITE.slice(RELEASE.length)}' || '' }}"`,
    );
  });

  test.each(["failure", "error"])("a live build that ended in %s is an alarm, naming its commit and build", (state) => {
    const { board, opened } = pass({ "commits/release/status": liveBuild(state) });
    expect(board).toBe("- **The live site's build failed.** Live stays on the build before 53b867a18: https://builds/1\n");
    expect(opened.map(({ title }) => title)).toEqual(["The live site's build failed"]);
  });

  test("a live build still running, or not begun, is no alarm", () => {
    expect(pass({ "commits/release/status": liveBuild("pending") }).board).toBe("");
    expect(pass({ "commits/release/status": { sha: "53b867a18fed", statuses: [] } }).board).toBe("");
  });

  test("the live build's alarm closes once a later build succeeds, and not while it can't be read", () => {
    const open = { "issue list": [{ number: 91, title: "The live site's build failed" }] };
    expect(pass(open).closed).toEqual(["91"]);
    expect(pass({ ...open, "commits/release/status": null }).closed).toEqual([]);
  });

  test("Craig is told once an alarm, and its issue closes once it is over", () => {
    const stopped = neverStarted("schedule", "main");
    const open = { "issue list": [{ number: 90, title: "GitHub won't start lane-auto" }] };
    expect(pass({ ...stopped, ...open })).toMatchObject({ opened: [], closed: [] });
    expect(pass(open)).toMatchObject({ opened: [], closed: ["90"] });
  });

  test("a read that fails is said, closes nothing, and doesn't stop the others", () => {
    const { log, closed, board } = pass({ ...neverStarted("schedule", "main"), "--state merged": null, "status=failure": null, "issue list": [{ number: 90, title: "Merges have stopped" }] });
    expect(log).toContain("couldn't read the last day's merges");
    expect(log).toContain("couldn't read the live site's sign-in checks");
    expect(closed).toEqual([]);
    expect(board).toContain("lane-auto");
  });

  test("a dry run changes nothing", () => {
    const { board, opened } = pass(neverStarted("schedule", "main"), { DRY_RUN: "true" });
    expect(board).toContain("lane-auto");
    expect(opened).toEqual([]);
  });
});
