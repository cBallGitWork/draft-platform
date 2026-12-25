// The backup before a release (spec/20, Rolling back, S20.9; #1996): a release that could strand saved
// data (a table or field removed, a type narrowed) takes a backup first or stops, and one that
// doesn't, the same shape or only added to, goes straight through, with no export read from the
// live database. The Convex CLI is faked; the shapes are the real convex/schema.ts's.

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import {
  DEPLOY_ARGS,
  DEPLOY_KEY_SETTING,
  FINGERPRINT_ENV,
  SHAPE_ENV_PREFIX,
  SHAPE_PARTS_MAX,
  TEST_ONLY_SETTINGS,
  TIMED_JOBS_ON,
  VERCEL_ENV,
  VERCEL_PRODUCTION,
  release,
  schemaJson,
  testSettingRefusal,
} from "../../scripts/release.mjs";
import { fingerprintOf, savedShape, shapeFingerprint, shapeParts } from "../../scripts/schema-shape.mjs";
import { OUTSIDE_WORLD_SETTING, TIMED_JOBS_SETTING } from "../../convex/outbound/deploymentSettings.ts";
import { DEPLOY_KEY } from "../support/scripts/liveSetup.harness.mjs";
import { REPO_ROOT } from "../support/scripts/repoRoot.mjs";
import { scratchDir } from "../support/scripts/scratchDir.mjs";

const SCRIPT = join(REPO_ROOT, "scripts/release.mjs");
const BACKUP_PATH = "/backups/backup.zip";
const SNAPSHOT = "1730000000000000000";
const OK = { status: 0, stdout: "", stderr: "" };
const SNAPSHOT_LINE = `Created snapshot export at timestamp ${SNAPSHOT}`;
const partEnv = (n) => `${SHAPE_ENV_PREFIX}${n}`;

// The real schema's shape, and the same with one field fewer in its first table: from one to the
// other adds a field, from the other back drops it.
const schema = JSON.parse(await schemaJson(join(REPO_ROOT, "convex/schema.ts")));
const NOW = savedShape(JSON.stringify(schema));
const [firstTable, ...otherTables] = NOW.shape;
const [droppedField, ...keptFields] = Object.entries(firstTable.documentType.value);
const FEWER = {
  ...NOW,
  shape: [{ ...firstTable, documentType: { ...firstTable.documentType, value: Object.fromEntries(keptFields) } }, ...otherTables],
};
const DROPPED = `${firstTable.tableName}.${droppedField[0]}`;

const command = (args) => args.slice(0, 2).join(" ");
/** The live site's timed jobs turned on, before every deploy (#1997). */
const JOBS_ON = ["env", "set", TIMED_JOBS_SETTING, TIMED_JOBS_ON];
const JOBS_ON_COMMAND = JOBS_ON.slice(0, 3).join(" ");
/** The first call that records the shape after a deploy. */
const RECORD_COMMAND = `env set ${partEnv(1)}`;

/** The live deployment's variables as the last release left them, recording `shape`. */
const recordOf = (shape) => ({
  [FINGERPRINT_ENV]: fingerprintOf(shape),
  ...Object.fromEntries(shapeParts(shape).map((part, at) => [partEnv(at + 1), part])),
});

/** A fake `npx convex`: `env get` answers from `variables`, any command from `answers`, keyed on
 *  its first three words, or else its first two, and the calls are recorded. */
function fakeConvex(variables, answers = {}) {
  const calls = [];
  const convex = (args) => {
    calls.push(args);
    const value = command(args) === "env get" ? variables[args[2]] : undefined;
    const answer = answers[args.slice(0, 3).join(" ")] ?? answers[command(args)];
    return { ...OK, ...(value === undefined ? {} : { stdout: `${value}\n` }), ...answer };
  };
  return { convex, calls, commands: () => calls.map(command) };
}

function run({ shape, live = NOW, variables = live === null ? {} : recordOf(live), answers = {} }) {
  const fake = fakeConvex(variables, answers);
  const lines = [];
  const code = release({ convex: fake.convex, shape, backupPath: BACKUP_PATH, log: (line) => lines.push(line) });
  return { code, ...fake, said: lines.join("\n") };
}

