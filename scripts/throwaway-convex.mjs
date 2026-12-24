// A Convex server of this machine's own, for one command (spec/20, S20.17; #2320): Convex's open-source
// server, with this checkout's `convex/` on it, empty, and gone when the command ends however it ends.
// No Convex account, address or allowance is used, and it answers on this machine alone.
//
// Usage: node scripts/throwaway-convex.mjs <command...>
//   node scripts/throwaway-convex.mjs npx convex run signIn/adminLink:make
// The command, and any `npx convex` it starts, reads and changes the throwaway server and no other,
// whatever .env.local names; `VITE_CONVEX_URL` is its address, for the app. Several steps are one script run this way.
//
// The server's version is pinned and its download checked. A headless build may run `node` but not
// `docker`, `curl` or a command with a setting in front of it, so this is a script. To move to a newer
// version: the one https://version.convex.dev/v1/local_backend_version names, with its `digest`s from
// `gh api repos/get-convex/convex-backend/releases/tags/<version>`.

import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { SECOND_MS } from "../convex/shared/time.ts";
import { captured } from "./live-setup/tools.mjs";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";

const VERSION = "precompiled-2026-12-21-26984c6";
/** Each kind of machine's build of that version, and its download's SHA-256. */
const BUILDS = {
  "linux-x64": ["x86_64-unknown-linux-gnu", "8020335d94d53b349d02deacf1e1e40e8789609f8daf8454822f5e5cfd61773e"],
  "darwin-arm64": ["aarch64-apple-darwin", "8cd3d17bde397cea7fdd1e44e9ddba552c361b54491cdbd87f546044a6009f0a"],
};
const SERVER = "convex-local-backend";
/** Kept between runs, and out of git. */
const DOWNLOADS = join(CHECKOUT, "node_modules", ".cache", "throwaway-convex");
/** The Convex CLI's own file, run with node, so it needs no shell. */
export const CONVEX_CLI = join(CHECKOUT, "node_modules", "convex", "bin", "main.js");
const NAME = "throwaway";
const HOST = "127.0.0.1";
/** Convex's own settings for how long its index workers wait after two of them clash, a second at most: at its usual 30,
 *  one deploy in six took 14 to 21 seconds, not 6, and one beside another up to 73 (24 Dec 2026). */
const SHORT_WAITS = { INDEX_WORKERS_MAX_BACKOFF: "1000", SEARCH_INDEX_FLUSHER_MAX_BACKOFF: "1" }; // ms, then seconds
const START_SECONDS = 60;
const POLL_MS = 100;

/** The pinned server's download for a kind of machine: its address and what it must hash to. */
export function download(machine = `${process.platform}-${process.arch}`) {
  if (!(machine in BUILDS)) throw new Error(`no throwaway Convex server for ${machine}: only ${Object.keys(BUILDS).join(" and ")}`);
  const [build, sha256] = BUILDS[machine];
  return { url: `https://github.com/get-convex/convex-backend/releases/download/${VERSION}/${SERVER}-${build}.zip`, sha256 };
}

/** Throws unless `bytes` are the ones pinned. */
export function refuseUnlessPinned(bytes, sha256) {
  const got = createHash("sha256").update(bytes).digest("hex");
  if (got !== sha256) throw new Error(`the Convex server downloaded isn't the one pinned (${VERSION}): its SHA-256 is ${got}, not ${sha256}`);
}

/** The settings that send a command's `npx convex` to the throwaway server at `url`. The three left empty would each
 *  send it to a real one, and an empty one here is not filled in from .env.local. */
export const throwawayEnv = ({ url, adminKey }) => ({
  CONVEX_SELF_HOSTED_URL: url,
  CONVEX_SELF_HOSTED_ADMIN_KEY: adminKey,
  VITE_CONVEX_URL: url,
  CONVEX_DEPLOYMENT: "",
  CONVEX_DEPLOY_KEY: "",
  CONVEX_DEPLOYMENT_TOKEN: "",
});

/** Runs a command to its end, or throws with what it printed. */
async function ran(command, args, options) {
  const { code, stdout, stderr } = await captured(command, args, options);
  if (code !== 0) throw new Error(`${[command, ...args].slice(0, 3).join(" ")} failed (${code}):\n${stdout}${stderr}`);
  return stdout.trim();
}

