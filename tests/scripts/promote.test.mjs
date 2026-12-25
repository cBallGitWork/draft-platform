// The once-a-day move up from staging to live (spec/20, S20.20; #2464): when it moves, and why not.

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { BEFORE_BRANCH, BROKEN, BUILDING, BUILT, COMMITS_SEARCHED, KICKOFF_GAP_MINUTES, LATE_START_HOURS, PROMOTE_HOUR, PROMOTE_UNTIL_HOUR, RELEASE_BRANCH, RELEASE_HOLDS, STALE_DAYS, TESTED_BRANCH, decide, ghApi, hourInLondon, leaguesHold, matchOn, moveUp, nightlyPass, readLeaguesHold, sameLondonDay, stagingState } from "../../scripts/promote.mjs";
import { DEPLOY_KEY_SETTING } from "../../scripts/release.mjs";
import { LIVE_WINDOW_MS } from "../../convex/football/feed/dueMatches.ts";
import { REPO_ROOT } from "../support/scripts/repoRoot.mjs";

const workflow = readFileSync(join(REPO_ROOT, ".github/workflows/promote.yml"), "utf8");
const lead = readFileSync(join(REPO_ROOT, ".github/workflows/lead.yml"), "utf8");
const SEVEN_WINTER = new Date("2026-11-17T07:00:00Z"); // 07:00 GMT
const SEVEN_SUMMER = new Date("2026-08-17T06:00:00Z"); // 07:00 BST
const TESTED = "a".repeat(40);
const OLD = "b".repeat(40);
const YESTERDAY = new Date("2026-11-16T07:00:00Z");
const ready = { now: SEVEN_WINTER, scheduled: true, lastMoved: YESTERDAY, candidate: TESTED, released: OLD, staging: BUILT, match: null };

/** moveUp's pushes, each as its arguments, with the exit codes git gives them in turn. */
function pushesOf(...statuses) {
  const pushes = [];
  const status = moveUp(TESTED, OLD, (program, args) => {
    pushes.push([program, ...args].join(" "));
    return { status: statuses[pushes.length - 1] };
  });
  return { pushes, status };
}

test("a move up leaves a branch where live was, then moves live, so it can be put straight back", () => {
  expect(pushesOf(0, 0)).toEqual({
    pushes: [`git push --force origin ${OLD}:refs/heads/${BEFORE_BRANCH}`, `git push origin ${TESTED}:refs/heads/${RELEASE_BRANCH}`],
    status: 0,
  });
});

test("live still moves when the branch behind it can't, and a refused move fails the run", () => {
  expect(pushesOf(1, 0)).toMatchObject({ status: 0, pushes: { length: 2 } });
  expect(pushesOf(0, 1).status).toBe(1);
});

test("the full run on main holds the commit it passed on, on the branch promote.mjs names, and never on a pull request", () => {
  const verify = readFileSync(join(REPO_ROOT, ".github/workflows/verify.yml"), "utf8");
  const job = verify.slice(verify.indexOf("  mark-tested:"), verify.indexOf("  nightly-alert:"));
  expect(job).toContain(`"$GITHUB_SHA:refs/heads/${TESTED_BRANCH}"`);
  expect(job).toContain("needs: [verify, smoke, nightly, clicker]");
  expect(job).toContain("github.event_name != 'pull_request' && github.ref_name == github.event.repository.default_branch");
});

test("it runs at 07:00 London in winter and summer, from release's branch name Vercel builds as live", () => {
  expect(PROMOTE_HOUR).toBe(7);
  expect(RELEASE_BRANCH).toBe("release");
  expect(hourInLondon(SEVEN_WINTER)).toBe(PROMOTE_HOUR);
  expect(hourInLondon(SEVEN_SUMMER)).toBe(PROMOTE_HOUR);
  // the two UTC times cover GMT and BST
  expect(workflow).toContain("cron: '0 6,7 * * *'");
});

test("a tested commit staging built, with no match on, moves up", () => {
  expect(decide(ready)).toEqual({ move: true, red: false, why: `moving live up to ${TESTED.slice(0, 7)}` });
});

