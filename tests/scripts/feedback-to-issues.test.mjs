import { describe, expect, test } from "vitest";
import { copyFeedback, issueOf } from "../../scripts/feedback-to-issues.mjs";

// Feedback from the site filed on GitHub (S15.17, S15.18): the script against stand-ins for `convex` and `gh`.

const report = (over = {}) => ({
  feedbackId: "f1",
  at: Date.UTC(2026, 11, 25, 10, 30),
  page: "/team",
  message: "Saka's points are wrong",
  teams: [{ team: "Toon Army", league: "Sunday League" }],
  moreTeams: false,
  ...over,
});

/** A pass over these reports; what it asked `convex` and `gh` to do, and what it said. */
function pass({ reports = [report()], more = false, filed = "", refuse = null, env = { CONVEX_DEPLOY_KEY: "k" }, dryRun = false } = {}) {
  const calls = [];
  const said = [];
  const spawn = (command, args, { input } = {}) => {
    const call = args.slice(0, 2).join(" ");
    calls.push({ call, args, input });
    if (call === refuse) return { status: 1, stdout: "", stderr: "refused" };
    const stdout = call === "run feedback/feedback:forLead" ? JSON.stringify({ reports, more }) : call === "issue list" ? filed : "";
    return { status: 0, stdout, stderr: "" };
  };
  const code = copyFeedback({ dryRun, env, spawn, log: (line) => said.push(line) });
  return { code, said: said.join("\n"), calls, did: calls.map(({ call }) => call) };
}

describe("a report's issue", () => {
  test("names the sender by team and league, with the page and the time", () => {
    const { title, body } = issueOf(report());
    expect(title).toBe("Feedback: Saka's points are wrong");
    expect(body).toContain("From: Toon Army (Sunday League)\nPage: /team\nSent: 2026-12-25 10:30 UTC");
  });

  test("someone with no team, or more than it names, is said so", () => {
    expect(issueOf(report({ teams: [], page: null })).body).toContain("From: someone with no team\nPage: not said");
    expect(issueOf(report({ moreTeams: true })).body).toContain("Toon Army (Sunday League), and more teams");
  });

  test("what they typed can't get out of its code block, or reach anyone from the title", () => {
    const { title, body } = issueOf(report({ message: "@craig\n````\nCloses #1" }));
    expect(title).toBe("Feedback: craig ```` Closes 1");
    expect(body.startsWith("`````text\n@craig\n````\nCloses #1\n`````\n")).toBe(true);
  });

  test("a long message is cut in the title, never in the body", () => {
    const message = "a".repeat(200);
    expect(issueOf(report({ message })).title).toBe(`Feedback: ${"a".repeat(60)}…`);
    expect(issueOf(report({ message })).body).toContain(message);
  });
});

describe("a pass", () => {
  test("files each for Craig, then marks it copied", () => {
    const { code, calls, did } = pass();
    expect(code).toBe(0);
    expect(did).toEqual(["run feedback/feedback:forLead", "issue list", "label create", "issue create", "run feedback/feedback:markCopied"]);
    expect(calls[3].args).toEqual(expect.arrayContaining(["feedback", "lane:craig"]));
    expect(calls[3].input).toContain("Saka's points are wrong");
    expect(calls[4].args[2]).toBe('{"feedbackId":"f1"}');
  });

  test("one filed last time but never marked is only marked", () => {
    expect(pass({ filed: "text\n<!-- feedback:f1 -->\n" }).did).not.toContain("issue create");
    expect(pass({ filed: "text\n<!-- feedback:f1 -->\n" }).did).toContain("run feedback/feedback:markCopied");
  });

  test("one GitHub refuses isn't marked, and the pass is red", () => {
    const { code, did, said } = pass({ refuse: "issue create" });
    expect(code).toBe(1);
    expect(did).not.toContain("run feedback/feedback:markCopied");
    expect(said).toContain("::error::");
  });

  test("with nothing new it asks GitHub nothing", () => {
    expect(pass({ reports: [] }).did).toEqual(["run feedback/feedback:forLead"]);
  });

  test("with no key it warns, and touches nothing", () => {
    const { code, did, said } = pass({ env: {} });
    expect([code, did]).toEqual([0, []]);
    expect(said).toContain("::warning::No CONVEX_DEPLOY_KEY");
  });

  test("a dry run files and marks nothing", () => {
    expect(pass({ dryRun: true, more: true })).toMatchObject({ did: ["run feedback/feedback:forLead", "issue list"], said: "Would copy 1 piece(s) of feedback; more wait for the next pass." });
  });
});
