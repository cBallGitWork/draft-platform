// .studio/project.json's quick check (.claude/hooks/quick_check.py, #3777): the hook stops waiting at
// quickCheckSeconds but ends only the shell it started, so the command carries its own deadline, just after, which
// ends everything still running. The two figures sit apart in that file, so this holds them together.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { afterEach, expect, test } from "vitest";
import { CHECKOUT } from "../../scripts/thisScript.mjs";

/** The most the command's own deadline may fall behind the hook's, in seconds. */
const MOST_BEHIND = 10;
const { quickCheck, quickCheckSeconds } = JSON.parse(readFileSync(join(CHECKOUT, ".studio/project.json"), "utf8"));
const deadline = Number(quickCheck.match(/^node scripts\/with-deadline\.mjs (\d+) /)?.[1]);

let folder;
afterEach(() => rmSync(folder, { recursive: true, force: true }));

test("the quick check's own deadline falls just after the hook stops waiting", () => {
  folder = "";
  expect(deadline).toBeGreaterThan(quickCheckSeconds);
  expect(deadline).toBeLessThanOrEqual(quickCheckSeconds + MOST_BEHIND);
});

test("a hung quick check leaves nothing running once the hook has given up on it", async () => {
  folder = mkdtempSync(join(tmpdir(), "quick-check-"));
  const pidFile = join(folder, "pid");
  // the project's own command, its checks swapped for one that hangs and its deadline cut to 2 seconds
  const hung = `sh -c 'sleep 300 & echo $! > "${pidFile}"; wait'`;
  const command = quickCheck.replace(` ${deadline} `, " 2 ").replace(/sh -c '[^']*'/, () => hung);
  expect(command).toContain(hung);
  const shell = spawn(command, { shell: true, cwd: CHECKOUT, stdio: "ignore" });
  await sleep(1_000);
  shell.kill("SIGKILL"); // what subprocess.run's timeout does to it
  const pid = readFileSync(pidFile, "utf8").trim();
  const running = () => spawnSync("ps", ["-p", pid]).status === 0;
  expect(running()).toBe(true);
  await expect.poll(running, { timeout: 5_000 }).toBe(false);
});
