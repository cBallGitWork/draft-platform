import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { REPO_ROOT } from "./repoRoot.mjs";
import { scratchDir } from "./scratchDir.mjs";

// Runs one step of the lead (.github/workflows/lead.yml) as it stands, its shell and its jq, against a
// `gh` that answers with GitHub's shapes, so a test reads what the lead would do from what it says.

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
export const workflowEnv = Object.fromEntries(
  [...lead.slice(lead.indexOf("\nenv:\n"), lead.indexOf("\njobs:\n")).matchAll(/^ {2}(\w+): (?:"([^"]*)"|'([^']*)'|([^\s"'$#]+))/gm)].map(
    ([, key, double, single, plain]) => [key, double ?? single ?? plain],
  ),
);

// The stand-in for GNU `date`, which the lead's runner has and a Mac doesn't: -u, a -d of "<n> days|hours|minutes ago" or
// an ISO time, and the formats the lead asks for.
const FAKE_DATE = `#!/usr/bin/env node
const args = process.argv.slice(2);
const given = args.includes("-d") ? args[args.indexOf("-d") + 1] : null;
const [, count, unit] = given?.match(/^(\\d+) (day|hour|minute)s? ago$/) ?? [];
const at = new Date(count ? Date.now() - count * { day: 86400000, hour: 3600000, minute: 60000 }[unit] : (given ?? Date.now()));
const iso = at.toISOString();
const formats = { "+%F": iso.slice(0, 10), "+%Y-%m-%d": iso.slice(0, 10), "+%H:%M": iso.slice(11, 16), "+%s": Math.floor(at / 1000), "+%FT%TZ": iso.slice(0, 19) + "Z" };
const format = args.find((arg) => arg.startsWith("+"));
if (!(format in formats)) { console.error("no such format here: " + format); process.exit(9); }
console.log(formats[format]);
`;

// The stand-in for `gh`: answers a read from ANSWERS by the first of its keys the call contains, through
// the call's own --jq if it has one, fails one whose answer is null, and writes each change it is asked for to SAID.
const FAKE_GH = `#!/usr/bin/env node
const { spawnSync } = require("node:child_process");
const { appendFileSync, readFileSync } = require("node:fs");
const args = process.argv.slice(2);
const call = args.join(" ");
if (/^issue (create|close)/.test(call)) { appendFileSync(process.env.SAID, JSON.stringify(args) + "\\n"); process.exit(0); }
const found = Object.entries(JSON.parse(readFileSync(process.env.ANSWERS, "utf8"))).find(([key]) => call.includes(key));
if (!found) { console.error("no answer for: " + call); process.exit(9); }
if (found[1] === null) process.exit(1);
if (!args.includes("--jq")) { process.stdout.write(JSON.stringify(found[1])); process.exit(0); }
const { status, stdout, stderr } = spawnSync("jq", ["-r", args[args.indexOf("--jq") + 1]], { input: JSON.stringify(found[1]), encoding: "utf8" });
process.stderr.write(stderr); process.stdout.write(stdout); process.exit(status);
`;

/** Runs the step `name` with these answers, the first match winning; returns what it said and what it asked GitHub to change. */
export function runLeadStep(name, answers, env = {}) {
  const dir = scratchDir("lead-");
  for (const [command, script] of Object.entries({ gh: FAKE_GH, date: FAKE_DATE })) {
    writeFileSync(join(dir, command), script);
    chmodSync(join(dir, command), 0o755);
  }
  writeFileSync(join(dir, "answers.json"), JSON.stringify(answers));
  const { status, stdout, stderr } = spawnSync("bash", ["-e", "-c", stepScript(name)], {
    encoding: "utf8",
    env: { ...workflowEnv, PATH: `${dir}:${process.env.PATH}`, RUNNER_TEMP: dir, ANSWERS: join(dir, "answers.json"), SAID: join(dir, "said"), GH_REPO: "o/r", MAIN: "main", OWNER: "craig", DRY_RUN: "false", ...env },
  });
  const file = (named) => (existsSync(join(dir, named)) ? readFileSync(join(dir, named), "utf8") : "");
  return { status, stdout, stderr, alarms: file("alarms.md"), changes: file("said").split("\n").filter(Boolean).map((line) => JSON.parse(line)) };
}