test("a timed run outside 07:00 to 12:00 London waits; one by hand doesn't", () => {
  const sixInWinter = new Date("2026-11-17T06:00:00Z");
  expect(decide({ ...ready, now: sixInWinter })).toMatchObject({ move: false, red: false });
  expect(decide({ ...ready, now: sixInWinter, scheduled: false }).move).toBe(true);
  expect(PROMOTE_UNTIL_HOUR).toBe(12);
  expect(decide({ ...ready, now: new Date("2026-11-17T12:00:00Z") }).move).toBe(false);
});

test("GitHub starting the run late still moves, but only once a London day", () => {
  const late = new Date("2026-11-17T09:40:00Z");
  expect(decide({ ...ready, now: late }).move).toBe(true);
  // summer's second run, an hour after the first moved
  const movedThisMorning = new Date("2026-08-17T06:00:30Z");
  expect(sameLondonDay(movedThisMorning, new Date("2026-08-17T07:00:00Z"))).toBe(true);
  expect(decide({ ...ready, now: new Date("2026-08-17T07:00:00Z"), lastMoved: movedThisMorning })).toMatchObject({ move: false, red: false, why: "live already moved today" });
  // by hand, it moves again the same day
  expect(decide({ ...ready, lastMoved: SEVEN_WINTER, scheduled: false }).move).toBe(true);
});

test("no nightly pass, or a failed staging build, waits and turns red", () => {
  expect(decide({ ...ready, candidate: null })).toMatchObject({ move: false, red: true });
  expect(decide({ ...ready, staging: BROKEN })).toMatchObject({ move: false, red: true });
});

test("a staging build still running waits quietly", () => {
  expect(decide({ ...ready, staging: BUILDING })).toMatchObject({ move: false, red: false });
});

test("live already on the tested commit, or a match on, waits quietly", () => {
  expect(decide({ ...ready, released: TESTED })).toMatchObject({ move: false, red: false });
  expect(decide({ ...ready, match: "a match is on" })).toMatchObject({ move: false, red: false, why: "a match is on" });
});

test("a league's draft day or first deadline waits quietly, as a match does (S20.33)", () => {
  const held = leaguesHold({ draftsToday: 1, draftsRunning: 0, firstDeadlinesToday: 2 });
  expect(held).toBe("1 league draft(s) set for today, 2 league(s) with their first deadline today: live waits for tomorrow morning");
  expect(leaguesHold({ draftsToday: 0, draftsRunning: 1, firstDeadlinesToday: 0 })).toContain("1 league draft(s) still running");
  expect(leaguesHold({ draftsToday: 0, draftsRunning: 0, firstDeadlinesToday: 0 })).toBeNull();
  expect(decide({ ...ready, leagues: held })).toEqual({ move: false, red: false, why: held });
  expect(decide({ ...ready, leagues: null }).move).toBe(true);
});

test("the leagues are read from the live deployment with its key; unreadable holds, no key warns and checks nothing (S20.33)", () => {
  const key = { [DEPLOY_KEY_SETTING]: "prod:secret" };
  const answering = (status, stdout, stderr = "") => (command, args, options) => {
    expect(args.slice(0, 2)).toEqual(["run", RELEASE_HOLDS]);
    expect(JSON.parse(args[2])).toEqual({ now: SEVEN_WINTER.getTime() });
    expect(options.env).toBe(key);
    return { status, stdout, stderr };
  };
  expect(readLeaguesHold(SEVEN_WINTER, key, answering(0, '{"draftsToday":0,"draftsRunning":1,"firstDeadlinesToday":0}'))).toContain("still running");
  expect(readLeaguesHold(SEVEN_WINTER, key, answering(0, '{"draftsToday":0,"draftsRunning":0,"firstDeadlinesToday":0}'))).toBeNull();
  expect(readLeaguesHold(SEVEN_WINTER, key, answering(1, "", "Unauthorized"))).toContain("couldn't be read (Unauthorized), so not moving");
  expect(readLeaguesHold(SEVEN_WINTER, key, answering(0, "not json"))).toContain("so not moving");
  const never = () => { throw new Error("ran convex with no key"); };
  expect(readLeaguesHold(SEVEN_WINTER, {}, never)).toBeNull();
});