const exported = { "export --path": { stdout: "", stderr: `${SNAPSHOT_LINE}\n` } };
const readFingerprint = ["env", "get", FINGERPRINT_ENV];
const BACKUP = ["export", "--path", BACKUP_PATH];
/** The calls that read `shape`'s record: each part, then the unset one after. */
const reading = (shape) => [...shapeParts(shape), ""].map((_, at) => ["env", "get", partEnv(at + 1)]);
/** The calls that record `shape` after a deploy: each part, a look for one left over, its fingerprint. */
function recording(shape) {
  const parts = shapeParts(shape);
  return [
    ...parts.map((part, at) => ["env", "set", partEnv(at + 1), part]),
    ["env", "get", partEnv(parts.length + 1)],
    ["env", "set", FINGERPRINT_ENV, fingerprintOf(shape)],
  ];
}
const commandsOf = (calls) => calls.map(command);

test("no change to saved data's shape: it deploys straight away, taking no backup and recording nothing", () => {
  const { code, calls, said } = run({ shape: NOW });
  expect(code).toBe(0);
  expect(calls).toEqual([readFingerprint, JOBS_ON, DEPLOY_ARGS]);
  expect(said).toContain("no backup needed");
});

test("a field added: no backup is read from the live database; it deploys, then records the new shape", () => {
  const { code, calls, said } = run({ shape: NOW, live: FEWER });
  expect(code).toBe(0);
  expect(calls).toEqual([readFingerprint, ...reading(FEWER), JOBS_ON, DEPLOY_ARGS, ...recording(NOW)]);
  expect(said).toContain("strands nothing: no backup needed");
});

test("a field removed: a backup is taken, naming the field, then it deploys, then the new shape is recorded", () => {
  const { code, calls, said } = run({ shape: FEWER, answers: exported });
  expect(code).toBe(0);
  expect(calls).toEqual([readFingerprint, ...reading(NOW), BACKUP, JOBS_ON, DEPLOY_ARGS, ...recording(FEWER)]);
  expect(said).toContain(`could strand saved data (${DROPPED}`);
  expect(said).toContain(`Backup taken: snapshot ${SNAPSHOT}`);
});

test("S20.9: a changed shape whose backup fails: the release stops before deploying, says why and what to check, with no free plan's limit", () => {
  const { code, calls, said } = run({ shape: FEWER, answers: { "export --path": { status: 1, stderr: "too many backups" } } });
  expect(code).toBe(1);
  expect(calls).toEqual([readFingerprint, ...reading(NOW), BACKUP]);
  expect(said).toContain("Release stopped, nothing went live");
  expect(said).toContain("too many backups");
  expect(said).toContain("Check the production deployment's Backup & Restore page and Convex's status, then redeploy from Vercel.");
  expect(said).not.toMatch(/free plan|delete the older/);
});

test("a first release, with no shape on record yet, backs up first", () => {
  const { code, calls, said } = run({ shape: NOW, live: null, answers: exported });
  expect(code).toBe(0);
  expect(calls).toEqual([readFingerprint, BACKUP, JOBS_ON, DEPLOY_ARGS, ...recording(NOW)]);
  expect(said).toContain("no record of its schema yet");
});

test("a fingerprint on record with no shape beside it, as releases before #1996 left it, backs up first", () => {
  const { code, calls, said } = run({ shape: NOW, variables: { [FINGERPRINT_ENV]: fingerprintOf(FEWER) }, answers: exported });
  expect(code).toBe(0);
  expect(calls).toEqual([readFingerprint, ["env", "get", partEnv(1)], BACKUP, JOBS_ON, DEPLOY_ARGS, ...recording(NOW)]);
  expect(said).toContain("record of its schema can't be read");
});

test("a recorded shape that doesn't match its fingerprint backs up first", () => {
  const variables = { ...recordOf(FEWER), [FINGERPRINT_ENV]: "a".repeat(64) };
  const { calls, said } = run({ shape: NOW, variables, answers: exported });
  expect(calls).toContainEqual(BACKUP);
  expect(said).toContain("record of its schema can't be read");
});