/** The pinned server's file, downloaded unless an earlier run did. */
async function serverFile() {
  const kept = join(DOWNLOADS, VERSION);
  const file = join(kept, SERVER);
  if (existsSync(file)) return file;
  const { url, sha256 } = download();
  const answer = await fetch(url);
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  refuseUnlessPinned(bytes, sha256);
  mkdirSync(DOWNLOADS, { recursive: true });
  const unpacked = mkdtempSync(join(DOWNLOADS, "unpacking-"));
  try {
    const zip = join(unpacked, "server.zip");
    writeFileSync(zip, bytes);
    await ran("unzip", ["-q", zip, SERVER, "-d", unpacked]);
    await ran("chmod", ["+x", join(unpacked, SERVER)]);
    mkdirSync(kept, { recursive: true });
    renameSync(join(unpacked, SERVER), file); // whole or not there, for another run starting now
  } finally {
    rmSync(unpacked, { recursive: true, force: true });
  }
  return file;
}

/** Two ports nothing is using. */
export async function freePorts() {
  const servers = [createServer(), createServer()];
  await Promise.all(servers.map((server) => new Promise((resolve, reject) => server.once("error", reject).listen(0, HOST, resolve))));
  const ports = servers.map((server) => server.address().port);
  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
  return ports;
}

/** Waits until the server at `url` answers as ours; throws with its log if it ends first or never does. */
async function answering(url, server, log) {
  const until = Date.now() + START_SECONDS * SECOND_MS;
  while (Date.now() < until && server.exitCode === null && server.signalCode === null) {
    const name = await fetch(`${url}/instance_name`).then((answer) => answer.text(), () => null);
    if (name === NAME) return;
    await sleep(POLL_MS);
  }
  throw new Error(`the throwaway Convex server didn't start within ${START_SECONDS}s:\n${log()}`);
}

/**
 * Starts the server, puts this checkout's `convex/` on it, and hands `use` its `url`, the `env` a
 * command needs to reach it, and how long each part took. Stopped and deleted when `use` ends,
 * whatever happened, and if this process is told to stop.
 */
async function withThrowawayConvex(use) {
  const took = {};
  const timed = async (part, work) => {
    const from = performance.now();
    const made = await work();
    took[part] = ((performance.now() - from) / SECOND_MS).toFixed(1);
    return made;
  };

  const file = await timed("download", serverFile);
  const data = mkdtempSync(join(tmpdir(), "throwaway-convex-"));
  let server;
  const end = () => {
    server?.kill("SIGKILL"); // nothing on it is kept, so it needs no time to put its data away
    rmSync(data, { recursive: true, force: true, maxRetries: 5 });
  };
  const stop = () => process.exit(1); // runs `end`, on exit
  process.once("exit", end).once("SIGINT", stop).once("SIGTERM", stop);
  try {
    const secret = ["--instance-name", NAME, "--instance-secret", randomBytes(32).toString("hex")];
    const [port, sitePort] = await freePorts();
    const url = `http://${HOST}:${port}`;
    let log = "";
    await timed("start", async () => {
      server = spawn(file, [
        "--interface", HOST, "--port", String(port), "--site-proxy-port", String(sitePort), ...secret,
        "--disable-beacon", "--local-storage", join(data, "files"), join(data, "data.sqlite3"),
      ], { cwd: data, env: { ...process.env, ...SHORT_WAITS }, stdio: ["ignore", "pipe", "pipe"] });
      for (const stream of [server.stdout, server.stderr]) stream.on("data", (chunk) => (log = (log + chunk).slice(-4000)));
      server.once("error", (error) => (log += error.message));
      await answering(url, server, () => log);
    });
    const adminKey = await ran(file, ["keygen", "admin-key", ...secret]);
    const env = { ...process.env, ...throwawayEnv({ url, adminKey }) };
    // named outright as well as in `env`: a deploy that missed it would go to the checkout's own deployment
    await timed("deploy", () => ran(process.execPath, [
      CONVEX_CLI, "deploy", "--url", url, "--admin-key", adminKey, "--typecheck", "disable", "--codegen", "disable",
    ], { cwd: CHECKOUT, env }));
    return await use({ url, env, took });
  } finally {
    end();
    process.off("exit", end).off("SIGINT", stop).off("SIGTERM", stop);
  }
}

if (ranDirectly(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (!command) {
    console.error("usage: node scripts/throwaway-convex.mjs <command...>");
    process.exit(2);
  }
  await withThrowawayConvex(async ({ url, env, took }) => {
    console.error(`Throwaway Convex server at ${url}: downloaded in ${took.download}s, started in ${took.start}s, app on it in ${took.deploy}s`);
    process.exitCode = await new Promise((resolve, reject) => {
      const child = spawn(command, args, { env, stdio: "inherit" });
      process.once("exit", () => child.kill());
      child.once("error", reject).once("close", (code) => resolve(code ?? 1));
    });
  }).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
