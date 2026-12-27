// `npm run e2e` (spec/20, S20.17; #2288): tests/e2e/ in a real browser against a throwaway Convex server
// of this machine's own, a fake outside world and a seeded league. `npm run e2e` runs this inside
// scripts/throwaway-convex.mjs, so it starts with the server up, the app on it, and `npx convex` and
// VITE_CONVEX_URL pointing at it; the server goes when this ends, however it ends.
//
// In order: the fake world (scripts/fake-world.mjs) starts; the competitions read are set as the fresh
// start sets them (Premier League on, Scotland off); the server's settings point every outside service
// at it, give Sportmonks a token the fake takes, turn the test-only functions on and give sign-in its
// keys, timed jobs left off; the six-hourly read and the positions read run once, loading the recorded
// Premier League, every man with a position; the seed (convex/e2e/seed.ts) makes a league, and
// convex/e2e/draftedLeague.ts a league of bots whose draft runs to its end before Playwright; then
// Playwright (playwright.e2e.config.ts) runs, the app on a port of its own. A test reads who the seed
// made, and where the fake is, from E2E_ENV's settings.

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { SPORTMONKS_TOKEN_ENV } from "../convex/football/feed/sportmonksUrls.ts";
import { ADMIN_EMAIL_SETTING, E2E_FUNCTIONS_SETTING, OUTSIDE_WORLD_SETTING, RESEND_KEY_SETTING, SITE_URL_SETTING } from "../convex/outbound/deploymentSettings.ts";
import { startFakeWorld } from "./fake-world.mjs";
import { COMPETITIONS } from "./fresh-start.mjs";
import { signInKeys } from "./live-setup/secrets.mjs";
import { captured } from "./live-setup/tools.mjs";
import { localUrl } from "./port.mjs";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";
import { CONVEX_CLI, freePorts } from "./throwaway-convex.mjs";

/** The throwaway server's admin: nobody's mailbox. */
const E2E_ADMIN = "e2e-admin@example.com";
/** Resend's key on the throwaway server: email goes to the fake world, which takes any key. */
const FAKE_RESEND_KEY = "re_e2e_fake";
/** Sportmonks' token on the throwaway server: its reads go to the fake world, which takes any. */
const FAKE_SPORTMONKS_TOKEN = "sportmonks-e2e-fake";
/** The reads that load the football, in order: clubs, players and matches, then each man's position. */
const FOOTBALL_READS = ["football/feed/sportmonksSync:run", "football/feed/sportmonksPositionsSync:run"];
/** How long the drafted league's draft may take, its bots' picks back to back (S20.49), and how often it is asked. */
export const DRAFT_WAIT_MS = 120_000;
const DRAFT_ASK_MS = 1_000;
const PLAYWRIGHT_CLI = join(CHECKOUT, "node_modules", "@playwright", "test", "cli.js");

/** The settings Playwright and its tests read from the run. */
export const E2E_ENV = { appPort: "E2E_APP_PORT", fakeWorld: "E2E_FAKE_WORLD_URL", seed: "E2E_SEED" };

/** The throwaway server's settings: every outside service at the fake world at `fakeUrl`, Sportmonks'
 *  token one it takes, the test-only functions on, sign-in's links to `siteUrl` signed with `keys`.
 *  Timed jobs stay off: TIMED_JOBS_ON is never among them. */
export function serverSettings({ fakeUrl, siteUrl, keys }) {
  return {
    [OUTSIDE_WORLD_SETTING]: fakeUrl,
    [E2E_FUNCTIONS_SETTING]: "true",
    [ADMIN_EMAIL_SETTING]: E2E_ADMIN,
    [SITE_URL_SETTING]: siteUrl,
    [RESEND_KEY_SETTING]: FAKE_RESEND_KEY,
    [SPORTMONKS_TOKEN_ENV]: FAKE_SPORTMONKS_TOKEN,
    ...keys,
  };
}

/** Runs `npx convex` against the throwaway server, `input` on its stdin, and returns what it printed. */
export async function convex(args, input) {
  const { code, stdout, stderr } = await captured(process.execPath, [CONVEX_CLI, ...args], { cwd: CHECKOUT, env: process.env, input });
  if (code !== 0) throw new Error(`npx convex ${args.slice(0, 2).join(" ")} failed (${code}):\n${stdout}${stderr}`);
  return stdout.trim();
}

/** The competitions read set as the fresh start sets them, in one import. Before the token, or the
 *  first read seeds its own list, Scotland on. */
async function setCompetitions() {
  const dir = mkdtempSync(join(tmpdir(), "e2e-"));
  try {
    const file = join(dir, "sportmonksCompetitions.json");
    writeFileSync(file, JSON.stringify(COMPETITIONS));
    await convex(["import", "--table", "sportmonksCompetitions", "--format", "jsonArray", "--replace", "--yes", file]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Loads the recorded Premier League through the fake world. A read that fails logs it and carries
 *  on, so the fake's misses are what say one did: the run stops on any. */
async function loadFootball(fake) {
  for (const read of FOOTBALL_READS) await convex(["run", read, JSON.stringify({ trigger: "manual" })]);
  const misses = fake.misses();
  if (misses.length > 0) throw new Error(`loading the football asked the fake outside world for what it has no recording of:\n${misses.join("\n")}`);
}

/** The throwaway server set up as an e2e run's is, its sign-in links to `siteUrl`, and the recorded
 *  Premier League loaded on it through the `fake` world. Shared with scripts/live-minute-reads.mjs. */
export async function serverWithFootball(fake, siteUrl) {
  await setCompetitions();
  const settings = serverSettings({ fakeUrl: fake.url, siteUrl, keys: signInKeys() });
  // On stdin, as a value read from the arguments could be taken for a flag (a key starts "-----").
  for (const [name, value] of Object.entries(settings)) await convex(["env", "set", name], value);
  await loadFootball(fake);
}

/** Makes a league of bots and waits for its draft to end, so every bot has a squad and a lineup;
 *  says who they are. The run makes one before Playwright; a test may make one of its own, as one
 *  whose deadline would lock the run's does (tests/e2e/lineupWeek.e2e.spec.ts). */
export async function draftedLeague() {
  const drafted = JSON.parse(await convex(["run", "e2e/draftedLeague:seedDrafted"]));
  const until = Date.now() + DRAFT_WAIT_MS;
  while ((await convex(["run", "e2e/draftedLeague:isDrafted", JSON.stringify({ leagueId: drafted.leagueId })])) !== "true") {
    if (Date.now() > until) throw new Error(`the drafted league's draft didn't end within ${DRAFT_WAIT_MS / 1000} seconds`);
    await sleep(DRAFT_ASK_MS);
  }
  return drafted;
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
    await serverWithFootball(fake, localUrl(appPort));
    const seed = { ...JSON.parse(await convex(["run", "e2e/seed:seed"])), drafted: await draftedLeague() };
    return await playwright(args, {
      ...process.env,
      [E2E_ENV.appPort]: String(appPort),
      [E2E_ENV.fakeWorld]: fake.url,
      [E2E_ENV.seed]: JSON.stringify(seed),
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
