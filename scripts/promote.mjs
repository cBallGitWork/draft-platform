#!/usr/bin/env node
// The once-a-day move up to live (spec/20, S20.20; #2464): `promote.yml` runs this at 07:00 UK
// time. It moves the `release` branch, which Vercel builds as the live site, up to the commit of
// `main` that the night's full test run passed on (verify.yml on main: its nightly run, or the lead's backstop run of it), but only when staging's
// newest build at or before that commit succeeded (Vercel's preview of `main`, on the development
// deployment, S20.19, read from the "Vercel" status Vercel posts on each commit; a merge that ships
// nothing skips its build, so the newest real build at or before it holds the same code) and no
// Premier League match is on or kicks off within the hour, and no league's draft is set for the day or
// still running, nor its first deadline that day (S20.33; read from the live deployment with the
// CONVEX_DEPLOY_KEY promote.yml passes, and skipped with a warning while it passes none). A day it can't, it says why and waits for
// the next: a failed night or a failed staging build turns the run red, so GitHub emails Craig; a
// match on, a league's draft day or first deadline, or live already there, doesn't. Live left behind for STALE_DAYS turns any timed run red,
// whatever the reason, so the move up can't stall unseen (2 Dec 2026: it stalled 16 days, from 16 Nov,
// on GitHub starting its runs after noon and a staging search that never found a build).
//
// GitHub refuses the job's own token a push that changes a workflow file, unless the newest commit of some branch
// holds that very file (tried both ways, 25 Dec 2026). Being in main's history isn't enough: once main has changed a
// workflow, a commit from before it can't be pushed to `release`, which held live that morning. Two branches keep the way open: verify.yml puts TESTED_BRANCH on
// each commit its full run passes on, and a move up leaves BEFORE_BRANCH on the commit live was on, for BACK_TO.
//
// Needs GITHUB_TOKEN (contents: write, to push `release`) and GITHUB_REPOSITORY, both from Actions.
// `--dry-run` decides and says so, but pushes nothing. BACK_TO (the workflow's `back_to`, by hand
// only) puts live straight back on an earlier commit of `main`, with no test or match check: the
// way to undo a bad release at once, since a revert merged to `main` waits for the night's run.

import { spawnSync } from "node:child_process";
import { londonDay, londonHour } from "../convex/shared/moments.ts";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../convex/shared/time.ts";
import { bin } from "./live-setup/tools.mjs";
import { DEPLOY_KEY_SETTING, STAGING_BRANCH } from "./release.mjs";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";

/** FPL's fixture list, which says whether a match is on. The site itself reads Sportmonks alone; this
 *  moves to the live site's own fixtures once live holds them (#3445). */
const FPL_FIXTURES_URL = "https://fantasy.premierleague.com/api/fixtures/";
/** The branch Vercel builds as the live site (spec/20). Staging builds from STAGING_BRANCH. */
export const RELEASE_BRANCH = "release";
/** Held on the last commit the full run passed on (verify.yml), so its workflow files can go to `release`. */
export const TESTED_BRANCH = "tested";
/** Held on the commit live was on before its last move up, so live can be put straight back on it. */
export const BEFORE_BRANCH = "release-before";
/** The London hours a timed run may move up in (S20.20): from 07:00, with room for a late start. GitHub's
 *  own schedule starts runs eight hours late or more, so the lead, which a Convex cron wakes every half
 *  hour, starts the timed run in these hours too (lead.yml, "The morning move to live"). */
export const PROMOTE_HOUR = 7;
export const PROMOTE_UNTIL_HOUR = 12;
/** How long before a kick-off the move up holds off. */
export const KICKOFF_GAP_MINUTES = 60;
/** How long past its kick-off a match FPL hasn't marked started still counts as on, since FPL can mark it late. As long
 *  as a match is read live (LIVE_WINDOW_MS, convex/football/feed/dueMatches.ts, which plain node can't load; the test holds them equal). */
