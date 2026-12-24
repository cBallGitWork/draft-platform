import { describe, expect, test } from "vitest";
import { runLeadStep, workflowEnv } from "../support/scripts/lead.harness.mjs";

// What the lead starts, from the whole of its "Fill the builders" step in a dry run: the faults that had it
// build one issue twice (#2977), start one whose blocker was only split (#3021), and leave a finished one
// open with everything behind it waiting (#3143).

const HOUR_MS = 60 * 60 * 1000;
const ago = (hours) => new Date(Date.now() - hours * HOUR_MS).toISOString().replace(/\.\d+Z$/, "Z");

const issue = (number, body = "", labels = ["lane:auto"], createdAt = ago(100)) => ({ number, title: `Issue ${number}`, body, labels: labels.map((name) => ({ name })), createdAt });
const build = (title, hoursAgo, status = "completed") => ({ displayTitle: title, createdAt: ago(hoursAgo), status, event: "workflow_dispatch" });
const merged = (line, hoursAgo) => ({ title: "feat: a part", body: `## What\n\nA part.\n\n${line}\n`, headRefName: "feat/a-part", mergedAt: ago(hoursAgo) });

/** A pass over these open issues; `late` is what GitHub's lists by status or event still leave out. */
function pass({ issues, runs = [], late = [], merges = [], done = [], pulls = [], comments = {} }) {
  const { status, stdout, stderr } = runLeadStep(
    "Fill the builders",
    {
      "--event workflow_dispatch": runs,
      "--status in_progress": runs.filter((run) => run.status === "in_progress"),
      "--status queued": [],
      "run list --workflow claude-build.yml": [...late, ...runs],
      "run list --workflow verify.yml": [],
      "commits/main": { sha: "abc" },
      "issue list --state open --label pipeline:paused": [],
      "issue list --state open --label lead:board": [],
      "issue list --state open --limit": issues,
      "issue list --state closed --label lead:done": done,
      "pr list --state open": pulls,
      "--json title,body,headRefName": merges,
      "pr list --state merged": [],
      "issue view": { body: "" },
      "pr view": { comments: [] },
      ...Object.fromEntries(Object.entries(comments).map(([number, body]) => [`issues/${number}/comments`, [{ user: { login: "craig" }, body }]])),
      "/comments": [],
      "/timeline": [],
    },
    { DRY_RUN: "true", TOKEN_DEAD: "false", SWEEP: "false", PIPELINE_STOP: "", DISPATCH_TOKEN: "t", GITHUB_REF_NAME: "main" },
  );
  expect(stderr).toBe("");
  expect(status).toBe(0);
  return {
    starts: [...stdout.matchAll(/^Dispatching claude-build: (.+)$/gm)].map(([, start]) => start),
    waits: [...stdout.matchAll(/^- #(\d+) .*: waits on (.+), still open$/gm)].map(([, number, on]) => `${number} on ${on}`),
  };
}

describe("one build an issue (#2977)", () => {
  test("an issue building isn't started again while GitHub's lists by status leave its run out", () => {
    expect(pass({ issues: [issue(3376)] }).starts).toEqual(["build #3376"]);
    expect(pass({ issues: [issue(3376)], late: [build("build #3376", 0.05, "in_progress")] }).starts).toEqual([]);
  });

  test("nor while its run waits its turn", () => {
    expect(pass({ issues: [issue(2776)], late: [build("build #2776", 0.05, "pending")] }).starts).toEqual([]);
  });

  test("builds the lists leave out still fill the slots", () => {
    const late = Array.from({ length: Number(workflowEnv.MAX_IN_FLIGHT) }, (_, i) => build(`build #${100 + i}`, 0.05, "in_progress"));
    expect(pass({ issues: [issue(3376)], late }).starts).toEqual([]);
  });
});

describe("a blocker split into slices (#3021)", () => {
  const split = { ...issue(1423, "The switch.", ["lead:done"]), closedAt: ago(1) };
  const waiting = issue(1424, "**Blocked by**: #1423.");
  const slice = (number, labels) => issue(number, "A slice.\n\nPart of #1423\n", labels, ago(1.1));

  test("holds what waits on it until its slices close, naming them", () => {
    const { starts, waits } = pass({ issues: [waiting, slice(3020)], done: [split] });
    expect(starts).toEqual(["build #3020"]);
    expect(waits).toEqual(["1424 on #3020"]);
    expect(pass({ issues: [waiting], done: [split] }).starts).toEqual(["build #1424"]);
  });

  test("holds it through a slice that was itself split", () => {
    const again = { ...slice(3020, ["lane:auto", "lead:done"]), closedAt: ago(0.5) };
    const inner = issue(3050, "Part of #3020", ["lane:auto"], ago(0.6));
    expect(pass({ issues: [waiting, inner], done: [split, again] }).waits).toEqual(["1424 on #3050"]);
  });

  test("Craig's own comment naming it holds the issue too", () => {
    const { starts, waits } = pass({ issues: [issue(1424), slice(3020)], done: [split], comments: { 1424: "Blocked by: #1423" } });
    expect(starts).toEqual(["build #3020"]);
    expect(waits).toEqual(["1424 on #3020"]);
  });

  test("a finished blocker's leftovers hold nothing", () => {
    const leftover = slice(3020);
    expect(pass({ issues: [waiting, leftover], done: [split], merges: [merged("Part of #1423", 30)] }).starts).toContain("build #1424");
    expect(pass({ issues: [waiting, slice(3020, ["lane:session"])], done: [split] }).starts).toEqual(["build #1424"]);
    expect(pass({ issues: [waiting, issue(3021, "Part of #1423", ["lane:auto"], ago(0.2))], done: [split] }).starts).toContain("build #1424");
  });

  test("a part of it merging later doesn't free what waits", () => {
    expect(pass({ issues: [waiting, slice(3020)], done: [split], merges: [merged("Part of #1423", 0.5)] }).waits).toEqual(["1424 on #3020"]);
  });
});

describe("an issue whose part merged (#3143)", () => {
  const cleared = issue(3016, "", ["lane:auto", "rules:clear"]);
  const built = build("build #3016", 3);
  const part = merged("Part of #3016", 2);

  test("is checked at once for what is left, not held a day as a stopped build", () => {
    expect(pass({ issues: [cleared], runs: [built], merges: [part] }).starts).toEqual(["rules-only #3016"]);
    expect(pass({ issues: [issue(3016)], runs: [built], merges: [part] }).starts).toEqual(["rules-only #3016"]);
  });

  test("is checked once, then built on when work is left", () => {
    expect(pass({ issues: [cleared], runs: [build("rules-only #3016", 1), built], merges: [part] }).starts).toEqual(["build #3016"]);
  });

  test("isn't checked while its next pull request is open", () => {
    const pull = { number: 9, isDraft: false, headRefName: "feat/next", author: { login: "bot" }, body: "Part of #3016", labels: [], statusCheckRollup: [], mergeable: "MERGEABLE", createdAt: ago(1), isCrossRepository: false };
    expect(pass({ issues: [cleared], runs: [built], merges: [part], pulls: [pull] }).starts).toEqual([]);
  });

  test("a build that stopped with nothing merged still waits its day", () => {
    expect(pass({ issues: [cleared], runs: [built] }).starts).toEqual([]);
  });
});
