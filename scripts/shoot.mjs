// Shoots one route of the running app at the desk's width, and at the phone's too with --phone,
// into the checkout's .shots/ (printing each shot's absolute path), and says what a picture can't:
// whether the page scrolls sideways, and at 390 which taps are under the tap size
// (scripts/tap-targets.mjs, the smoke run's check too). The ui-verifier agent's camera. Desk only
// by default: the phone waits until Craig asks (.claude/rules/ui.md). Each page opens on the smoke
// run's fixed clock and time zone (scripts/fixedClock.mjs), so a shot shows the day a smoke run sees.
//
// --into <folder> puts the shots there instead: a build shoots main's app from its own checkout into this one's
// .shots/, the only place its permissions let it read them back (#3717).
//
// Usage: node scripts/shoot.mjs <route> [name] [--phone] [--into <folder>]
//   node scripts/shoot.mjs / sign-in
//   node scripts/shoot.mjs "/team/squad?preview=manager" squad --phone
// A preview session's address is tests/support/smoke/previewUrl.ts's previewUrl, as the smoke specs build it.
// The app must be running on this checkout's port (scripts/port.mjs); APP_URL overrides it.

import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import { FIXED_NOW, TIME_ZONE } from "./fixedClock.mjs";
import { appPort, localUrl } from "./port.mjs";
import { tapsUnderTapSize } from "./tap-targets.mjs";
import { CHECKOUT } from "./thisScript.mjs";
import { DESK, PHONE } from "./viewports.mjs";

const PHONE_OPTION = "phone";
const INTO_OPTION = "into";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { [PHONE_OPTION]: { type: "boolean", default: false }, [INTO_OPTION]: { type: "string" } },
});
const withPhone = values[PHONE_OPTION];
const shotsDir = values[INTO_OPTION] ? resolve(values[INTO_OPTION]) : join(CHECKOUT, ".shots");
const [route, name = "shot"] = positionals;
const WIDTHS = withPhone ? [PHONE, DESK] : [DESK];
if (!route) {
  console.error(`Usage: node scripts/shoot.mjs <route> [name] [--${PHONE_OPTION}] [--${INTO_OPTION} <folder>]`);
  process.exit(2);
}
const url = new URL(route, process.env.APP_URL ?? localUrl(appPort())).href;
mkdirSync(shotsDir, { recursive: true });

// The Mac's Chrome, so Playwright's own browser needn't be downloaded.
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const viewport of WIDTHS) {
    const page = await browser.newPage({ viewport, timezoneId: TIME_ZONE });
    await page.clock.setFixedTime(FIXED_NOW);
    await page.goto(url, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const path = join(shotsDir, `${name}-${viewport.width}.png`);
    await page.screenshot({ path, fullPage: true });
    const { tapSize, small } = await page.evaluate(tapsUnderTapSize);
    const report = await page.evaluate(() => ({ landedOn: location.pathname, scrollsSideways: document.documentElement.scrollWidth > innerWidth }));
    console.log(
      `${path}: landed on ${report.landedOn}; ${report.scrollsSideways ? "SCROLLS SIDEWAYS" : "no sideways scroll"}` +
        (viewport === PHONE ? `; taps under ${tapSize}px: ${small.join(", ") || "none"}` : ""),
    );
    await page.close();
  }
} finally {
  await browser.close();
}