export const LATE_START_HOURS = 4;
/** The commit status Vercel posts on each commit of `main`, for staging's build of it. */
const VERCEL_STATUS = "Vercel";
/** Vercel's words on a commit whose build its ignore step skipped (vercel.json's ignoreCommand): it shipped nothing. */
const SKIPPED_BUILD = /Ignored Build Step/;
/** How many days live may sit behind a tested commit before a timed run turns red. */
export const STALE_DAYS = 2;
/** What a staging build's newest GitHub deployment status means here. */
export const BUILT = "built";
export const BUILDING = "building";
export const BROKEN = "broken";
const BUILDING_STATES = new Set(["pending", "queued", "in_progress"]);
/** The full test run on main (verify.yml: its nightly job runs on every run that isn't a pull request's), and how fresh its pass must be. */
const NIGHTLY_WORKFLOW = "verify.yml";
const NIGHTLY_MAX_AGE_HOURS = 30; // GitHub starts the 03:30 run hours late (11:53 UTC on 16 Nov 2026)
/** How many of its newest passes are searched for one that isn't a pull request's. */
const RUNS_SEARCHED = 100;
/** How many commits back from the candidate are searched for staging's last real build; only merges that ship build. */
export const COMMITS_SEARCHED = 100;

/** The London hour of `now`. */
export const hourInLondon = (now) => londonHour(now);
/** Whether two moments fall on the same London day. */
export const sameLondonDay = (a, b) => londonDay(a) === londonDay(b);

/** A match on (or past its kick-off and not marked started yet), or one kicking off within the gap, from FPL's fixtures;
 *  null when none is. */
export function matchOn(fixtures, now) {
  const lateSince = now.getTime() - LATE_START_HOURS * HOUR_MS;
  const soon = now.getTime() + KICKOFF_GAP_MINUTES * MINUTE_MS;
  for (const fixture of fixtures) {
    const over = fixture.finished_provisional || fixture.finished;
    if (fixture.started && !over) return `a match is on (fixture ${fixture.id})`;
    const kickoff = fixture.kickoff_time ? Date.parse(fixture.kickoff_time) : NaN;
    if (!fixture.started && !over && kickoff >= lateSince && kickoff < now.getTime()) {
      return `a match's kick-off has passed, though FPL doesn't say it started (fixture ${fixture.id})`;
    }
    if (!fixture.started && kickoff >= now.getTime() && kickoff <= soon) {
      return `a match kicks off within ${KICKOFF_GAP_MINUTES} minutes (fixture ${fixture.id})`;
    }
  }
  return null;
}

/** The live deployment's count of the day's drafts and first deadlines (convex/release/releaseHolds.ts, S20.33). */
export const RELEASE_HOLDS = "release/releaseHolds:today";

/** Why the leagues hold the move up today (S20.33), from releaseHolds' counts; null when nothing does. */
export function leaguesHold({ draftsToday, draftsRunning, firstDeadlinesToday }) {
  const reasons = [
    draftsRunning > 0 && `${draftsRunning} league draft(s) still running`,
    draftsToday > 0 && `${draftsToday} league draft(s) set for today`,
    firstDeadlinesToday > 0 && `${firstDeadlinesToday} league(s) with their first deadline today`,
  ].filter(Boolean);
  return reasons.length === 0 ? null : `${reasons.join(", ")}: live waits for tomorrow morning`;
}

/** leaguesHold's answer read from the live deployment, the reason it couldn't be read (so not
 *  moving, to be safe), or null with a warning while promote.yml passes no deploy key. `spawn` is
 *  spawnSync or a test's stand-in. */
export function readLeaguesHold(now, env = process.env, spawn = spawnSync) {
  if (!env[DEPLOY_KEY_SETTING]) {
    console.log(`::warning::No ${DEPLOY_KEY_SETTING}, so the leagues' drafts and first deadlines weren't checked (S20.33).`);
    return null;
  }
  const run = spawn(bin(CHECKOUT, "convex"), ["run", RELEASE_HOLDS, JSON.stringify({ now: now.getTime() })], { encoding: "utf8", env });
  if (run.status !== 0) return `the leagues' drafts and first deadlines couldn't be read (${run.stderr?.trim() || `exit ${run.status}`}), so not moving, to be safe`;
  try {
    return leaguesHold(JSON.parse(run.stdout));
  } catch {
    return "the leagues' drafts and first deadlines came back unreadable, so not moving, to be safe";
  }
}

