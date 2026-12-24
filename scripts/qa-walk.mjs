#!/usr/bin/env node
// The QA testers' browser (Forge kit; the qa-tester agent, the /qa-panel skill).
// Every call opens a fresh page at the project's start address, plays the steps given, and prints
// what a user would see: the address, the page's text, its controls and any error the page threw;
// it saves a full-page screenshot for the tester to look at. A tester can't type an address: it
// gets where it goes by clicking, as a real user would (Krug's test scripts keep users off search
// for the same reason).
// The project's own settings are in .studio/qa-panel.json (port, startPath, width, chrome, browserPath).
// The browser is the one at QA_WALK_BROWSER or "browserPath" when either is given, else this machine's
// Chrome, else Playwright's own Chromium (a cloud container has only that; "chrome": false goes straight to it).
// Run from the project: node scripts/qa-walk.mjs <shot.png> '[{"click":"Home"}]'

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const CONFIG_PATH = ".studio/qa-panel.json";
/** The width every studio picture and check uses. */
const DEFAULT_WIDTH = 1440;
const VIEW_HEIGHT = 900;
/** How long one step may wait for what it names, and how long the page settles after it. */
const STEP_TIMEOUT_MS = 5000;
const SETTLE_MS = 400;
/** The longest a page may take to finish drawing before it is shot as it is. */
const DRAWN_TIMEOUT_MS = 5000;
/** The browser to run, when it isn't Chrome or Playwright's own: a full path. */
const BROWSER_ENV = "QA_WALK_BROWSER";
/** What is printed, so one call never floods the tester's context. */
const TEXT_LIMIT = 6000;
const CONTROLS_LIMIT = 120;
const LABEL_LIMIT = 60;
const ERRORS_LIMIT = 20;
/** Each step names one of these and nothing else. */
const STEP_KINDS = ["click", "doubleClick", "clickRole", "fill", "select", "check", "uncheck", "key", "scroll", "back", "reload"];

/** The project's settings, or why they can't be used. */
export function readConfig(text) {
  const config = JSON.parse(text);
  if (!Number.isInteger(config.port)) throw new Error(`${CONFIG_PATH}: "port" must be a whole number`);
  if (typeof config.startPath !== "string" || !config.startPath.startsWith("/"))
    throw new Error(`${CONFIG_PATH}: "startPath" must start with /`);
  return { width: DEFAULT_WIDTH, chrome: true, ...config };
}

/** Opens the browser the settings or QA_WALK_BROWSER name; without Chrome on this machine, Playwright's own. */
export async function openBrowser(chromium, config, env = process.env) {
  const executablePath = env[BROWSER_ENV] || config.browserPath;
  if (executablePath) return chromium.launch({ executablePath });
  if (!config.chrome) return chromium.launch();
  try {
    return await chromium.launch({ channel: "chrome" });
  } catch (error) {
    if (!/distribution 'chrome' is not found/i.test(error.message)) throw error;
    return chromium.launch();
  }
}

/** The steps, checked: each is one of STEP_KINDS, and none goes to an address. */
export function readSteps(text) {
  const steps = JSON.parse(text);
  if (!Array.isArray(steps)) throw new Error("the steps must be a JSON list");
  for (const step of steps) {
    const kinds = step && typeof step === "object" ? Object.keys(step) : [];
    if (kinds.length !== 1 || !STEP_KINDS.includes(kinds[0]))
      throw new Error(`a step is one of ${STEP_KINDS.join(", ")}; got ${JSON.stringify(step)}: a tester gets around by clicking, never by typing an address`);
  }
  return steps;
}

/**
 * What a step names, as a person would take it: the visible thing whose name is exactly that, else the
 * first visible one whose name holds it. So "Confirm" is a sheet's Confirm, not "Review and confirm"
 * behind it (forge#29).
 */
async function visible(locate, name, what) {
  for (const exact of [true, false]) {
    const all = locate(exact);
    for (let i = 0; i < (await all.count()); i++) if (await all.nth(i).isVisible()) return all.nth(i);
  }
  throw new Error(`nothing visible named "${name}"${what ? ` as a ${what}` : ""}`);
}

/**
 * Waits until the page has finished drawing: nothing left to load, its fonts in and its fades done. A
 * page that never goes quiet, or an animation that never ends, is shot as it is after DRAWN_TIMEOUT_MS.
 */
async function drawn(page) {
  await page.waitForLoadState("networkidle", { timeout: DRAWN_TIMEOUT_MS }).catch(() => {});
  await page.evaluate(async (limit) => {
    const fades = document.getAnimations().filter((animation) => Number.isFinite(animation.effect?.getComputedTiming().endTime));
    const finished = Promise.all([document.fonts.ready, ...fades.map((fade) => fade.finished.catch(() => {}))]);
    await Promise.race([finished, new Promise((resolve) => setTimeout(resolve, limit))]);
  }, DRAWN_TIMEOUT_MS);
}

