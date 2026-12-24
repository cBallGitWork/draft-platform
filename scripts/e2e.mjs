// `npm run e2e` (spec/20, S20.17; #2288): tests/e2e/ in a real browser against a throwaway Convex server
// of this machine's own, a fake outside world and a seeded league. `npm run e2e` runs this inside
// scripts/throwaway-convex.mjs, so it starts with the server up, the app on it, and `npx convex` and
// VITE_CONVEX_URL pointing at it; the server goes when this ends, however it ends.
//
// In order: the fake world (scripts/fake-world.mjs) starts; the server's settings point every outside
// service at it, turn the test-only functions on and give sign-in its keys, timed jobs left off; the
// seed (convex/e2e/seed.ts) makes a league; then Playwright (playwright.e2e.config.ts) runs, the app on
// a port of its own. A test reads who the seed made, and where the fake is, from E2E_ENV's settings.

import { spawn } from "node:child_process";
import { join } from "node:path";
import { ADMIN_EMAIL_SETTING, E2E_FUNCTIONS_SETTING, OUTSIDE_WORLD_SETTING, RESEND_KEY_SETTING, SITE_URL_SETTING } from "../convex/outbound/deploymentSettings.ts";
import { startFakeWorld } from "./fake-world.mjs";
import { signInKeys } from "./live-setup/secrets.mjs";
import { captured } from "./live-setup/tools.mjs";
import { localUrl } from "./port.mjs";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";
import { freePorts } from "./throwaway-convex.mjs";

/** The throwaway server's admin: nobody's mailbox. */
export const E2E_ADMIN = "e2e-admin@example.com";
/** Resend's key on the throwaway server: email goes to the fake world, which takes any key. */
const FAKE_RESEND_KEY = "re_e2e_fake";
const CONVEX_CLI = join(CHECKOUT, "node_modules", "convex", "bin", "main.js");
const PLAYWRIGHT_CLI = join(CHECKOUT, "node_modules", "@playwright", "test", "cli.js");

/** The settings Playwright and its tests read from the run. */
export const E2E_ENV = { appPort: "E2E_APP_PORT", fakeWorld: "E2E_FAKE_WORLD_URL", seed: "E2E_SEED" };

/** The throwaway server's settings: every outside service at the fake world at `fakeUrl`, the test-only
 *  functions on, sign-in's links to `siteUrl` signed with `keys`. Timed jobs stay off: TIMED_JOBS_ON is
 *  never among them. */
export function serverSettings({ fakeUrl, siteUrl, keys }) {
  return {
    [OUTSIDE_WORLD_SETTING]: fakeUrl,
    [E2E_FUNCTIONS_SETTING]: "true",
    [ADMIN_EMAIL_SETTING]: E2E_ADMIN,
    [SITE_URL_SETTING]: siteUrl,
    [RESEND_KEY_SETTING]: FAKE_RESEND_KEY,
    ...keys,
  };
}

/** Runs `npx convex` against the throwaway server, `input` on its stdin, and returns what it printed. */
async function convex(args, input) {
  const { code, stdout, stderr } = await captured(process.execPath, [CONVEX_CLI, ...args], { cwd: CHECKOUT, env: process.env, input });
  if (code !== 0) throw new Error(`npx convex ${args.slice(0, 2).join(" ")} failed (${code}):\n${stdout}${stderr}`);
  return stdout.trim();
}

/** Runs Playwright to its end, its output passed through, and resolves with its exit code. */
function playwright(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [PLAYWRIGHT_CLI, "test", "-c", "playwright.e2e.config.ts", ...args], { cwd: CHECKOUT, env, stdio: "inherit" });
    process.once("exit", () => child.kill());
    child.once("error", reject).once("close", (code) => resolve(code ?? 1));
  });
}

/** The run, start to end; resolves with Playwright's exit code. `args` go to Playwright. */
async function e2e(args) {
  if (!process.env.CONVEX_SELF_HOSTED_URL) throw new Error("run it as `npm run e2e`, which starts the throwaway Convex server first");
  const fake = await startFakeWorld();
  try {
    const [appPort] = await freePorts();
    const settings = serverSettings({ fakeUrl: fake.url, siteUrl: localUrl(appPort), keys: signInKeys() });
    // On stdin, as a value read from the arguments could be taken for a flag (a key starts "-----").
    for (const [name, value] of Object.entries(settings)) await convex(["env", "set", name], value);
    const seed = await convex(["run", "e2e/seed:seed"]);
    return await playwright(args, {
      ...process.env,
      [E2E_ENV.appPort]: String(appPort),
      [E2E_ENV.fakeWorld]: fake.url,
      [E2E_ENV.seed]: seed,
    });
  } finally {
    const misses = fake.misses();
    if (misses.length > 0) console.error(`The fake outside world had no recording of:\n${misses.join("\n")}`);
    await fake.close();
  }
}

if (ranDirectly(import.meta.url)) {
  process.exitCode = await e2e(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    return 1;
  });
}