/**
 * Whether to move `release` up to `candidate`, and why not when it mustn't. Every input is read
 * before this, so the decision itself is pure. `red` marks a reason Craig should hear about.
 * - `scheduled`: a timed run, which moves only between PROMOTE_HOUR and PROMOTE_UNTIL_HOUR London,
 *   and only once a London day; a run by hand moves any time. One from PROMOTE_HOUR on that doesn't move while live is
 *   STALE_DAYS behind a tested commit turns red.
 * - `lastMoved`: when `release` last moved, or null when GitHub has no record.
 * - `candidate`: the commit the newest full test pass on main ran on, null when none is fresh.
 * - `released`: the commit `release` is on now.
 * - `staging`: BUILT, BUILDING or BROKEN, for staging's newest build at or before `candidate`.
 * - `match`: matchOn's answer, or the reason the fixtures couldn't be read.
 * - `leagues`: readLeaguesHold's answer: a league's draft or first deadline today, or why they couldn't be read.
 */
export function decide(state) {
  const decision = decideToday(state);
  const { now, scheduled, lastMoved, candidate, released } = state;
  // A run before the window (the winter 06:00 UTC one) is never red: the 07:00 run after it may move.
  const beforeWindow = hourInLondon(now) < PROMOTE_HOUR;
  const stale = scheduled && !beforeWindow && !decision.move && candidate !== released && (!lastMoved || now.getTime() - lastMoved.getTime() >= STALE_DAYS * DAY_MS);
  return stale ? { ...decision, red: true, why: `${decision.why}; live hasn't moved in ${STALE_DAYS} days` } : decision;
}

function decideToday({ now, scheduled, lastMoved, candidate, released, staging, match, leagues }) {
  if (scheduled) {
    const hour = hourInLondon(now);
    if (hour < PROMOTE_HOUR || hour >= PROMOTE_UNTIL_HOUR) return { move: false, red: false, why: `it's ${hour}:00 in London, outside ${PROMOTE_HOUR}:00 to ${PROMOTE_UNTIL_HOUR}:00` };
    if (lastMoved && sameLondonDay(lastMoved, now)) return { move: false, red: false, why: "live already moved today" };
  }
  if (!candidate) return { move: false, red: true, why: `the full test run hasn't passed on ${STAGING_BRANCH} in the last ${NIGHTLY_MAX_AGE_HOURS} hours` };
  const short = candidate.slice(0, 7);
  if (candidate === released) return { move: false, red: false, why: `live is already on ${short}, the last tested commit` };
  if (staging === BUILDING) return { move: false, red: false, why: `staging is still building ${short}` };
  if (staging !== BUILT) return { move: false, red: true, why: `staging's newest build at or before ${short} didn't succeed` };
  if (match) return { move: false, red: false, why: match };
  if (leagues) return { move: false, red: false, why: leagues };
  return { move: true, red: false, why: `moving live up to ${short}` };
}

/** `gh api <path>` and its parsed answer, as a list of pages so either shape reads the same; throws, naming the call, when it fails.
 *  `spawn` is spawnSync or a test's stand-in; the reads below take this as `gh`, so a test can answer for GitHub. */