async function play(page, step) {
  const wait = { timeout: STEP_TIMEOUT_MS };
  const text = (name) => visible((exact) => page.getByText(name, { exact }), name);
  if ("click" in step) return (await text(step.click)).click(wait);
  if ("doubleClick" in step) return (await text(step.doubleClick)).dblclick(wait);
  if ("clickRole" in step) {
    const [role, name] = step.clickRole;
    return (await visible((exact) => page.getByRole(role, { name, exact }), name, role)).click(wait);
  }
  const labelled = (name) => visible((exact) => page.getByLabel(name, { exact }), name, "field");
  if ("fill" in step) return (await labelled(step.fill[0])).fill(step.fill[1], wait);
  if ("select" in step) return (await labelled(step.select[0])).selectOption(step.select[1], wait);
  if ("check" in step) return tick(page, step.check, true);
  if ("uncheck" in step) return tick(page, step.uncheck, false);
  if ("key" in step) return page.keyboard.press(step.key);
  if ("scroll" in step) return page.mouse.wheel(0, step.scroll);
  if ("back" in step) return page.goBack();
  return page.reload();
}

/** Ticks or unticks the box or choice with this name, by its label where it sits in one, as sites often
 *  draw their own box over the real one. */
async function tick(page, name, on) {
  const named = (exact) => page.getByRole("checkbox", { name, exact }).or(page.getByRole("radio", { name, exact }));
  const box = await visible(named, name, "tick box or choice");
  if ((await box.isChecked()) === on) return;
  const label = box.locator("xpath=ancestor::label[1]");
  await ((await label.count()) ? label : box).click({ timeout: STEP_TIMEOUT_MS });
  if ((await box.isChecked()) !== on) throw new Error(`"${name}" was clicked but didn't ${on ? "tick" : "untick"}`);
}

async function walk(shot, stepsText) {
  const config = readConfig(readFileSync(CONFIG_PATH, "utf8"));
  const steps = readSteps(stepsText);
  // The project's own Playwright, so the kit adds no dependency.
  const { chromium } = createRequire(join(process.cwd(), "package.json"))("@playwright/test");
  const browser = await openBrowser(chromium, config);
  const page = await browser.newPage({ viewport: { width: config.width, height: VIEW_HEIGHT } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(`page error: ${error.message}`));
  page.on("console", (message) => message.type() === "error" && errors.push(`console error: ${message.text()}`));
  try {
    await page.goto(`http://localhost:${config.port}${config.startPath}`);
    await drawn(page);
    for (const step of steps) {
      await play(page, step);
      await page.waitForTimeout(SETTLE_MS);
    }
  } catch (error) {
    console.log(`STEP FAILED: ${error.message.split("\n")[0]}`);
  }
  await drawn(page).catch((error) => errors.push(`the page moved on while it was drawing: ${error.message.split("\n")[0]}`));
  await page.screenshot({ path: shot, fullPage: true });
  console.log(`ADDRESS: ${new URL(page.url()).pathname}`);
  console.log(`--- TEXT ---\n${(await page.innerText("body")).slice(0, TEXT_LIMIT)}`);
  const controls = await page.$$eval("button, a, [role=tab], [role=checkbox], input, select", (elements, limit) =>
    elements.map((element) => {
      const written = element.matches("input, select") ? element.labels?.[0]?.innerText : element.innerText;
      const label = (element.getAttribute("aria-label") || written || element.getAttribute("placeholder") || "").trim();
      const kind = element.matches("input[type=checkbox], [role=checkbox]") ? "tick box" : element.matches("input[type=radio]") ? "choice" : element.tagName.toLowerCase();
      return label ? `${kind}: ${label.slice(0, limit)}` : "";
    }).filter(Boolean), LABEL_LIMIT);
  console.log(`--- CONTROLS ---\n${[...new Set(controls)].slice(0, CONTROLS_LIMIT).join("\n")}`);
  console.log(`--- ERRORS ---\n${errors.length ? errors.slice(0, ERRORS_LIMIT).join("\n") : "none"}`);
  await browser.close();
}

const ranDirectly = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (ranDirectly) {
  const [shot, stepsText = "[]"] = process.argv.slice(2);
  if (!shot) {
    console.error("usage: node scripts/qa-walk.mjs <shot.png> '<json steps>'");
    process.exit(1);
  }
  try {
    await walk(shot, stepsText);
  } catch (error) {
    console.error(`REFUSED: ${error.message}`);
    process.exit(1);
  }
}
