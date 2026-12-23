import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { REPO_ROOT } from "../../support/scripts/repoRoot.mjs";

const SCRIPTS = join(REPO_ROOT, "scripts");
const HOME = "score-checker";

const importedBy = (file) => [...readFileSync(join(SCRIPTS, file), "utf8").matchAll(/(?:from|import\() ?"([^"]+)"/g)].map(([, from]) => from);

test("the score checker imports none of the site's code, so it can't share its mistakes", () => {
  const working = readdirSync(join(SCRIPTS, HOME));
  expect(working.length).toBeGreaterThan(0);
  for (const file of working) {
    expect({ file, outside: importedBy(join(HOME, file)).filter((from) => !from.startsWith("./")) }).toEqual({ file, outside: [] });
  }
  // The command around it reaches for the scripts' own tools, and nothing outside scripts/.
  expect(importedBy(`${HOME}.mjs`).filter((from) => from.startsWith("../"))).toEqual([]);
});
