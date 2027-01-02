// Usage: node shoot.mjs <page.html> <out.png> [width, default 1440] [scale, default 1]
// Shoots the whole page at one width and reports fonts, height, sideways scroll and page errors.
// A scale of 0.1 gives the small picture at a tenth of the size.
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const [page, out, width = "1440", scale = "1"] = process.argv.slice(2);
if (!page || !out) { console.error("Usage: node shoot.mjs <page.html> <out.png> [width] [scale]"); process.exit(2); }
const browser = await chromium.launch();
try {
  const tab = await browser.newPage({ viewport: { width: Number(width), height: Number(width) < 700 ? 844 : 900 }, deviceScaleFactor: Number(scale) });
  const errors = [];
  tab.on("pageerror", (e) => errors.push(String(e)));
  tab.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  tab.on("requestfailed", (r) => errors.push(`failed to load: ${r.url()}`));
  await tab.goto(pathToFileURL(resolve(page)).href, { waitUntil: "networkidle" });
  await tab.evaluate(() => document.fonts.ready);
  const report = await tab.evaluate(() => ({
    fonts: [...new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family} ${f.weight}`))],
    height: document.documentElement.scrollHeight,
    sideways: document.documentElement.scrollWidth > innerWidth,
  }));
  await tab.screenshot({ path: resolve(out), fullPage: true });
  console.log(`${resolve(out)}: ${width} wide, ${report.height} tall; ${report.sideways ? "SCROLLS SIDEWAYS" : "no sideways scroll"}`);
  console.log(`fonts loaded: ${report.fonts.join(", ") || "none (system fonts only)"}`);
  if (errors.length) { console.error(`page errors:\n${errors.join("\n")}`); process.exitCode = 1; }
} finally { await browser.close(); }