test("a match is on while started and not finished, or kicking off within the gap", () => {
  const now = SEVEN_WINTER;
  const at = (minutes) => new Date(now.getTime() + minutes * 60_000).toISOString();
  expect(matchOn([{ id: 1, started: true, finished_provisional: false, finished: false, kickoff_time: at(-30) }], now)).toContain("fixture 1");
  expect(matchOn([{ id: 2, started: true, finished_provisional: true, finished: false, kickoff_time: at(-120) }], now)).toBeNull();
  expect(matchOn([{ id: 3, started: false, kickoff_time: at(KICKOFF_GAP_MINUTES - 1) }], now)).toContain("fixture 3");
  expect(matchOn([{ id: 4, started: false, kickoff_time: at(KICKOFF_GAP_MINUTES + 1) }], now)).toBeNull();
  expect(matchOn([{ id: 5, started: false, kickoff_time: null }], now)).toBeNull();
});

test("a match past its kickoff that FPL hasn't marked started is on, for as long as a match is read live (S20.20)", () => {
  const kickedOff = (minutesAgo, rest) => [{ id: 6, started: false, finished_provisional: false, finished: false, kickoff_time: new Date(SEVEN_WINTER.getTime() - minutesAgo * 60_000).toISOString(), ...rest }];
  expect(matchOn(kickedOff(1), SEVEN_WINTER)).toContain("fixture 6");
  expect(LATE_START_HOURS * 3_600_000).toBe(LIVE_WINDOW_MS);
  expect(matchOn(kickedOff(LATE_START_HOURS * 60), SEVEN_WINTER)).toContain("fixture 6");
  // called off with its old kickoff still listed: it holds that long and no longer
  expect(matchOn(kickedOff(LATE_START_HOURS * 60 + 1), SEVEN_WINTER)).toBeNull();
  expect(matchOn(kickedOff(120, { finished: true }), SEVEN_WINTER)).toBeNull();
});

test("live left behind for two days turns a timed run red, whatever kept it back; one by hand doesn't", () => {
  expect(STALE_DAYS).toBe(2);
  const longAgo = new Date(SEVEN_WINTER.getTime() - STALE_DAYS * 86_400_000);
  const afternoon = new Date("2026-11-17T15:00:00Z");
  expect(decide({ ...ready, now: afternoon, lastMoved: longAgo })).toMatchObject({ move: false, red: true });
  expect(decide({ ...ready, now: afternoon, lastMoved: YESTERDAY })).toMatchObject({ move: false, red: false });
  expect(decide({ ...ready, lastMoved: longAgo, match: "a match is on" })).toMatchObject({ move: false, red: true });
  expect(decide({ ...ready, now: afternoon, lastMoved: longAgo, scheduled: false }).move).toBe(true);
  // the early run before 07:00 London (3 Dec 2026's 06:00 winter run) waits for the 07:00 one, never red
  expect(decide({ ...ready, now: new Date("2026-11-17T06:54:00Z"), lastMoved: longAgo })).toMatchObject({ move: false, red: false });
  // nothing new to move: never red
  expect(decide({ ...ready, now: afternoon, lastMoved: longAgo, released: TESTED })).toMatchObject({ move: false, red: false });
});

test("the lead starts the timed run from 07:00 to 12:00 London, since GitHub's schedule runs late", () => {
  expect(workflow).toContain("TIMED: ${{ inputs.timed == true }}");
  expect(lead).toContain("gh workflow run promote.yml --ref \"$MAIN\" -f timed=true");
  expect(lead).toContain(`[ "$hour" -lt ${PROMOTE_HOUR} ] || [ "$hour" -ge ${PROMOTE_UNTIL_HOUR} ]`);
});

test("only a real timed run counts as the morning's: one by hand or a dry run doesn't stop the lead's (S20.20)", () => {
  const [, timedName, otherName] = workflow.match(/^run-name: \$\{\{ inputs\.timed == true && inputs\.dry_run != true && '([^']+)' \|\| '([^']+)' \}\}$/m) ?? [];
  const move = lead.slice(lead.indexOf("- name: The morning move to live")); // "See why live held" reads the same runs, above it
  const [, fields, filter] = move.match(/gh run list --workflow promote\.yml .*--json (\S+) \\\n\s+--jq '([^']+)'/) ?? [];
  expect(fields?.split(",").sort()).toEqual(["createdAt", "displayTitle"]);
  const counted = (...titles) => spawnSync("jq", ["-r", filter], { input: JSON.stringify(titles.map((displayTitle) => ({ displayTitle, createdAt: `${displayTitle} started` }))), encoding: "utf8" }).stdout.trim();
  expect(counted(otherName)).toBe("");
  expect(counted(otherName, timedName)).toBe(`${timedName} started`);
});

