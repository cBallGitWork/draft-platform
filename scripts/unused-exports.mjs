#!/usr/bin/env node
// Exports nobody uses (#1811). knip, with knip.json, lists every export the app, Convex and the
// scripts never read (`--production`: the tests' import.meta.glob would otherwise mark every Convex
// export as read; knip.json keeps convex/_generated out too, since its api.d.ts imports every Convex
// module whole, #2418). It adds the types under convex/ that no other file imports, which knip counts
// as read when a used export's signature names them. This drops Convex's registrations, which Convex
// itself reads (made by a factory such as latestRuns, or re-exported at an old path too), and the ones a
// test or a config file at the repo's top reads (knip's production run reads neither), unless that
// one is a re-export: a constant or function exported for a test stays allowed, a re-export only
// tests read doesn't. What's left fails, whether nothing imports it or only its own file reads it,
// unless scripts/unused-exports.baseline.txt pins it. The baseline only shrinks: a line no longer
// found fails too, so it's cut when its export goes. The weekly drift pass clears it.
// Run from the repo: `node scripts/unused-exports.mjs`. `npm run verify` runs it, and so does CI's
// verify workflow, in its `checks` job.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { TESTS_ROOT } from "./branchCheck.mjs";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";

export const BASELINE_PATH = "scripts/unused-exports.baseline.txt";
const KNIP = join(CHECKOUT, "node_modules/knip/bin/knip.js");
const KNIP_ARGS = ["--production", "--include", "exports,types", "--reporter", "json", "--no-exit-code"];

/** The calls whose result Convex registers as a function, so an export holding one is read. */
const REGISTRATIONS = new Set([
  "query", "mutation", "action", "internalQuery", "internalMutation", "internalAction", "httpAction",
]);
/** Files Convex reads by their default export, and auth.ts, whose every export Convex Auth reads. */
const CONVEX_DEFAULTS = new Set(["convex/crons.ts", "convex/http.ts", "convex/schema.ts", "convex/auth.config.ts"]);
const CONVEX_AUTH = "convex/auth.ts";
/** Convex's generated files, whose api.d.ts imports every module whole, so it reads as no one's use. */
const CONVEX_GENERATED = "convex/_generated/";
/** The folders the app, Convex and the scripts live in, each read for what it imports. */
const APP_ROOTS = ["src", "convex", "scripts"];

const SOURCE = /\.(ts|tsx|mjs|js)$/;
/** A config file at the repo's top, such as playwright.live.config.ts, which reads scripts/live-site.mjs. */
const TOP_CONFIG = /\.config\.(ts|mjs|js)$/;
const RESOLVED = ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.tsx"];
/** Every export of a file, when a test reads it whole (`import * as`, `import()`). */
const WHOLE = "*";

/** One finding's line, as the baseline holds it. */
export const lineOf = ({ file, name }) => `${file}: ${name}`;

const parse = (path, text) => ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
const isExported = (node) => ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export;

/** The names `text` exports that are read from another module: `export { a } from`, or an
 *  imported binding exported again. */
export function reexportedNames(path, text) {
  const source = parse(path, text);
  const imported = new Set();
  for (const node of source.statements) {
    const clause = ts.isImportDeclaration(node) ? node.importClause : undefined;
    if (clause?.name) imported.add(clause.name.text);
    const bindings = clause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) for (const item of bindings.elements) imported.add(item.name.text);
    if (bindings && ts.isNamespaceImport(bindings)) imported.add(bindings.name.text);
  }
  const names = new Set();
  for (const node of source.statements) {
    if (!ts.isExportDeclaration(node) || !node.exportClause || !ts.isNamedExports(node.exportClause)) continue;
    for (const item of node.exportClause.elements) {
      const local = (item.propertyName ?? item.name).text;
      if (node.moduleSpecifier || imported.has(local)) names.add(item.name.text);
    }
  }
  return names;
}

/** Whether `node` calls one of `makers`, the functions whose result Convex registers. */
const callsMaker = (node, makers) =>
  node !== undefined && ts.isCallExpression(node) && ts.isIdentifier(node.expression) && makers.has(node.expression.text);

/** The names `text` exports as a Convex registration, such as `export const x = query(...)`, or a
 *  call to another of `makers`. */
