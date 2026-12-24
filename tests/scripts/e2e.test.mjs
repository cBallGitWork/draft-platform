// `npm run e2e`'s settings for its throwaway server (spec/20, S20.17; #2288). The run itself, server,
// fake world, seed and browser, is `npm run e2e`.

import { expect, test } from "vitest";
import { E2E_FUNCTIONS_SETTING, OUTSIDE_WORLD_SETTING, SITE_URL_SETTING, TIMED_JOBS_SETTING } from "../../convex/outbound/deploymentSettings.ts";
import { SPORTMONKS_TOKEN_ENV } from "../../convex/football/sportmonks/sportmonksUrls.ts";
import { serverSettings } from "../../scripts/e2e.mjs";

const settings = serverSettings({ fakeUrl: "http://127.0.0.1:2", siteUrl: "http://localhost:3", keys: { JWKS: "{}" } });

test("S20.17: the throwaway server's timed jobs stay off", () => {
  expect(settings).not.toHaveProperty(TIMED_JOBS_SETTING);
});

test("S20.17: every outside service goes to the run's fake world, the test-only functions are on and links come back to the run's app", () => {
  expect(settings).toMatchObject({ [OUTSIDE_WORLD_SETTING]: "http://127.0.0.1:2", [SITE_URL_SETTING]: "http://localhost:3", JWKS: "{}" });
  expect(settings[E2E_FUNCTIONS_SETTING]).toBeTruthy();
});

test("S20.17: the throwaway server reads Sportmonks, so it loads the fake world's football", () => {
  expect(settings[SPORTMONKS_TOKEN_ENV]).toBeTruthy();
});
