import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { REPO_ROOT } from "../../support/scripts/repoRoot.mjs";

const HOME = join(REPO_ROOT, "scripts", "score-checker");

test("the score checker's own working imports none of the site's code, so it can't share its mistakes", () => {
  const files = readdirSync(HOME);
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const imported = [...readFileSync(join(HOME, file), "utf8").matchAll(/from "([^"]+)"/g)].map(([, from]) => from);
    expect({ file, outside: imported.filter((from) => !from.startsWith("./")) }).toEqual({ file, outside: [] });
  }
});
