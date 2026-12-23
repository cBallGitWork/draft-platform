// Opens staging in Chrome signed in as the admin: `npm run staging` (spec/20 S20.50; docs/setup.md,
// Staging). Staging emails nobody, so the link comes from the development deployment itself
// (convex/signIn/adminLink.ts), which only a checkout signed in to Convex can ask. It works once and
// for a minute, and is never printed.

import { join } from "node:path";
import { captured } from "./live-setup/tools.mjs";
import { hideSecrets } from "./spark-secrets.mjs";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";

/** The Convex CLI's own file, run with node, so it runs the same on a Mac and a PC. */
const CONVEX_CLI = join(CHECKOUT, "node_modules", "convex", "bin", "main.js");
const MAKE_LINK = "signIn/adminLink:make";

/** The command that opens `link` in Chrome on this kind of computer. */
export const chromeCommand = (link, platform = process.platform) =>
  platform === "darwin" ? ["open", ["-a", "Google Chrome", link]]
  : platform === "win32" ? ["cmd", ["/c", "start", "chrome", link]]
  : ["google-chrome", [link]];

/** Asks for a link and opens it, showing neither. `run` is swapped in tests. */
export async function openStaging({ run = captured, print = console.log, platform = process.platform } = {}) {
  const made = await run(process.execPath, [CONVEX_CLI, "run", MAKE_LINK], { cwd: CHECKOUT });
  if (made.code !== 0) throw new Error(`Convex made no sign-in link: ${hideSecrets(made.stderr).trim()}`);
  const opened = await run(...chromeCommand(JSON.parse(made.stdout), platform));
  if (opened.code !== 0) throw new Error("Chrome didn't open. The link is gone in a minute: run this again");
  print("Staging is open in Chrome, signed in as you for 30 days.");
}

if (ranDirectly(import.meta.url)) {
  await openStaging().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