/** A stand-in for `gh api`: answers each call from the first route whose text the path holds, and throws as ghApi does for one it has none for. */
const github = (routes) => (path) => {
  const route = Object.keys(routes).find((part) => path.includes(part));
  if (!route) throw new Error(`gh api ${path} failed: HTTP 502`);
  return [routes[route]].flat();
};
const REPO = "owner/repo";
const LATER = "c".repeat(40);
const runs = (...workflow_runs) => ({ workflow_runs });

test("the candidate is the newest full test pass on main, only while it is under 30 hours old (S20.20)", () => {
  const passed = (hoursAgo) => github({ "actions/workflows": runs({ head_sha: TESTED, updated_at: new Date(SEVEN_WINTER.getTime() - hoursAgo * 3_600_000).toISOString() }) });
  expect(nightlyPass(REPO, SEVEN_WINTER, passed(4))).toBe(TESTED);
  expect(nightlyPass(REPO, SEVEN_WINTER, passed(31))).toBeNull();
  expect(nightlyPass(REPO, SEVEN_WINTER, github({ "actions/workflows": runs() }))).toBeNull();
});

test("a pull request's run from a branch named main is never the candidate", () => {
  const updated_at = new Date(SEVEN_WINTER.getTime() - 3_600_000).toISOString();
  const pullRequest = { head_sha: LATER, updated_at, event: "pull_request" };
  const nightly = { head_sha: TESTED, updated_at, event: "schedule" };
  expect(nightlyPass(REPO, SEVEN_WINTER, github({ "actions/workflows": runs(pullRequest, nightly) }))).toBe(TESTED);
  expect(nightlyPass(REPO, SEVEN_WINTER, github({ "actions/workflows": runs(pullRequest) }))).toBeNull();
});

/** GitHub's answers for the commits up to TESTED, each with its Vercel status: [sha, state, description]. */
const history = (...commits) => github({
  "/commits?": commits.map(([sha]) => ({ sha })),
  ...Object.fromEntries(commits.map(([sha, state, description]) => [`commits/${sha}/status`, { statuses: state ? [{ context: "Vercel", state, description }, { context: "other", state: "failure" }] : [] }])),
});

test("staging's build of the candidate decides, read from Vercel's status: built, still building, or broken (S20.20)", () => {
  expect(stagingState(REPO, TESTED, history([TESTED, "success", "Deployment has completed"]))).toBe(BUILT);
  expect(stagingState(REPO, TESTED, history([TESTED, "pending", "Building"]))).toBe(BUILDING);
  // Vercel hasn't posted yet on the candidate
  expect(stagingState(REPO, TESTED, history([TESTED, null]))).toBe(BUILDING);
  for (const state of ["failure", "error"]) expect(stagingState(REPO, TESTED, history([TESTED, state, "Deployment has failed"]))).toBe(BROKEN);
});

test("a commit whose build Vercel skipped takes the newest real build before it (S20.20)", () => {
  const skipped = [TESTED, "success", "Canceled by Ignored Build Step"];
  expect(stagingState(REPO, TESTED, history(skipped, [LATER, "success", "Canceled by Ignored Build Step"], [OLD, "success", "Deployment has completed"]))).toBe(BUILT);
  expect(stagingState(REPO, TESTED, history(skipped, [OLD, "failure", "Deployment has failed"]))).toBe(BROKEN);
  // no real build in the commits searched
  expect(COMMITS_SEARCHED).toBe(100);
  expect(stagingState(REPO, TESTED, history(skipped))).toBe(BROKEN);
});

test("a failed gh call stops the run naming the call, never reading as no pass or a failed staging build (S20.20)", () => {
  const failed = () => ({ status: 1, stdout: "", stderr: "HTTP 502: Bad Gateway" });
  expect(() => ghApi("repos/owner/repo/branches/release", failed)).toThrow("gh api repos/owner/repo/branches/release failed: HTTP 502: Bad Gateway");
  expect(ghApi("any", () => ({ status: 0, stdout: "[1,2]", stderr: "" }))).toEqual([1, 2]);
  expect(() => nightlyPass(REPO, SEVEN_WINTER, github({}))).toThrow(/actions\/workflows.*failed/);
  // the status call failing part-way through the staging search
  expect(() => stagingState(REPO, TESTED, github({ "/commits?": [{ sha: OLD }] }))).toThrow(/status.*failed/);
});
