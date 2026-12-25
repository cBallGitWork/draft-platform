import { E2E_FUNCTIONS_SETTING } from "../outbound/deploymentSettings";

// The test-only functions' one gate (spec/20, S20.17, S20.24; #2288, #3081): every function in
// convex/e2e/ is internal, and test mode's panel (admin/testMode.ts) is the admin's alone, and each
// refuses to run unless the deployment carries E2E_FUNCTIONS_SETTING, which an e2e run's throwaway
// server and the development database (staging) do. A release refuses a live deployment carrying it.

/** Whether this deployment has the test-only functions turned on. */
export const testModeOn = (): boolean => Boolean(process.env[E2E_FUNCTIONS_SETTING]);

/** Throws unless this deployment has the test-only functions turned on. */
export function refuseUnlessE2E(): void {
  if (!testModeOn()) {
    throw new Error(`${E2E_FUNCTIONS_SETTING} isn't set on this deployment: test-only functions run only on staging and an e2e run's throwaway server`);
  }
}
