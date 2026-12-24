import { defineConfig } from "vitest/config";
import { LONDON_ZONE } from "./convex/shared/moments.ts";

// The season simulations (#2132, #3077, tests/convex/simulation/): `npm run simulate`, which season.yml runs
// every night, each on its own runner. Never part of `npm test` (vitest.config.ts), being minutes long. It runs as the convex
// project does, its setup files included, so a console.error fails it and the timed jobs are on.

process.env.TZ = LONDON_ZONE;

/** A whole season at 80 teams takes about an hour (2 to 3 minutes to make the leagues, then 70
 *  seconds to 2 minutes a gameweek, 14 Nov 2026), not vitest's default 5 seconds: three hours leaves room on a slow runner. */
const SEASON_MS = 3 * 60 * 60 * 1000;

export default defineConfig({
  test: {
    name: "simulate",
    include: ["tests/convex/simulation/**/*.sim.ts"],
    environment: "edge-runtime",
    server: { deps: { inline: ["convex-test"] } },
    unstubGlobals: true,
    unstubEnvs: true,
    restoreMocks: true,
    setupFiles: ["./tests/support/test.setup.ts", "./tests/support/console.setup.ts", "./tests/support/convex.setup.ts"],
    testTimeout: SEASON_MS,
    // The seed and each gameweek's line print as they happen, not held until the test ends, so a
    // run cut off part-way still says which seed to play again.
    disableConsoleIntercept: true,
    fsModuleCache: false,
  },
});
