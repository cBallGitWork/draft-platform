// scripts/unused-exports.mjs, the unused-exports check that `npm run verify` runs (#1811): which
// exports it reads as Convex registrations and re-exports, what tests and the top's config files
// read, which findings fail, how the baseline pins them, and, in a scratch project knip reads, the
// check end to end.

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { beforeEach, describe, expect, test } from "vitest";
import {
  BASELINE_PATH, baselineProblems, knipFindings, lineOf, readsOf, reexportedNames, registeredNames, registrationsOf,
  unimportedTypes, unusedExports,
} from "../../scripts/unused-exports.mjs";
import { REPO_ROOT } from "../support/scripts/repoRoot.mjs";
import { scratchDir } from "../support/scripts/scratchDir.mjs";

const SCRIPT = join(REPO_ROOT, "scripts/unused-exports.mjs");

/** A folder holding `files` (path to text), and the function writing more into it. */
function project(files) {
  const root = scratchDir("unused-exports-");
  const write = (path, text) => {
    mkdirSync(join(root, dirname(path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  for (const [path, text] of Object.entries(files)) write(path, text);
  return { root, write };
}

describe("reexportedNames", () => {
  test("names `export { } from` and an imported binding exported again, not a file's own export", () => {
    const text = `
      import { a } from "./a";
      import type { T } from "./t";
      const own = 1;
      export const mine = 2;
      export { a, own };
      export type { T };
      export { b as renamed } from "./b";`;
    expect([...reexportedNames("x.ts", text)].sort()).toEqual(["T", "a", "renamed"]);
  });
});

describe("registeredNames", () => {
  test("names an export holding a Convex registration, not one holding another call", () => {
    const text = `
      export const list = query({ handler: async () => [] });
      export const run = internalMutation({ handler: async () => null });
      export const shape = v.object({});
      const hidden = mutation({ handler: async () => null });`;
    expect([...registeredNames("convex/x.ts", text)].sort()).toEqual(["list", "run"]);
  });
});

describe("registrationsOf", () => {
  const TEXTS = {
    "convex/shared/runs.ts": "export function latestRuns() {\n  return internalQuery({ handler: async () => [] });\n}\nexport function helper() {}",
    "convex/feed/live.ts": 'import { latestRuns, helper } from "../shared/runs";\nexport const tick = internalAction({});\n' +
      "export const latest = latestRuns();\nexport const made = helper();\nexport const LOG = 1;",
    "convex/old/live.ts": 'export { tick, LOG } from "../feed/live";',
  };
  const textOf = (file) => TEXTS[file];

  test("names a registration a function returning one makes, and one an old path re-exports, never a helper", () => {
    expect([...registrationsOf("convex/feed/live.ts", textOf)].sort()).toEqual(["latest", "tick"]);
    expect([...registrationsOf("convex/old/live.ts", textOf)]).toEqual(["tick"]);
  });
});

describe("unimportedTypes", () => {
  const FILES = [
    ["convex/a.ts", "export type Alone = 1;\nexport interface Read { x: 1 }\nexport const value = 1;\ntype Own = 2;"],
    ["convex/whole.ts", "export type Any = 1;"],
    ["src/b.ts", "export type InSrc = 1;"],
  ];

  test("names a type under convex/ no other file imports, even one a used export's signature names (#2418)", () => {
    const reads = new Map([["convex/a.ts", new Set(["Read"])], ["convex/whole.ts", new Set(["*"])]]);
    expect(unimportedTypes(FILES, reads)).toEqual([{ file: "convex/a.ts", name: "Alone" }]);
  });
});

describe("readsOf", () => {
  test("maps each module a test imports to the names it reads, or all of them", () => {
    const { root } = project({ "src/a.ts": "", "src/b.tsx": "", "src/c.ts": "", "scripts/d.mjs": "", "src/e.ts": "" });
    const test = `
      import { one, two as renamed } from "../src/a";
      import Default from "../src/b";
      import * as all from "../src/c";
      export { three } from "../scripts/d.mjs";
      vi.mock("../src/e", () => ({}));
      import { vi } from "vitest";`;
    const reads = readsOf(root, [["tests/x.test.ts", test]]);
    expect(Object.fromEntries([...reads].map(([file, names]) => [file, [...names]]))).toEqual({
      "src/a.ts": ["one", "two"],
      "src/b.tsx": ["default"],
      "src/c.ts": ["*"],
      "scripts/d.mjs": ["three"],
      "src/e.ts": ["*"],
    });
  });
});

describe("unusedExports", () => {
  const TEXTS = {
    "src/a.ts": 'export const forTest = 1;\nexport { shared } from "./shared";\nexport const nobody = 2;',
    "convex/x.ts": "export const list = query({});\nexport const helper = 1;",
  };
  const textOf = (file) => TEXTS[file];
  const finding = (file, name) => ({ file, name });

  test("a test's read lets a constant through, but not a re-export", () => {
    const reads = new Map([["src/a.ts", new Set(["forTest", "shared"])]]);
    const findings = [finding("src/a.ts", "forTest"), finding("src/a.ts", "shared"), finding("src/a.ts", "nobody")];
    expect(unusedExports(findings, textOf, reads)).toEqual([finding("src/a.ts", "shared"), finding("src/a.ts", "nobody")]);
  });

  test("Convex's registrations, its read defaults and auth.ts are dropped; a Convex helper isn't", () => {
    const findings = [
      finding("convex/x.ts", "list"), finding("convex/x.ts", "helper"), finding("convex/crons.ts", "default"),
      finding("convex/schema.ts", "default"), finding("convex/auth.ts", "signIn"),
    ];
    expect(unusedExports(findings, textOf, new Map())).toEqual([finding("convex/x.ts", "helper")]);
  });
});

test("knipFindings reads knip's exports and types, each by file and name", () => {
  const report = { issues: [{ file: "a.ts", exports: [{ name: "x", line: 1 }], types: [{ name: "T" }] }, { file: "b.ts" }] };
  expect(knipFindings(report).map(lineOf)).toEqual(["a.ts: x", "a.ts: T"]);
});

test("baselineProblems names a finding it doesn't pin and a pinned line no longer found", () => {
  expect(baselineProblems([{ file: "a.ts", name: "x" }], ["a.ts: x"])).toEqual({ unpinned: [], stale: [] });
  expect(baselineProblems([{ file: "a.ts", name: "x" }], ["b.ts: gone"])).toEqual({ unpinned: ["a.ts: x"], stale: ["b.ts: gone"] });
});

describe("the check in a project", () => {
  const DUMMY = "src/used.ts: DUMMY_UNUSED";
  let scratch;

  const check = () => {
    const { status, stderr } = spawnSync(process.execPath, [SCRIPT], { cwd: scratch.root, encoding: "utf8" });
    return { status, said: stderr };
  };

  // An app whose src/used.ts exports `used`, which main.ts reads, `forTest`, which only a test
  // reads, and DUMMY_UNUSED, which nothing reads.
  beforeEach(() => {
    scratch = project({
      "package.json": '{ "name": "scratch", "private": true, "type": "module" }',
      "knip.json": JSON.stringify({
        entry: ["src/main.ts!", "tests/**/*.test.ts"],
        project: ["src/**/*.ts!", "tests/**/*.ts"],
        ignoreExportsUsedInFile: false,
        includeEntryExports: true,
      }),
      "src/main.ts": 'import { used } from "./used";\nconsole.log(used);\n',
      "src/used.ts": "export const used = 1;\nexport const forTest = 2;\nexport const DUMMY_UNUSED = 3;\n",
      "tests/used.test.ts": 'import { forTest } from "../src/used";\nconsole.log(forTest);\n',
    });
  });

  test("an export nothing reads fails, named; one only a test reads doesn't", () => {
    const { status, said } = check();
    expect(status).toBe(1);
    expect(said).toContain(`  ${DUMMY}\n`);
    expect(said).not.toContain("forTest");
  });

  test("an export a config file at the top reads passes, though knip's production run never reads that file", () => {
    scratch.write("tool.config.ts", 'import { DUMMY_UNUSED } from "./src/used";\nconsole.log(DUMMY_UNUSED);\n');
    expect(check()).toEqual({ status: 0, said: "" });
  });

  test("with the repo's knip.json, Convex's generated api doesn't hide a Convex export nothing reads (#2418)", () => {
    scratch.write("package.json", '{ "name": "scratch", "private": true, "type": "module", "dependencies": { "convex": "*" } }');
    scratch.write("knip.json", readFileSync(join(REPO_ROOT, "knip.json"), "utf8"));
    scratch.write("src/main.tsx", 'import { api } from "../convex/_generated/api";\nconsole.log(api);\n');
    scratch.write("convex/_generated/api.js", "export const api = {};\n");
    scratch.write("convex/_generated/api.d.ts", 'import type * as feed from "../feed.js";\nexport declare const api: { feed: typeof feed };\n');
    scratch.write("convex/feed.ts", 'import { thing, type Shape } from "./shape";\nexport const tick = internalAction({});\n' +
      "export const DEAD = 1;\nexport function shapeOf(): Shape { return thing; }\n");
    scratch.write("convex/shape.ts", "export type Shape = number;\nexport type Hidden = number;\nexport const thing: Hidden = 1;\n");
    const { status, said } = check();
    expect(status).toBe(1);
    expect(said).toContain("  convex/feed.ts: DEAD\n");
    expect(said).toContain("  convex/feed.ts: shapeOf\n");
    expect(said).toContain("  convex/shape.ts: Hidden\n");
    expect(said).not.toContain("tick");
    expect(said).not.toContain("Shape\n");
  });

  test("pinned in the baseline it passes, and a stale baseline line fails", () => {
    scratch.write(BASELINE_PATH, `${DUMMY}\n`);
    expect(check()).toEqual({ status: 0, said: "" });
    scratch.write(BASELINE_PATH, `${DUMMY}\nsrc/gone.ts: GONE\n`);
    const { status, said } = check();
    expect(status).toBe(1);
    expect(said).toContain("no longer found");
    expect(said).toContain("  src/gone.ts: GONE");
  });
});