test("a recorded shape longer than the new one: its leftover parts are removed before the fingerprint is set", () => {
  const after = shapeParts(NOW).length + 1;
  const variables = { ...recordOf(FEWER), [partEnv(after)]: "left over" };
  const { calls } = run({ shape: NOW, variables, answers: exported });
  expect(calls.slice(-4)).toEqual([
    ["env", "get", partEnv(after)],
    ["env", "remove", partEnv(after)],
    ["env", "get", partEnv(after + 1)],
    ["env", "set", FINGERPRINT_ENV, fingerprintOf(NOW)],
  ]);
});

test("a schema that can't be read backs up first, and records nothing", () => {
  const { code, commands, said } = run({ shape: null, answers: exported });
  expect(code).toBe(0);
  expect(commands()).toEqual(["env get", "export --path", "env set", "deploy --cmd"]);
  expect(said).toContain("to be safe");
});

test("the live record can't be read: the release stops before backing up or deploying", () => {
  const { code, commands, said } = run({ shape: FEWER, answers: { "env get": { status: 1, stderr: "no deploy key" } } });
  expect(code).toBe(1);
  expect(commands()).toEqual(["env get"]);
  expect(said).toContain("no deploy key");
});

test("a failed deploy fails the release with its exit code, and records nothing", () => {
  const { code, calls } = run({ shape: FEWER, answers: { ...exported, "deploy --cmd": { status: 3 } } });
  expect(code).toBe(3);
  expect(calls).toEqual([readFingerprint, ...reading(NOW), BACKUP, JOBS_ON, DEPLOY_ARGS]);
});

test("released but the record fails: the release still passes, saying the next one will back up again", () => {
  const { code, calls, said } = run({ shape: FEWER, answers: { ...exported, [RECORD_COMMAND]: { status: 1, stderr: "offline" } } });
  expect(code).toBe(0);
  expect(calls).toEqual([readFingerprint, ...reading(NOW), BACKUP, JOBS_ON, DEPLOY_ARGS, recording(FEWER)[0]]);
  expect(said).toContain("the next release will take a backup");
});

test("a shape needing more variables than a release reads back: nothing is recorded, and the release says so", () => {
  // Random field names don't compress, so this shape needs more than SHAPE_PARTS_MAX variables.
  const names = randomBytes(SHAPE_PARTS_MAX * 7000).toString("hex").match(/.{32}/g);
  const value = Object.fromEntries(names.map((name) => [name, { fieldType: { type: "string" }, optional: false }]));
  const HUGE = { ...NOW, shape: [{ ...firstTable, documentType: { ...firstTable.documentType, value } }, ...otherTables] };
  expect(shapeParts(HUGE).length).toBeGreaterThan(SHAPE_PARTS_MAX);
  const { code, calls, said } = run({ shape: HUGE, answers: exported });
  expect(code).toBe(0);
  expect(calls.at(-1)).toEqual(DEPLOY_ARGS);
  expect(said).toContain(`over the ${SHAPE_PARTS_MAX} a release reads`);
  expect(said).toContain("the next release will take a backup");
});

test("the live site's timed jobs can't be turned on: the release stops before deploying, and says why (#1997)", () => {
  const { code, calls, said } = run({ shape: NOW, answers: { [JOBS_ON_COMMAND]: { status: 1, stderr: "offline" } } });
  expect(code).toBe(1);
  expect(calls).toEqual([readFingerprint, JOBS_ON]);
  expect(said).toContain("Release stopped, nothing went live");
  expect(said).toContain(TIMED_JOBS_SETTING);
});

// The fingerprint, from the real convex/schema.ts.
const withTables = (tables) => JSON.stringify({ ...schema, tables });

test("esbuild is pinned to the version Convex bundles with, so there is one copy", () => {
  const lock = JSON.parse(readFileSync(join(REPO_ROOT, "package-lock.json"), "utf8"));
  const pkg = JSON.parse(readFileSync(join(REPO_ROOT, "package.json"), "utf8"));
  expect(pkg.devDependencies.esbuild).toBe(lock.packages["node_modules/convex"].dependencies.esbuild);
});

test("the fingerprint reads the real schema, and is the same each time", () => {
  expect(schema.tables.length).toBeGreaterThan(0);
  expect(shapeFingerprint(JSON.stringify(schema))).toBe(shapeFingerprint(JSON.stringify(schema)));
});

