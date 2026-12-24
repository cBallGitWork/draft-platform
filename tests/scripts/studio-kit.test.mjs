import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";
import { DENY_PATH, PIN_PATH, SETTINGS_PATH, denyProblems, hashOf, isSafePath, kitProblems, readPin } from "../../scripts/studio-kit.mjs";
import { REPO_ROOT } from "../support/scripts/repoRoot.mjs";
import { scratchDir } from "../support/scripts/scratchDir.mjs";

const HASH = "sha256";

/** A checkout with no kit files whose pin is `pin`: an object written as JSON, a string as given. */
function checkoutPinnedAs(pin) {
  const root = scratchDir("studio-kit-");
  mkdirSync(dirname(join(root, PIN_PATH)), { recursive: true });
  writeFileSync(join(root, PIN_PATH), typeof pin === "string" ? pin : JSON.stringify(pin));
  return root;
}

/** A checkout holding `files` ({path: text}), pinned to those texts. */
function pinnedCheckout(files) {
  const pinned = {};
  for (const [path, text] of Object.entries(files)) pinned[path] = createHash(HASH).update(text).digest("hex");
  const root = checkoutPinnedAs({ studio: "abc1234", hash: HASH, files: pinned });
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

test("copies that match the pin pass", () => {
  expect(kitProblems(pinnedCheckout({ "a.py": "one\n", "tests/b.sh": "two\n" }))).toEqual([]);
});

test("a copy edited here and a copy deleted are each named", () => {
  const root = pinnedCheckout({ "a.py": "one\n", "tests/b.sh": "two\n" });
  writeFileSync(join(root, "a.py"), "one, edited\n");
  rmSync(join(root, "tests/b.sh"));
  const [edited, missing] = kitProblems(root);
  expect(edited).toMatch(/^a\.py was changed here: undo it with git checkout -- a\.py/);
  expect(missing).toMatch(/^tests\/b\.sh is missing: restore it/);
});

test("a CRLF checkout (Windows) still matches the pin", () => {
  const root = pinnedCheckout({ "a.py": "one\ntwo\n" });
  writeFileSync(join(root, "a.py"), "one\r\ntwo\r\n");
  expect(kitProblems(root)).toEqual([]);
});

test("a checkout with no pin says how to get one", () => {
  expect(kitProblems(scratchDir("studio-kit-"))).toEqual([`${PIN_PATH} is missing: copy the kit in with Forge's bin/copy-kit.mjs`]);
});

test("settings that are missing, unreadable or short of a kit deny rule are each named (#2630)", () => {
  const root = pinnedCheckout({ [DENY_PATH]: JSON.stringify({ deny: ["Read(./.env)", "Bash(git push -f*)"] }) });
  expect(denyProblems(root)).toEqual([`${SETTINGS_PATH} is missing: it must deny everything ${DENY_PATH} lists`]);
  mkdirSync(dirname(join(root, SETTINGS_PATH)), { recursive: true });
  writeFileSync(join(root, SETTINGS_PATH), "{ not json");
  expect(denyProblems(root)[0]).toMatch(/is not valid JSON/);
  writeFileSync(join(root, SETTINGS_PATH), JSON.stringify({ permissions: { deny: ["Read(./.env)"] } }));
  expect(kitProblems(root)).toEqual([`${SETTINGS_PATH} doesn't deny Bash(git push -f*): add it to permissions.deny (${DENY_PATH})`]);
  writeFileSync(join(root, SETTINGS_PATH), JSON.stringify({ permissions: { deny: ["Read(./.env)", "Bash(git push -f*)"] } }));
  expect(kitProblems(root)).toEqual([]);
});

test("this repository's kit copies match their pin", () => {
  expect(kitProblems(REPO_ROOT)).toEqual([]);
});

test("the helpers Forge's copy-kit shares: line-ending-blind hash, safe paths, a pin read without throwing", () => {
  const root = pinnedCheckout({ "a.py": "one\n" });
  expect(hashOf(join(root, "a.py"), HASH)).toBe(createHash(HASH).update("one\n").digest("hex"));
  expect([isSafePath("a/b.py"), isSafePath("../x"), isSafePath("/etc/x"), isSafePath("a\\b")]).toEqual([true, false, false, false]);
  expect(readPin(root).pin.studio).toBe("abc1234");
  writeFileSync(join(root, PIN_PATH), "{ broken");
  expect(readPin(root).problem).toMatch(/not valid JSON/);
});

test.each([
  ["invalid JSON", "{ broken", `${PIN_PATH} is not valid JSON (`],
  ["JSON null", "null", `${PIN_PATH} has no "files" list: copy the kit in again`],
  ["no files", { studio: "abc1234", hash: HASH }, `${PIN_PATH} has no "files" list: copy the kit in again`],
  ["files as a list", { studio: "abc1234", hash: HASH, files: ["a.py"] }, `${PIN_PATH} has no "files" list: copy the kit in again`],
  ["files null", { studio: "abc1234", hash: HASH, files: null }, `${PIN_PATH} has no "files" list: copy the kit in again`],
  ["an unknown hash", { studio: "abc1234", hash: "sha999", files: {} }, `${PIN_PATH} names an unknown hash "sha999": copy the kit in again`],
  [
    "paths outside the project",
    { studio: "abc1234", hash: HASH, files: { "a.py": "x", "../up.py": "x", "/etc/x": "x" } },
    `${PIN_PATH} lists paths outside the project (../up.py, /etc/x): copy the kit in again`,
  ],
])("a pin with %s gives one problem line instead of throwing", (_, pin, line) => {
  const root = checkoutPinnedAs(pin);
  expect(() => readPin(root)).not.toThrow();
  expect(readPin(root).problem.startsWith(line)).toBe(true);
  expect(kitProblems(root)).toEqual([readPin(root).problem]);
});