export function registeredNames(path, text, makers = REGISTRATIONS) {
  const names = new Set();
  for (const node of parse(path, text).statements) {
    if (!ts.isVariableStatement(node) || !isExported(node)) continue;
    for (const declaration of node.declarationList.declarations) {
      if (ts.isIdentifier(declaration.name) && callsMaker(declaration.initializer, makers)) names.add(declaration.name.text);
    }
  }
  return names;
}

/** The functions `text` declares that return a Convex registration, such as syncRuns.ts's `latestRuns`. */
function makersIn(path, text) {
  const names = new Set();
  for (const node of parse(path, text).statements) {
    if (!ts.isFunctionDeclaration(node) || !node.name || !node.body) continue;
    const returnsOne = node.body.statements.some((line) => ts.isReturnStatement(line) && callsMaker(line.expression, REGISTRATIONS));
    if (returnsOne) names.add(node.name.text);
  }
  return names;
}

/** The file a relative `specifier` in `from` names, as a path from the repo's top, if `isThere` says
 *  it's there. */
function resolve(from, specifier, isThere) {
  if (!specifier.startsWith(".")) return undefined;
  const base = join(dirname(from), specifier).replace(/\.js$/, "");
  return RESOLVED.map((end) => base + end).find((path) => SOURCE.test(path) && isThere(path));
}

/** The names `file` exports as a Convex registration: its own, one made by a function returning a
 *  registration (`export const latest = latestRuns(...)`), and one it re-exports from a module
 *  registering it, such as an old path's `export { tick } from "../feed/sportmonksLive"`, which Convex
 *  registers at that path too. `textOf` gives a file's text, undefined when it isn't there. */
export function registrationsOf(file, textOf) {
  const text = textOf(file);
  const makers = new Set([...REGISTRATIONS, ...makersIn(file, text)]);
  const reexported = new Set();
  for (const node of parse(file, text).statements) {
    const isImport = ts.isImportDeclaration(node);
    const named = isImport ? node.importClause?.namedBindings : node.exportClause;
    if (!(isImport || ts.isExportDeclaration(node)) || !node.moduleSpecifier || !ts.isStringLiteral(node.moduleSpecifier)
      || !named || !(ts.isNamedImports(named) || ts.isNamedExports(named))) continue;
    const source = resolve(file, node.moduleSpecifier.text, (path) => textOf(path) !== undefined);
    if (!source) continue;
    const found = isImport ? makersIn(source, textOf(source)) : registrationsOf(source, textOf);
    for (const item of named.elements) {
      if (found.has((item.propertyName ?? item.name).text)) (isImport ? makers : reexported).add(item.name.text);
    }
  }
  return new Set([...registeredNames(file, text, makers), ...reexported]);
}

/** What each file under `files` reads of the modules it imports: a map from the module's path to
 *  the names read, WHOLE when it reads them all. `files` are paths from `root` with their text. */
export function readsOf(root, files) {
  const reads = new Map();
  const read = (from, specifier, name) => {
    const file = resolve(from, specifier, (path) => existsSync(join(root, path)));
    if (!file) return;
    if (!reads.has(file)) reads.set(file, new Set());
    reads.get(file).add(name);
  };
  for (const [path, text] of files) {
    const visit = (node) => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier
        && ts.isStringLiteral(node.moduleSpecifier)) {
        const specifier = node.moduleSpecifier.text;
        const clause = ts.isImportDeclaration(node) ? node.importClause : undefined;
        const named = ts.isImportDeclaration(node) ? clause?.namedBindings : node.exportClause;
        if (clause?.name) read(path, specifier, "default");
        if (named && (ts.isNamedImports(named) || ts.isNamedExports(named))) {
          for (const item of named.elements) read(path, specifier, (item.propertyName ?? item.name).text);
        } else if (named || (ts.isExportDeclaration(node) && !node.exportClause)) read(path, specifier, WHOLE);
      } else if (ts.isCallExpression(node) && node.arguments.length > 0 && ts.isStringLiteralLike(node.arguments[0])
        && (node.expression.kind === ts.SyntaxKind.ImportKeyword || /^vi\.(mock|importActual)$/.test(node.expression.getText()))) {
        read(path, node.arguments[0].text, WHOLE);
      }
      ts.forEachChild(node, visit);
    };
    visit(parse(path, text));
  }
  return reads;
}