test("an index or the tables' order isn't a change of shape; a dropped table or a changed field is", () => {
  const before = shapeFingerprint(JSON.stringify(schema));
  const [first, ...rest] = schema.tables;
  expect(shapeFingerprint(withTables([{ ...first, indexes: [] }, ...rest]))).toBe(before);
  expect(shapeFingerprint(withTables([...rest, first]))).toBe(before);
  expect(shapeFingerprint(withTables(rest))).not.toBe(before);
  expect(shapeFingerprint(withTables([{ ...first, documentType: { type: "any" } }, ...rest]))).not.toBe(before);
});

// The script as Vercel runs it, in a production build with its deploy key, and a fake `npx` first
// on the PATH, answering `env get` from the live deployment's `variables`.
function runScript(variables) {
  const scratch = scratchDir("release-test-");
  const callLog = join(scratch, "calls");
  const npx = join(scratch, "npx");
  writeFileSync(
    npx,
    [
      "#!/bin/sh",
      `echo "$*" >> "${callLog}"`,
      ...Object.entries(variables).map(([name, value]) => `if [ "$2 $3 $4" = "env get ${name}" ]; then echo "${value}"; fi`),
      `if [ "$2" = "export" ]; then echo "${SNAPSHOT_LINE}" >&2; fi`,
      "exit 0",
    ].join("\n"),
  );
  chmodSync(npx, 0o755);
  const result = spawnSync(process.execPath, [SCRIPT], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${scratch}:${process.env.PATH}`,
      [VERCEL_ENV]: VERCEL_PRODUCTION,
      [DEPLOY_KEY_SETTING]: DEPLOY_KEY,
    },
  });
  return { status: result.status, output: result.stdout + result.stderr, calls: readFileSync(callLog, "utf8").trim().split("\n") };
}
/** The build command's first calls: each test-only setting looked for on the live deployment (S20.17). */
const TEST_SETTINGS_READ = TEST_ONLY_SETTINGS.map((name) => ["env", "get", name]);
const asRun = (call) => `convex ${call.join(" ")}`;

test("run as the build command, a schema that matches the live one deploys with no backup", () => {
  const { status, calls } = runScript(recordOf(NOW));
  expect(status).toBe(0);
  expect(calls).toEqual([...TEST_SETTINGS_READ, readFingerprint, JOBS_ON, DEPLOY_ARGS].map(asRun));
});

test("run as the build command, a schema that only adds to the live one deploys with no backup", () => {
  const { status, output, calls } = runScript(recordOf(FEWER));
  expect(status).toBe(0);
  expect(calls).toEqual([...TEST_SETTINGS_READ, readFingerprint, ...reading(FEWER), JOBS_ON, DEPLOY_ARGS, ...recording(NOW)].map(asRun));
  expect(output).toContain("strands nothing: no backup needed");
});

test("run as the build command, a schema that differs from the live one is backed up first", () => {
  const { status, output, calls } = runScript({ [FINGERPRINT_ENV]: "a".repeat(64) });
  expect(status).toBe(0);
  expect(calls.map((call) => command(call.split(" ").slice(1)))).toEqual(
    commandsOf([...TEST_SETTINGS_READ, readFingerprint, ["env", "get", partEnv(1)], BACKUP, JOBS_ON, DEPLOY_ARGS, ...recording(NOW)]),
  );
  expect(output).toContain(`Backup taken: snapshot ${SNAPSHOT}`);
});

test("S20.17: run as the build command, a live deployment carrying a test-only setting stops before anything deploys", () => {
  const { status, calls } = runScript({ ...recordOf(NOW), [OUTSIDE_WORLD_SETTING]: "http://127.0.0.1:3999" });
  expect(status).toBe(1);
  expect(calls).toEqual(TEST_SETTINGS_READ.slice(0, TEST_ONLY_SETTINGS.indexOf(OUTSIDE_WORLD_SETTING) + 1).map(asRun));
});

test("run as the build command, the recorded shape isn't printed to the build log", () => {
  const [part] = shapeParts(FEWER);
  const { output } = runScript(recordOf(FEWER));
  expect(output).not.toContain(part);
});
