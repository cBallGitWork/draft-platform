#!/usr/bin/env node
// Runs a command with a deadline: `node scripts/with-deadline.mjs <seconds> <cmd...>`.
// A test that loops forever would otherwise hang whoever ran it. The command gets its own process
// group, so at the deadline the whole group dies (vitest's workers too), not just the command.

import { spawn } from "node:child_process";
import { SECOND_MS } from "../convex/shared/time.ts";

const [seconds, command, ...args] = process.argv.slice(2);
const limit = Number(seconds);
if (!command || !(limit > 0)) {
  console.error("usage: node scripts/with-deadline.mjs <seconds> <cmd...>");
  process.exit(2);
}

/** How long a command has to end once a signal is passed on to it. */
const SIGNAL_GRACE_SECONDS = 2;

// The group is detached from the terminal's, so a Ctrl-C reaches only this process: pass it on, and
// kill the group if the command is still running a moment later. Listening starts before the command
// does: a signal in between would end this process alone and leave the command running (#2190).
let signalled = false;
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    killGroup(signal);
    if (signalled) return;
    signalled = true;
    setTimeout(() => endGroup(`${command} was still running ${SIGNAL_GRACE_SECONDS}s after ${signal}: killed`), SIGNAL_GRACE_SECONDS * SECOND_MS);
  });
}

const child = spawn(command, args, { detached: true, stdio: "inherit" });

function killGroup(signal) {
  try {
    process.kill(-child.pid, signal);
  } catch (error) {
    // ESRCH: the group is already gone. Anything else is worth seeing.
    if (error.code !== "ESRCH") console.error(error);
  }
}

/** Kills everything the command started and fails, saying why. */
function endGroup(why) {
  killGroup("SIGKILL");
  console.error(why);
  process.exit(1);
}

const timer = setTimeout(() => endGroup(`${command} ran past the ${seconds}s deadline: likely an endless loop`), limit * SECOND_MS);

child.on("error", (error) => {
  clearTimeout(timer);
  console.error(`could not run ${command}: ${error.message}`);
  process.exit(1);
});

child.on("exit", (code) => {
  clearTimeout(timer);
  // After a signal, whatever the command started that ignored it goes too. Never after a normal finish.
  if (signalled) killGroup("SIGKILL");
  // A run that was stopped is never a pass, even when the command ends cleanly. Nor is one with no code: a signal ended it.
  process.exit(signalled ? code || 1 : (code ?? 1));
});
