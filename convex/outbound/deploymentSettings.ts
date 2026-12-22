// The names of the settings the server reads from its deployment, in their one home. No imports, so
// `scripts/live-setup/` can read it in plain Node too, and set the same names it reads.

/** The admin's email (spec/13#who-runs-it). */
export const ADMIN_EMAIL_SETTING = "ADMIN_EMAIL";

/** The app's address, for links in emails. Convex Auth's own name (@convex-dev/auth reads it), so
 *  fixed by the library. */
export const SITE_URL_SETTING = "SITE_URL";

/** Resend's key, for sending email. Convex Auth's own name (`AUTH_<provider>_KEY`, read by
 *  @convex-dev/auth's Resend provider), so fixed by the library. */
export const RESEND_KEY_SETTING = "AUTH_RESEND_KEY";

/** Anthropic's API key, for what the app has Claude write: a scout's report (spec/19). */
export const ANTHROPIC_KEY_SETTING = "ANTHROPIC_API_KEY";

/** The sender's address: the live site's is set by `npm run setup:live` (docs/setup.md). */
export const EMAIL_FROM_SETTING = "EMAIL_FROM";

/** The one test account's email (spec/02): the only one that signs in with a secret, not a link. */
export const TEST_ACCOUNT_EMAIL_SETTING = "TEST_ACCOUNT_EMAIL";

/** The test account's secret (spec/02). While this or the email is unset, the secret path is off. */
export const TEST_ACCOUNT_SECRET_SETTING = "TEST_ACCOUNT_SECRET";

/** A GitHub token that may run this repository's workflows (Actions: read and write), for the lead's
 *  wake-up (heartbeats/leadWake.ts). Set on the development deployment only, never the live one (Craig, 8 Nov 2026): unset, nothing wakes the lead. */
export const LEAD_WAKE_TOKEN_SETTING = "LEAD_WAKE_GITHUB_TOKEN";

/** Turns on the timed feed, waiver and trade jobs (heartbeats/heartbeat.ts, `timedJobsOn`). Set on
 *  the live deployment only, by every release (scripts/release.mjs); development leaves it unset, so
 *  its crons spend none of the free plan's database reads (Craig, 13 Nov 2026, #1997). */
export const TIMED_JOBS_SETTING = "TIMED_JOBS_ON";

/** Where every outside service is reached instead (outsideWorld.ts): set only on an e2e run's
 *  throwaway server, pointing it at the run's one fake server (spec/20, S20.17; #2288), and on
 *  staging, pointing it at a dead address so it emails nobody. A release
 *  refuses a live deployment that carries it (scripts/release.mjs). */
export const OUTSIDE_WORLD_SETTING = "OUTSIDE_WORLD_URL";

/** The one host reached for real while OUTSIDE_WORLD_URL is set (outsideWorld.ts, which takes
 *  Sportmonks' alone): set on staging, whose dead address stops its email, only while the fresh
 *  start loads it (docs/setup.md, The fresh start; spec/20 S20.39). A release refuses a live
 *  deployment that carries it (scripts/release.mjs). */
export const OUTSIDE_WORLD_ALLOWS_SETTING = "OUTSIDE_WORLD_ALLOWS";

/** Turns on the test-only functions (convex/e2e/), such as the seed, and test mode's panel
 *  (admin/testMode.ts): set only on an e2e run's throwaway server and the development database,
 *  staging (spec/20, S20.17, S20.24; #2288, #3081). A release refuses a live deployment that
 *  carries it (scripts/release.mjs). */
export const E2E_FUNCTIONS_SETTING = "E2E_FUNCTIONS_ON";
