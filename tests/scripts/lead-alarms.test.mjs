import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { REPO_ROOT } from "../support/scripts/repoRoot.mjs";
import { scratchDir } from "../support/scripts/scratchDir.mjs";

// The lead's alarms (#3060, #1995): for five days in December nothing merged, and for two in November
// nobody could sign in to the live site, and the board said nothing of either. These run the lead's own
// step, its shell and jq as they stand, against a `gh` that answers with GitHub's shapes.

const LEAD = ".github/workflows/lead.yml";
const lead = readFileSync(join(REPO_ROOT, LEAD), "utf8");

/** A step's `run: |` block, its indent taken off. */
function stepScript(name) {
  const from = lead.indexOf(`      - name: ${name}\n`);
  const block = lead.slice(from).match(/^ {8}run: \|\n((?: {10}.*\n|\n)+)/m);
  if (from < 0 || !block) throw new Error(`${LEAD} has no step "${name}" with a script`);
  return block[1].replace(/^ {10}/gm, "");
}

/** The workflow's own env, for every plain value the step reads. */
const workflowEnv = Object.fromEntries(
  [...lead.slice(lead.indexOf("\nenv:\n"), lead.indexOf("\njobs:\n")).matchAll(/^ {2}(\w+): (?:"([^"]*)"|'([^']*)'|([^\s"'$#]+))/gm)].map(
    ([, key, double, single, plain]) => [key, double ?? single ?? plain],
  ),
);

// The stand-in for `gh`: answers a read from ANSWERS by the first of its keys the call contains, through
// the call's own --jq, fails one whose answer is null, and writes each change it is asked for to SAID.
const FAKE_GH = `#!/usr/bin/env node
const { spawnSync } = require("node:child_process");
const { appendFileSync, readFileSync } = require("node:fs");
const args = process.argv.slice(2);
const call = args.join(" ");
if (/^issue (create|close)/.test(call)) { appendFileSync(process.env.SAID, JSON.stringify(args) + "\\n"); process.exit(0); }
const found = Object.entries(JSON.parse(readFileSync(process.env.ANSWERS, "utf8"))).find(([key]) => call.includes(key));
if (!found) { console.error("no answer for: " + call); process.exit(9); }
if (found[1] === null) process.exit(1);
const { status, stdout, stderr } = spawnSync("jq", ["-r", args[args.indexOf("--jq") + 1]], { input: JSON.stringify(found[1]), encoding: "utf8" });
process.stderr.write(stderr); process.stdout.write(stdout); process.exit(status);
`;

const run = (id, title, at) => ({ id, display_title: title, created_at: at, html_url: `https://runs/${id}` });
const RELEASE = "release-check";
const signIn = (conclusion) => ({ jobs: [{ name: "ready", conclusion: "success" }, { name: "sign-in", conclusion }] });
const green = { isDraft: false, mergeable: "MERGEABLE", autoMergeRequest: {}, labels: [], statusCheckRollup: [{ conclusion: "SUCCESS" }, { state: "SUCCESS" }, { conclusion: "SKIPPED" }] };

/** GitHub on a day with nothing wrong: a merge today, no run that never started, and a sign-in that passed. */
const CLEAR = {
  "status=startup_failure": { workflow_runs: [] },
  "--state merged": [{ number: 1 }],
  "status=success": { workflow_runs: [run(10, RELEASE, "2026-12-23T07:20:00Z")] },
  "status=failure": { workflow_runs: [] },
  "runs/10/jobs": signIn("success"),
  "issue list": [],
};

/** Runs the step with these answers over the clear day's; returns the board's lines and what it changed. */
function pass(answers, env = {}) {
  const dir = scratchDir("lead-alarms-");
  writeFileSync(join(dir, "gh"), FAKE_GH);
  chmodSync(join(dir, "gh"), 0o755);
  writeFileSync(join(dir, "answers.json"), JSON.stringify({ ...answers, ...Object.fromEntries(Object.entries(CLEAR).filter(([key]) => !(key in answers))) }));
  const result = spawnSync("bash", ["-e", "-c", stepScript("Look for alarms")], {
    encoding: "utf8",
    env: { ...workflowEnv, PATH: `${dir}:${process.env.PATH}`, RUNNER_TEMP: dir, ANSWERS: join(dir, "answers.json"), SAID: join(dir, "said"), GH_REPO: "o/r", MAIN: "main", OWNER: "craig", DRY_RUN: "false", ...env },
  });
  expect(result.stderr).toBe("");
  expect(result.status).toBe(0);
  const said = existsSync(join(dir, "said")) ? readFileSync(join(dir, "said"), "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [];
  const flag = (args, name) => args[args.indexOf(name) + 1];
  return {
    board: readFileSync(join(dir, "alarms.md"), "utf8"),
    opened: said.filter(([, verb]) => verb === "create").map((args) => ({ title: flag(args, "--title"), body: flag(args, "--body") })),
    closed: said.filter(([, verb]) => verb === "close").map(([, , number]) => number),
    log: result.stdout,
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