export function ghApi(path, spawn = spawnSync) {
  const run = spawn("gh", ["api", path], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (run.status !== 0) throw new Error(`gh api ${path} failed: ${run.stderr.trim() || `exit ${run.status}`}`);
  return [JSON.parse(run.stdout)].flat();
}

const branchHead = (repo, branch) => ghApi(`repos/${repo}/branches/${branch}`)[0].commit.sha;

/** When `release` last moved, from GitHub's record of the branch's pushes. */
function lastMove(repo) {
  const [latest] = ghApi(`repos/${repo}/activity?ref=refs/heads/${RELEASE_BRANCH}&per_page=1`);
  return latest ? new Date(latest.timestamp) : null;
}

/** The commit the newest full test pass on main ran on, if it finished within NIGHTLY_MAX_AGE_HOURS. A pull request's
 *  run never counts: a fork's branch may be named main too, and it skips the nightly job. */
export function nightlyPass(repo, now, gh = ghApi) {
  const run = gh(`repos/${repo}/actions/workflows/${NIGHTLY_WORKFLOW}/runs?branch=${STAGING_BRANCH}&status=success&per_page=${RUNS_SEARCHED}`)
    .flatMap((page) => page.workflow_runs ?? [])
    .find(({ event }) => event !== "pull_request");
  if (!run) return null;
  const age = now.getTime() - Date.parse(run.updated_at);
  return age <= NIGHTLY_MAX_AGE_HOURS * HOUR_MS ? run.head_sha : null;
}

/** Whether `sha` is `base` or comes after it. */
const atOrAfter = (repo, base, sha, gh = ghApi) => ["identical", "ahead"].includes(gh(`repos/${repo}/compare/${base}...${sha}`)[0].status);

/** BUILT, BUILDING or BROKEN, for staging's newest real build at or before `sha`: the "Vercel" status on
 *  `sha`, or on the commit before it when Vercel skipped that one's build, and so on back. */
export function stagingState(repo, sha, gh = ghApi) {
  const commits = gh(`repos/${repo}/commits?sha=${sha}&per_page=${COMMITS_SEARCHED}`);
  for (const commit of commits) {
    const vercel = gh(`repos/${repo}/commits/${commit.sha}/status`)[0].statuses?.find((status) => status.context === VERCEL_STATUS);
    if (!vercel) return commit.sha === sha ? BUILDING : BROKEN;
    if (vercel.state === "pending") return BUILDING;
    if (vercel.state !== "success") return BROKEN;
    if (!SKIPPED_BUILD.test(vercel.description ?? "")) return BUILT;
  }
  console.log(`No staging build found in the ${COMMITS_SEARCHED} commits up to ${sha.slice(0, 7)}.`);
  return BROKEN;
}

async function readMatch(now) {
  try {
    const response = await fetch(FPL_FIXTURES_URL);
    if (!response.ok) return `FPL's fixtures couldn't be read (HTTP ${response.status}), so not moving, to be safe`;
    return matchOn(await response.json(), now);
  } catch (error) {
    return `FPL's fixtures couldn't be read (${error.message}), so not moving, to be safe`;
  }
}

/** Moves `release` up from `released` to `candidate`, first leaving BEFORE_BRANCH where live was. Failing at
 *  that only warns: it is for undoing this move, not for making it. `spawn` is spawnSync or a test's stand-in. */
export function moveUp(candidate, released, spawn = spawnSync) {
  const push = (...args) => spawn("git", ["push", ...args], { stdio: "inherit" }).status ?? 1;
  if (push("--force", "origin", `${released}:refs/heads/${BEFORE_BRANCH}`) !== 0) {
    console.log(`::warning::${BEFORE_BRANCH} couldn't be put on ${released.slice(0, 7)}, so putting live back on it may be refused if a workflow changed since.`);
  }
  return push("origin", `${candidate}:refs/heads/${RELEASE_BRANCH}`);
}

/** Puts `release` back on `sha`, an earlier commit of main. */
function backTo(repo, sha, dryRun) {
  if (!/^[0-9a-f]{7,40}$/.test(sha) || !atOrAfter(repo, sha, STAGING_BRANCH)) {
    console.log(`Not moving: ${sha} isn't a commit on ${STAGING_BRANCH}.`);
    return 1;
  }
  console.log(`Putting live back on ${sha.slice(0, 7)}${dryRun ? " (dry run: nothing pushed)" : ""}.`);
  if (dryRun) return 0;
  const push = spawnSync("git", ["push", "--force", "origin", `${sha}:refs/heads/${RELEASE_BRANCH}`], { stdio: "inherit" });
  return push.status ?? 1;
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY;
  const dryRun = process.argv.includes("--dry-run");
  try {
    if (process.env.BACK_TO) return backTo(repo, process.env.BACK_TO.trim(), dryRun);
    const now = new Date();
    const candidate = nightlyPass(repo, now);
    const released = branchHead(repo, RELEASE_BRANCH);
    const decision = decide({
      now,
      // The lead's morning start (TIMED) counts as timed, as GitHub's schedule does.
      scheduled: process.env.GITHUB_EVENT_NAME === "schedule" || process.env.TIMED === "true",
      lastMoved: lastMove(repo),
      candidate,
      released,
      staging: candidate ? stagingState(repo, candidate) : BROKEN,
      match: await readMatch(now),
      leagues: readLeaguesHold(now),
    });
    console.log(`${decision.move ? "Move up" : "Not today"}: ${decision.why}.`);
    // A dry run (a pull request's, say) reports and passes: what it would do is in the log.
    if (dryRun) return 0;
    if (!decision.move) return decision.red ? 1 : 0;
    return moveUp(candidate, released);
  } catch (error) {
    console.log(`Not moving: ${error.message}`);
    return 1;
  }
}

if (ranDirectly(import.meta.url)) process.exit(await main());
