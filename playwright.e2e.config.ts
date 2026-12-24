// `npm run e2e` (spec/20, S20.17; #2288): tests/e2e/ against the run's throwaway Convex server, which
// scripts/e2e.mjs starts with the fake world and the seed before it runs this. The app is Vite's dev
// server on the port the run picked, reaching the server at VITE_CONVEX_URL. One worker, as every
// test shares the one server; one retry, so a test that fails twice is a failure.

import { defineConfig } from "@playwright/test";
import { E2E_ENV } from "./scripts/e2e.mjs";
import { localUrl } from "./scripts/port.mjs";

const appPort = process.env[E2E_ENV.appPort];
if (!appPort) throw new Error("run it as `npm run e2e`, which picks the app's port and starts what the tests reach");
const APP_URL = localUrl(Number(appPort));

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "*.e2e.spec.ts",
  forbidOnly: !!process.env.CI,
  workers: 1,
  retries: 1,
  reporter: "list",
  use: {
    baseURL: APP_URL,
    // The Mac's Chrome locally, as playwright.config.ts; CI installs Playwright's Chromium.
    channel: process.env.CI ? undefined : "chrome",
    // A screenshot, never a trace: a trace keeps the sign-in link, and this repository's runs are public.
    screenshot: "only-on-failure",
    trace: "off",
  },
  webServer: { command: `npx vite --strictPort --port ${appPort}`, url: APP_URL, timeout: 60_000 },
});
