#!/usr/bin/env node
// Fails a pull request that gives a spec answer an ID another open one gives a different answer. Each
// passes alone, as neither is on main, and the second to merge then turns every pull request red: on
// 24 Dec 2026 `S05.80` did, and two more were waiting (Craig: "Yes, build it").
// One of the two keeps the ID, so they never both renumber: the one whose `checks` job has passed, as it
// may merge at any moment, else the older pull request, unless its `checks` failed: it has a push to come,
// whose own run finds the other passed and gives the ID up.
// Run in verify.yml's `checks` job, last, so the other's result is as fresh as it can be; or from the
// repo: `node scripts/spec-ids-open.mjs <this pull request's number>`. Reads GitHub through `gh`.

import { execFileSync } from "node:child_process";
import { relative } from "node:path";
import { BASE, branchCheck } from "./branchCheck.mjs";
import { givenIn, isSpecFile, repoFiles, SPEC_ROOT } from "./spec-ids.mjs";
import { ranDirectly } from "./thisScript.mjs";

/** The verify.yml job this runs in: another pull request's pass there means its IDs were let through. */
const CHECKS_JOB = "checks";
/** Far more than are ever open: past it this fails, never skips one. */
const OPEN_MOST = 200;

/** Every ID `specs` (spec file names and texts) give, with its words. */
export const givenBy = (specs) => new Map(specs.flatMap(([, text]) => [...givenIn(text)]));

/** How a pull request's newest `checks` run stands, from its statusCheckRollup: "passed", "failed", or
 *  "waiting" while it runs or has yet to. */
export function checksState(rollup) {
  const runs = (rollup ?? []).filter(({ name }) => name === CHECKS_JOB);
  const newest = runs.reduce((latest, run) => (latest === undefined || run.startedAt > latest.startedAt ? run : latest), undefined);
  if (!newest?.conclusion) return "waiting";
  return newest.conclusion === "SUCCESS" ? "passed" : "failed";
}

/** The next ID free in `id`'s spec file, past every one in `taken`, which it joins. */
function nextFree(id, taken) {
  const [file] = id.split(".");
  const used = [...taken].filter((each) => each.startsWith(`${file}.`)).map((each) => Number(each.split(".")[1]));
  const next = `${file}.${Math.max(...used) + 1}`;
  taken.add(next);
  return next;
}

/** Each ID `mine` has to give up, as a line saying to whom and what to use instead. `main` is what
 *  origin/main gives, `mine` this pull request's `number` and `given`, `others` each other open one's,
 *  with its `url`, `title` and how its `checks` stand. The same words under one ID are the
 *  same answer, on both on purpose. */
export function clashes(main, mine, others) {
  const taken = new Set([main, mine.given, ...others.map(({ given }) => given)].flatMap((given) => [...given.keys()]));
  const problems = [];
  for (const [id, words] of mine.given) {
    if (main.has(id)) continue;
    const keeper = others.find(({ number, given, checks }) => given.has(id) && given.get(id) !== words && (checks === "passed" || (checks === "waiting" && number < mine.number)));
    if (keeper === undefined) continue;
    problems.push(
      `${id} is another answer's in ${keeper.url} ("${keeper.title}"), which keeps it: give yours here ${nextFree(id, taken)}, in the spec and in every comment, test and title naming it`,
    );
  }
  return problems;
}

function gh(...args) {
  return JSON.parse(execFileSync("gh", args, { encoding: "utf8", maxBuffer: 1 << 28 }));
}

if (ranDirectly(import.meta.url)) {
  const { fail, git } = branchCheck("open spec IDs");
  const number = Number(process.argv[2]);
  if (!Number.isInteger(number) || number <= 0) fail("say which pull request this is: node scripts/spec-ids-open.mjs <number>");
  const open = gh("pr", "list", "--state", "open", "--base", "main", "--limit", String(OPEN_MOST), "--json", "number,title,url,headRefOid,statusCheckRollup");
  if (open.length === OPEN_MOST) fail(`${OPEN_MOST} pull requests are open, as many as this reads: raise OPEN_MOST`);
  const others = open.filter((each) => each.number !== number);
  if (others.length > 0) git("fetch", "--quiet", "--no-tags", "origin", ...others.map((each) => `refs/pull/${each.number}/head`));
  const specsAt = (commit) =>
    git("ls-tree", "-r", "--name-only", commit, "--", SPEC_ROOT)
      .split("\n")
      .filter((path) => path !== "" && isSpecFile(path))
      .map((path) => [relative(SPEC_ROOT, path), git("show", `${commit}:${path}`)]);
  const problems = clashes(
    givenBy(specsAt(BASE)),
    { number, given: givenBy(repoFiles(process.cwd()).specs) },
    others.map(({ headRefOid, statusCheckRollup, ...each }) => ({ ...each, given: givenBy(specsAt(headRefOid)), checks: checksState(statusCheckRollup) })),
  );
  if (problems.length > 0) fail(problems.join("\nopen spec IDs: "));
  console.log(`open spec IDs: none clashes with the ${others.length} other open pull requests'`);
}
