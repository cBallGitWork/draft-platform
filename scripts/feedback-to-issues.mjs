#!/usr/bin/env node
// Files each new piece of the live site's feedback as a GitHub issue for Craig (spec/15 S15.17, S15.18;
// #3197): `lead.yml` runs it each half hour. It reads what the site hasn't marked copied, files each as an
// issue labelled `feedback` and `lane:craig`, then marks it copied.
//
// Anyone in a league can write one, and the repository is public, so what they typed goes in a code
// block, where a name after an @ tells nobody, a link isn't one and "Closes #1" closes nothing. The sender is
// their team and league, never an email. No build takes an issue labelled `lane:craig`.
//
// Needs CONVEX_DEPLOY_KEY, the live deployment's, and GH_TOKEN (issues: write), both from the workflow.
// `--dry-run` says what it would file, and files and marks nothing.

import { spawnSync } from "node:child_process";
import { bin } from "./live-setup/tools.mjs";
import { DEPLOY_KEY_SETTING } from "./release.mjs";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";

const FOR_LEAD = "feedback/feedback:forLead";
const MARK_COPIED = "feedback/feedback:markCopied";
const FEEDBACK_LABEL = "feedback";
const CRAIG_LABEL = "lane:craig";
/** The longest of a report's words in its issue's title. */
const TITLE_WORDS_MAX = 60;
/** How many feedback issues are read to see which are filed already: far more than one pass can file. */
const FILED_READ = 200;

/** The line that ties an issue to its report, so one filed but not marked copied isn't filed again. */
const markerOf = (feedbackId) => `<!-- feedback:${feedbackId} -->`;

/** `text` as a code block, fenced by more backticks than it holds, so nothing in it ends the block. */
function asCode(text) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}text\n${text}\n${fence}`;
}

/** The issue for a report: its title and body. */
export function issueOf({ feedbackId, at, page, message, teams, moreTeams }) {
  const words = message.replace(/\s+/g, " ").trim();
  // An @ or a # in a title links nothing, but it is copied into places where it might, so they go.
  const short = (words.length > TITLE_WORDS_MAX ? `${words.slice(0, TITLE_WORDS_MAX).trimEnd()}…` : words).replace(/[@#]/g, "");
  const named = teams.map(({ team, league }) => `${team} (${league})`);
  const from = [...(named.length === 0 ? ["someone with no team"] : named), ...(moreTeams ? ["and more teams"] : [])].join(", ");
  const facts = [`From: ${from}`, `Page: ${page ?? "not said"}`, `Sent: ${new Date(at).toISOString().slice(0, 16).replace("T", " ")} UTC`].join("\n");
  return {
    title: `Feedback: ${short}`,
    body: `${asCode(message)}\n\n${asCode(facts)}\n\nSent from the site's Feedback page, and copied here by the lead.\n\n${markerOf(feedbackId)}\n`,
  };
}

/** One pass: files what waits and marks it copied. Returns the exit code. `spawn` is spawnSync or a test's stand-in. */
export function copyFeedback({ dryRun = false, env = process.env, spawn = spawnSync, log = console.log } = {}) {
  if (!env[DEPLOY_KEY_SETTING]) {
    log(`::warning::No ${DEPLOY_KEY_SETTING}, so no feedback was copied (S15.17).`);
    return 0;
  }
  const run = (command, args, options = {}) => {
    const { status, stdout, stderr } = spawn(command, args, { encoding: "utf8", env, ...options });
    if (status !== 0) throw new Error(`${args.slice(0, 2).join(" ")} failed: ${stderr?.trim() || `exit ${status}`}`);
    return stdout;
  };
  const convex = (name, args) => run(bin(CHECKOUT, "convex"), ["run", name, JSON.stringify(args)]);
  try {
    const { reports, more } = JSON.parse(convex(FOR_LEAD, {}));
    if (reports.length === 0) {
      log("No new feedback.");
      return 0;
    }
    const filed = run("gh", ["issue", "list", "--state", "all", "--label", FEEDBACK_LABEL, "--limit", String(FILED_READ), "--json", "body", "--jq", ".[].body"]);
    if (!dryRun) run("gh", ["label", "create", FEEDBACK_LABEL, "--color", "FBCA04", "--description", "Sent from the site's Feedback page", "--force"]);
    let copied = 0;
    for (const report of reports) {
      if (!filed.includes(markerOf(report.feedbackId)) && !dryRun) {
        const { title, body } = issueOf(report);
        run("gh", ["issue", "create", "--title", title, "--label", FEEDBACK_LABEL, "--label", CRAIG_LABEL, "--body-file", "-"], { input: body });
      }
      if (!dryRun) convex(MARK_COPIED, { feedbackId: report.feedbackId });
      copied += 1;
    }
    log(`${dryRun ? "Would copy" : "Copied"} ${copied} piece(s) of feedback${more ? "; more wait for the next pass" : ""}.`);
    return 0;
  } catch (error) {
    log(`::error::Feedback wasn't all copied; the next pass tries again. ${error.message}`);
    return 1;
  }
}

if (ranDirectly(import.meta.url)) process.exit(copyFeedback({ dryRun: process.argv.includes("--dry-run") }));
