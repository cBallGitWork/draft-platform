import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { jobEnv, runLeadStep } from "../support/scripts/lead.harness.mjs";
import { scratchDir } from "../support/scripts/scratchDir.mjs";

// Which of the reviewer's answers is posted: review.yml's own step, over a run's messages as claude-code-action keeps them.

const REVIEW = ".github/workflows/review.yml";
const signed = (words) => `## Fresh-eyes review\n${words}\n*Reviewer: pr-reviewer (sonnet), 24 Dec 2026, a..b*`;
const says = (text) => ({ type: "assistant", message: { content: [{ type: "text", text }] } });
const ends = (result) => ({ type: "result", subtype: "success", result, permission_denials: [] });

/** Runs the step over these messages; returns how it ended, what it said and the comments it posted. */
function posted(messages) {
  const file = join(scratchDir("review-"), "execution.json");
  writeFileSync(file, JSON.stringify([{ type: "system" }, { type: "assistant", message: { content: [{ type: "tool_use", name: "Read" }] } }, ...messages]));
  const { status, stdout, changes } = runLeadStep("Post the review", {}, { ...jobEnv(REVIEW, "review"), PR: "50", EXECUTION_FILE: file }, REVIEW);
  return { status, stdout, comments: changes.map((args) => args.at(-1).trimEnd()) };
}

test("the final answer is the review", () => {
  expect(posted([says(signed("Fine.")), ends(signed("Fine."))])).toMatchObject({ status: 0, comments: [signed("Fine.")] });
});

test("a reply after the review, as to a failing Stop hook, doesn't lose it", () => {
  expect(posted([says(signed("Fine.")), says("The check fails: tsc: not found."), ends("The check fails: tsc: not found.")])).toMatchObject({ status: 0, comments: [signed("Fine.")] });
});

test("a run that never signed a review posts nothing and fails", () => {
  const { status, stdout, comments } = posted([says("I ran out of time."), ends("I ran out of time.")]);
  expect({ status, comments }).toEqual({ status: 1, comments: [] });
  expect(stdout).toContain("::error::The review ended without its signed review");
});
