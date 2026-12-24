// The throwaway Convex server (spec/20, S20.17; #2320). What needs the real server runs on GitHub, not here:
// these hold what keeps a run off a real deployment and off a download nobody checked.

import { createHash } from "node:crypto";
import { expect, test } from "vitest";
import { captured } from "../../scripts/live-setup/tools.mjs";
import { download, refuseUnlessPinned, throwawayEnv } from "../../scripts/throwaway-convex.mjs";

test("S20.17: a command reaches the throwaway server and no real one, whatever this checkout is set up for", () => {
  const env = { CONVEX_DEPLOYMENT: "dev:real", CONVEX_DEPLOY_KEY: "prod:real|key", CONVEX_DEPLOYMENT_TOKEN: "real", ...throwawayEnv({ url: "http://127.0.0.1:1", adminKey: "throwaway|key" }) };
  expect(Object.entries(env).filter(([, value]) => value !== "")).toEqual([
    ["CONVEX_SELF_HOSTED_URL", "http://127.0.0.1:1"],
    ["CONVEX_SELF_HOSTED_ADMIN_KEY", "throwaway|key"],
    ["VITE_CONVEX_URL", "http://127.0.0.1:1"],
  ]);
});

test("S20.17: a command run for its output gets the settings it was given, so a deploy goes where it was sent", async () => {
  const env = { PATH: process.env.PATH, ...throwawayEnv({ url: "http://127.0.0.1:1", adminKey: "k" }) };
  const { stdout } = await captured(process.execPath, ["-p", "JSON.stringify([process.env.CONVEX_SELF_HOSTED_URL, process.env.CONVEX_DEPLOYMENT])"], { env });
  expect(JSON.parse(stdout)).toEqual(["http://127.0.0.1:1", ""]);
});

test("S20.17: the server is one pinned version, and a download that isn't it is refused", () => {
  const { url, sha256 } = download("linux-x64");
  expect(url).toMatch(/\/precompiled-\d{4}-\d\d-\d\d-[0-9a-f]+\/convex-local-backend-x86_64-unknown-linux-gnu\.zip$/);
  expect(() => refuseUnlessPinned("something else", sha256)).toThrow(/isn't the one pinned/);
  expect(() => refuseUnlessPinned("same", createHash("sha256").update("same").digest("hex"))).not.toThrow();
  expect(() => download("sunos-sparc")).toThrow("no throwaway Convex server for sunos-sparc: only linux-x64 and darwin-arm64");
});