/** knip's unused exports and types, each as { file, name }. */
export const knipFindings = (report) =>
  report.issues.flatMap(({ file, exports = [], types = [] }) => [...exports, ...types].map(({ name }) => ({ file, name })));

/** The findings that fail: not a Convex registration, and not a test's read of what isn't a
 *  re-export. `textOf` gives a file's text, undefined when it isn't there; `testReads` is readsOf the
 *  tests and the top's config files. */
export function unusedExports(findings, textOf, testReads) {
  return findings.filter(({ file, name }) => {
    if (file === CONVEX_AUTH || (name === "default" && CONVEX_DEFAULTS.has(file))) return false;
    if (file.startsWith("convex/") && registrationsOf(file, textOf).has(name)) return false;
    const read = testReads.get(file);
    const testRead = read !== undefined && (read.has(name) || read.has(WHOLE));
    return !testRead || reexportedNames(file, textOf(file)).has(name);
  });
}

/** The types a file under convex/ exports that no other file names, each as { file, name }. knip
 *  counts a type a used export's signature names as read, so it never lists one such as
 *  convex/home/yourGameweek.ts's `ThisGameweek`, which nothing imports (#2418). `files` are paths
 *  with their text; `reads` is readsOf every file, tests included, but convex/_generated's. */
export function unimportedTypes(files, reads) {
  return files.filter(([path]) => path.startsWith("convex/")).flatMap(([path, text]) => {
    const read = reads.get(path) ?? new Set();
    if (read.has(WHOLE)) return [];
    return parse(path, text).statements
      .filter((node) => (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node)) && isExported(node))
      .filter((node) => !read.has(node.name.text))
      .map((node) => ({ file: path, name: node.name.text }));
  });
}

/** What's wrong against the baseline's lines: findings it doesn't pin, and lines no longer found. */
export function baselineProblems(found, baseline) {
  const now = new Set(found.map(lineOf));
  const pinned = new Set(baseline);
  return {
    unpinned: [...now].filter((line) => !pinned.has(line)),
    stale: [...pinned].filter((line) => !now.has(line)),
  };
}

const lines = (text) => text.split("\n").map((line) => line.trim()).filter(Boolean);

function filesUnder(root, folder) {
  const path = join(root, folder);
  if (!existsSync(path)) return [];
  return readdirSync(path, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && SOURCE.test(entry.name))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)));
}

function main() {
  const root = process.cwd();
  const report = JSON.parse(execFileSync(process.execPath, [KNIP, ...KNIP_ARGS], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 }));
  const textOf = (file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : undefined);
  const configs = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isFile() && TOP_CONFIG.test(entry.name))
    .map((entry) => entry.name);
  const readers = [...filesUnder(root, TESTS_ROOT), ...configs].map((file) => [file, textOf(file)]);
  const sources = APP_ROOTS.flatMap((folder) => filesUnder(root, folder))
    .filter((file) => !file.startsWith(CONVEX_GENERATED))
    .map((file) => [file, textOf(file)]);
  const knipFound = unusedExports(knipFindings(report), textOf, readsOf(root, readers));
  const known = new Set(knipFound.map(lineOf));
  const typesFound = unimportedTypes(sources, readsOf(root, [...sources, ...readers]));
  const found = [...knipFound, ...typesFound.filter((finding) => !known.has(lineOf(finding)))];
  const baselineFile = join(root, BASELINE_PATH);
  const baseline = existsSync(baselineFile) ? lines(readFileSync(baselineFile, "utf8")) : [];
  const { unpinned, stale } = baselineProblems(found, baseline);
  if (unpinned.length === 0 && stale.length === 0) return;
  if (unpinned.length > 0) {
    console.error(
      `unused exports: nothing outside its own file reads ${unpinned.length === 1 ? "this export" : `these ${unpinned.length} exports`}, ` +
        `or only tests read it through a re-export. Stop exporting it, or delete it:\n${unpinned.map((line) => `  ${line}`).join("\n")}`,
    );
  }
  if (stale.length > 0) {
    console.error(
      `unused exports: ${BASELINE_PATH} pins ${stale.length === 1 ? "a line" : `${stale.length} lines`} no longer found. ` +
        `Cut ${stale.length === 1 ? "it" : "them"}, since the baseline only shrinks:\n${stale.map((line) => `  ${line}`).join("\n")}`,
    );
  }
  process.exit(1);
}

if (ranDirectly(import.meta.url)) main();
