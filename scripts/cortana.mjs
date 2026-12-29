#!/usr/bin/env node
// Cortana (Forge kit; Spark, forge#93): the one way a Spark hunter touches a project's server. It calls
// one public Convex function on the project's dev deployment, as one of the run's throwaway accounts
// (or signed out), prints the status and the answer with anything secret-looking hidden, and logs the
// call. Hunters never see a key: the Convex CLI signs the call with the project's own login.
//
// What it refuses, in code, not by asking nicely (Josh's handover: an undeletable account and a printed
// key were the early slips): any deployment but the one the settings name, internal functions, more writes than the run's cap,
// more accounts than its cap, a finished run, and a run folder git would commit.
//
// The project's settings are .studio/spark.json (kit/.studio/spark.example.json shows them).
// Run from the project:
//   node scripts/cortana.mjs start [accounts]              makes the run's accounts, prints the run id
//   node scripts/cortana.mjs call <run> <A|B|…|none> <file:function> ['{"args":1}']
//   node scripts/cortana.mjs finish <run>                  deletes the accounts, lists what's left
import { spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { hideSecrets } from "./spark-secrets.mjs";

export const CONFIG_PATH = ".studio/spark.json";
/** Where a run's state and log are kept in the project; git must ignore it. */
export const RUNS_DIR = ".spark/runs";
/** Josh's caps, which held: at most 7 accounts and 50 writes a run. A project may set lower. */
const MAX_ACCOUNTS = 7;
const MAX_WRITES = 50;
/** What one answer may print, so a call never floods a hunter's context. */
const BODY_LIMIT = 4000;
/** The name a call uses to go signed out, as the control beside a signed-in call. */
export const SIGNED_OUT = "none";
const WRITE_TYPES = new Set(["Mutation", "Action"]);
const FUNCTION_NAME = /^[\w/-]+(:\w+)?$/;
const PLACEHOLDER = /\{(\w+)\}/g;

/** The project's settings, or why they can't be used. */
export function readConfig(text) {
  let config;
  try {
    config = JSON.parse(text);
  } catch (error) {
    throw new Error(`${CONFIG_PATH} is not valid JSON (${error.message})`, { cause: error });
  }
  const { accounts, identity, huntUrl, maxAccounts = MAX_ACCOUNTS, maxWrites = MAX_WRITES } = config ?? {};
  if (typeof accounts?.make !== "string" || typeof accounts?.clear !== "string") {
    throw new Error(`${CONFIG_PATH}: "accounts" names the project's internal functions that make and clear a run's accounts, such as {"make": "e2e/spark:makeAccounts", "clear": "e2e/spark:clearAccounts"}`);
  }
  if (typeof identity !== "object" || identity === null || typeof identity.subject !== "string") {
    throw new Error(`${CONFIG_PATH}: "identity" is the signed-in identity Convex is given, with {field}s filled from each account, such as {"subject": "{userId}|spark"}`);
  }
  if (typeof huntUrl !== "string" || !huntUrl.startsWith("https://")) {
    throw new Error(`${CONFIG_PATH}: "huntUrl" is the address of the one deployment Spark may call, the project's dev one; Cortana refuses every other`);
  }
  for (const [name, value, most] of [["maxAccounts", maxAccounts, MAX_ACCOUNTS], ["maxWrites", maxWrites, MAX_WRITES]]) {
    if (!Number.isInteger(value) || value < 1 || value > most) throw new Error(`${CONFIG_PATH}: "${name}" is a whole number from 1 to ${most}`);
  }
  return { accounts, identity, huntUrl: huntUrl.replace(/\/$/, ""), maxAccounts, maxWrites };
}

/** How `convex run` names a function from function-spec's identifier: "leagues/teams.js:rename" is "leagues/teamSettings:rename". */
export const functionName = (identifier) => identifier.replace(/\.js(?=:|$)/, "").replace(/:default$/, "");

/** function-spec's answer as the deployment's address and each function's type and visibility, by name. */
export function readSpec(text) {
  const spec = JSON.parse(text);
  if (typeof spec?.url !== "string" || !Array.isArray(spec.functions)) throw new Error("convex function-spec gave no url and functions");
  const functions = Object.fromEntries(spec.functions.filter((each) => each.identifier && each.functionType !== "HttpAction")
    .map((each) => [functionName(each.identifier), { type: each.functionType, visibility: each.visibility?.kind ?? "public" }]));
  return { url: spec.url.replace(/\/$/, ""), functions };
}

/** The identity Convex is given for one account: each {field} in the settings filled from it. */
export function identityFor(template, account) {
  const fill = (value) => (typeof value === "string"
    ? value.replace(PLACEHOLDER, (whole, field) => {
      if (account[field] === undefined) throw new Error(`the account has no "${field}" for ${CONFIG_PATH}'s identity`);
      return String(account[field]);
    })
    : value);
  return Object.fromEntries(Object.entries(template).map(([key, value]) => [key, fill(value)]));
}

/** The run's accounts as the project's make function returned them, named A, B, C… */
export function nameAccounts(made, wanted) {
  if (!Array.isArray(made) || made.length !== wanted || !made.every((each) => each && typeof each === "object")) {
    throw new Error(`the make function must return a list of ${wanted} accounts`);
  }
  return Object.fromEntries(made.map((account, i) => [String.fromCharCode(65 + i), account]));
}

/** Why this call can't go, or null: the run is open, the account is the run's, the function is public, and a write is under the cap. */
export function refusal({ run, spec, writes, account, name, maxWrites }) {
  if (run.finished) return `run ${run.id} is finished`;
  if (account !== SIGNED_OUT && !(account in run.accounts)) return `the run's accounts are ${Object.keys(run.accounts).join(", ")} and ${SIGNED_OUT}, not "${account}"`;
  if (!FUNCTION_NAME.test(name)) return `"${name}" isn't a function name, such as leagues/teamSettings:rename`;
  const fn = spec.functions[name];
  if (!fn) return `the deployment has no function "${name}"`;
  if (fn.visibility !== "public") return `"${name}" is internal: hunters go through the doors a user has, and only public functions are those`;
  if (WRITE_TYPES.has(fn.type) && writes >= maxWrites) return `the run has made its ${maxWrites} writes`;
  return null;
}

/** The answer, secrets hidden and cut to BODY_LIMIT. */
export function shown(text) {
  const hidden = hideSecrets(text.trim());
  return hidden.length > BODY_LIMIT ? `${hidden.slice(0, BODY_LIMIT)}\n[cut: ${hidden.length - BODY_LIMIT} more characters]` : hidden;
}

/** Why the deployment can't be used, or null. `env` is the process's. */
export function deploymentRefusal(spec, config, env) {
  if (env.CONVEX_DEPLOY_KEY) return "CONVEX_DEPLOY_KEY is set, which can point the CLI at any deployment: unset it, so the project's dev deployment is used";
  if (spec.url !== config.huntUrl) return `the CLI points at ${spec.url}, not ${config.huntUrl}: Spark calls only the deployment ${CONFIG_PATH} names`;
  return null;
}

/** `npx convex …` in the project: its status and output. Never `--prod`. */
function convexCli(root, args) {
  if (args.includes("--prod")) throw new Error("Cortana never passes --prod");
  const result = spawnSync("npx", ["convex", ...args], { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  if (result.error) throw result.error;
  return { status: result.status ?? 1, stdout: result.stdout ?? "", stderr: result.stderr ?? "" };
}

/** A run's id: when it started and four random letters, so the project's accounts carry it. */
export const runId = (now = new Date()) => `spark-${now.toISOString().slice(0, 16).replace(/[-:T]/g, "")}-${Math.random().toString(36).slice(2, 6)}`;

/**
 * The three commands. `convex(args)` runs the Convex CLI in the project (a test passes a fake);
 * `git(args)` gives git's status. Returns what to print and the exit code.
 */
export function cortana(argv, { root = process.cwd(), env = process.env, convex = (args) => convexCli(root, args),
  git = (args) => spawnSync("git", args, { cwd: root }).status, now = () => new Date() } = {}) {
  const config = readConfig(readFileSync(join(root, CONFIG_PATH), "utf8"));
  const [command, ...rest] = argv;
  const runDir = (id) => join(root, RUNS_DIR, id);
  const readRun = (id) => {
    if (!/^spark-[\w-]+$/.test(id ?? "") || !existsSync(join(runDir(id), "run.json"))) throw new Error(`no run "${id}": start one with node scripts/cortana.mjs start`);
    return JSON.parse(readFileSync(join(runDir(id), "run.json"), "utf8"));
  };
  const saveRun = (run) => writeFileSync(join(runDir(run.id), "run.json"), `${JSON.stringify(run, null, 2)}\n`);
  const admin = (name, args) => {
    const result = convex(["run", name, JSON.stringify(args)]);
    if (result.status !== 0) throw new Error(`${name} failed: ${shown(result.stderr || result.stdout)}`);
    return JSON.parse(result.stdout);
  };

  if (command === "start") {
    const wanted = rest[0] === undefined ? 2 : Number(rest[0]);
    if (!Number.isInteger(wanted) || wanted < 1 || wanted > config.maxAccounts) throw new Error(`a run has 1 to ${config.maxAccounts} accounts`);
    if (git(["check-ignore", "-q", RUNS_DIR]) !== 0) throw new Error(`git doesn't ignore ${RUNS_DIR}: add .spark/ to .gitignore first, so no run's log is committed`);
    const specResult = convex(["function-spec"]);
    if (specResult.status !== 0) throw new Error(`convex function-spec failed: ${shown(specResult.stderr)}`);
    const spec = readSpec(specResult.stdout);
    const live = deploymentRefusal(spec, config, env);
    if (live) throw new Error(live);
    const id = runId(now());
    mkdirSync(runDir(id), { recursive: true });
    writeFileSync(join(runDir(id), "spec.json"), JSON.stringify(spec));
    const run = { id, startedAt: now().toISOString(), url: spec.url, accounts: {}, finished: false };
    saveRun(run);
    run.accounts = nameAccounts(admin(config.accounts.make, { runId: id, count: wanted }), wanted);
    saveRun(run);
    // Each account as the project made it, so a hunter knows its league, team and part.
    const lines = Object.entries(run.accounts).map(([name, account]) => `${name}: ${hideSecrets(JSON.stringify(account))}`);
    return { out: `${id}\n${lines.join("\n")}\nwrites allowed: ${config.maxWrites}`, code: 0 };
  }

  if (command === "call") {
    const [id, account, name, argsText = "{}"] = rest;
    const run = readRun(id);
    const spec = JSON.parse(readFileSync(join(runDir(id), "spec.json"), "utf8"));
    const live = deploymentRefusal(spec, config, env);
    if (live) throw new Error(live);
    let args;
    try {
      args = JSON.parse(argsText);
    } catch {
      throw new Error("the arguments must be one JSON object");
    }
    if (args === null || typeof args !== "object" || Array.isArray(args)) throw new Error("the arguments must be one JSON object");
    const logPath = join(runDir(id), "calls.jsonl");
    const log = existsSync(logPath) ? readFileSync(logPath, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
    const writes = log.filter((each) => each.sent && WRITE_TYPES.has(each.type)).length;
    const type = spec.functions[name]?.type ?? null;
    const record = { at: now().toISOString(), as: account, function: name, type, args: JSON.parse(hideSecrets(JSON.stringify(args))) };
    const refused = refusal({ run, spec, writes, account, name, maxWrites: config.maxWrites });
    if (refused) {
      appendFileSync(logPath, `${JSON.stringify({ ...record, sent: false, refused })}\n`);
      return { out: `refused: ${refused}`, code: 2 };
    }
    const identity = account === SIGNED_OUT ? [] : ["--identity", JSON.stringify(identityFor(config.identity, run.accounts[account]))];
    const result = convex(["run", ...identity, name, JSON.stringify(args)]);
    const body = shown(result.status === 0 ? result.stdout : result.stderr || result.stdout);
    appendFileSync(logPath, `${JSON.stringify({ ...record, sent: true, ok: result.status === 0, body })}\n`);
    const left = WRITE_TYPES.has(type) ? `; writes left ${config.maxWrites - writes - 1}` : "";
    return { out: `${result.status === 0 ? "ok" : "error"} (${type}${left})\n${body}`, code: 0 };
  }

  if (command === "finish") {
    const run = readRun(rest[0]);
    if (run.finished) return { out: `run ${run.id} was already finished`, code: 0 };
    const cleared = admin(config.accounts.clear, { runId: run.id });
    const left = Array.isArray(cleared?.left) ? cleared.left : [];
    run.finished = true;
    run.finishedAt = now().toISOString();
    run.left = left;
    saveRun(run);
    return { out: left.length ? `finished; left behind, to clear by hand:\n${left.map((each) => `- ${hideSecrets(JSON.stringify(each))}`).join("\n")}` : "finished; nothing left behind", code: left.length ? 1 : 0 };
  }

  throw new Error("use: cortana.mjs start [accounts] | call <run> <account|none> <file:function> [args] | finish <run>");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    const { out, code } = cortana(process.argv.slice(2));
    console.log(out);
    process.exitCode = code;
  } catch (error) {
    console.error(hideSecrets(error.message));
    process.exitCode = 1;
  }
}
