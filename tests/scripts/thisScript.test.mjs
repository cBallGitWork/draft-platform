import { execFileSync } from "node:child_process";
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test } from "vitest";
import { CHECKOUT, ranDirectly } from "../../scripts/thisScript.mjs";
import { REPO_ROOT } from "../support/scripts/repoRoot.mjs";
import { scratchDir } from "../support/scripts/scratchDir.mjs";

test("the checkout is the folder above scripts/", () => {
  expect(CHECKOUT).toBe(resolve(REPO_ROOT));
});

test("a script imported by another, here by Vitest, was not run directly", () => {
  expect(ranDirectly(pathToFileURL(resolve(REPO_ROOT, "scripts/port.mjs")).href)).toBe(false);
});

/** What `ranDirectly` prints from a script in a scratch folder, run by the path `runAs` gives for that folder. */
function printed(runAs) {
  const folder = scratchDir("ran-directly-");
  const real = join(folder, "real");
  mkdirSync(real);
  const helper = pathToFileURL(resolve(REPO_ROOT, "scripts/thisScript.mjs")).href;
  writeFileSync(
    join(real, "script.mjs"),
    `import { ranDirectly } from ${JSON.stringify(helper)};\nconsole.log(ranDirectly(import.meta.url));\n`,
  );
  return execFileSync(process.execPath, [join(runAs(folder, real), "script.mjs")], { encoding: "utf8" }).trim();
}

test("a script node was run with was run directly", () => {
  expect(printed((_folder, real) => real)).toBe("true");
});

test("a script run by a path through a link was run directly", () => {
  const throughLink = (folder, real) => {
    const link = join(folder, "link");
    symlinkSync(real, link, "dir");
    return link;
  };
  expect(printed(throughLink)).toBe("true");
});
