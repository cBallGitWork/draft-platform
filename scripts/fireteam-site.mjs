#!/usr/bin/env node
// Fireteam's site (Forge kit; /fireteam): the project's own site on this machine, one browser with a window
// per player, and a small local port the players and the runner use through fireteam.mjs.
// The project's half is <home>/site.mjs, which exports:
//   start({ root, from })   starts the site, from a saved start when given, and returns
//     site                  its address, on this machine only
//     inbox(email)          the emails sent to that address: [{ subject, text, at }]
//     commands              { name: async (args) => value }, the runner's own (save, play a round, read data)
//     checks                [{ name, run: async () => ({ ok, saw }) }], the kit check: is the SET-UP right?
//     record(people)        what the site has saved for each person, by name: what jobs are checked against
//     jobs                  [{ id, stage, who, goal, done: (before, now, name) => ({ ok, saw }) }]; `done` left
//                           out when nothing saved can show it
//     never                 a pattern of names the random presser must leave alone
// Run from the project: node scripts/fireteam-site.mjs [--from <saved start>]   (FIRETEAM_HOME: its folder)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { addLine, changes, CHECKER, homeOf, judged, likeliest, loadTeam, outcome, readFinding, readLines, readSteps, runFolder, tally, VERDICTS } from "./fireteam-parts.mjs";

const LOCAL = new Set(["localhost", "127.0.0.1"]);
const VIEW = { width: 1440, height: 900 };
/** A player marked `"phone": true` in team.json plays on one: this size, by touch. */
const PHONE = { width: 390, height: 844 };
/** How long a step looks for what it names, and then may take. */
const FIND_MS = 6000;
const ACT = { timeout: 5000 };
/** A page is ready once it has been still this long, or after the longest wait. */
const STILL_MS = 200;
const READY_MS = 3000;
const TURN_MS = 100_000;
const LONGEST_WAIT_SECONDS = 60;
const TEXT_LIMIT = 7000;
const ROWS_SHOWN = 25;
const CONTROLS_SHOWN = 160;
const LEAVE_ALONE = /sign out|delete|leave|erase|close (my|your) account|change email|feedback/i;
const ODD_WORDS = ["0", "-5", "999999", "   ", "Ødegaard 😀", "<b>x</b>", "a".repeat(300), "12.5", "31/02/2027"];

const home = homeOf(), root = process.cwd(), run = runFolder(home), team = loadTeam(home);
const fromAt = process.argv.indexOf("--from");
refuseCommittedRun();
const own = await import(pathToFileURL(join(home, "site.mjs")).href);
const project = await own.start({ root, from: fromAt > 0 ? process.argv[fromAt + 1] : null });
if (!LOCAL.has(new URL(project.site).hostname)) throw new Error(`${project.site} isn't on this machine: Fireteam only plays on a throwaway copy`);
const { chromium } = createRequire(join(root, "package.json"))("@playwright/test");
const browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());

/** A run holds diaries and made-up sign-ins: it must never be committed by accident. */
function refuseCommittedRun() {
  const git = (...args) => { try { execFileSync("git", ["-C", home, ...args], { stdio: "ignore" }); return true; } catch { return false; } };
  if (git("rev-parse", "--is-inside-work-tree") && !git("check-ignore", "-q", run)) throw new Error(`git would commit ${run}: add it to .gitignore first`);
}

const files = { log: join(run, "log.jsonl"), findings: join(run, "findings.jsonl"), verdicts: join(run, "verdicts.jsonl"), jobs: join(run, "jobs.jsonl"), stage: join(run, "stage.json") };
const now = () => new Date().toISOString();
const windows = new Map(), links = new Set(), chat = [];
let ready = false;

const personOf = (name) => {
  const person = team.people.find((each) => each.name === name);
  if (!person) throw new Error("use your own name");
  return person;
};
async function windowOf(name) {
  if (!windows.has(name)) {
    const { phone = false } = personOf(name);
    const context = await browser.newContext({ viewport: phone ? PHONE : VIEW, isMobile: phone, hasTouch: phone, baseURL: project.site, timezoneId: "Europe/London", locale: "en-GB" });
    const page = await context.newPage();
    const window = { page, errors: [], seen: null };
    page.on("pageerror", (error) => window.errors.push(`page error: ${error.message}`));
    page.on("console", (message) => message.type() === "error" && window.errors.push(`console error: ${message.text()} ${message.location().url}`.trim()));
    windows.set(name, window);
    await page.goto("/");
  }
  return windows.get(name);
}

/** Waits for the page to stop changing: a fixed pause is too long for most presses and too short for a save. */
async function still(page) {
  await page.evaluate(([quiet, longest]) => new Promise((done) => {
    let timer = setTimeout(finish, quiet);
    const end = setTimeout(finish, longest);
    const watch = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(finish, quiet); });
    watch.observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
    function finish() { clearTimeout(timer); clearTimeout(end); watch.disconnect(); done(); }
  }), [STILL_MS, READY_MS]).catch(() => page.waitForLoadState("domcontentloaded"));
}

const controlNames = (page) => page.evaluate(() => [...document.querySelectorAll("a,button,input,select,textarea,[role=tab],[role=radio],[role=checkbox]")]
  .filter((each) => each.getClientRects().length > 0)
  .map((each) => (each.getAttribute("aria-label") ?? each.labels?.[0]?.innerText ?? each.innerText ?? "").trim().replace(/\s+/g, " ").slice(0, 60)).filter(Boolean));

/** The visible thing with exactly this name, else the first whose name holds it. */
async function seen(page, find, name) {
  for (const until = Date.now() + FIND_MS; Date.now() < until; await page.waitForTimeout(STILL_MS))
    for (const exact of [true, false]) {
      const all = find(exact);
      for (let i = 0; i < Math.min(await all.count(), 60); i++) if (await all.nth(i).isVisible()) return all.nth(i);
    }
  const like = likeliest(name, await controlNames(page));
  throw new Error(`nothing on the page called "${name}"${like.length ? `; it has: ${like.join(" | ")}` : ""}`);
}
async function tick(page, box, on) {
  if ((await box.isChecked()) === on) return;
  await box.click({ ...ACT, force: true });
  for (let i = 0; i < 20 && (await box.isChecked()) !== on; i++) await page.waitForTimeout(STILL_MS);
  if ((await box.isChecked()) !== on) throw new Error(`pressed it, but it didn't ${on ? "tick" : "untick"}`);
}
/** The smallest visible row holding all the words, and the button or link in it. */
async function inRow(page, words, name) {
  const rows = page.locator("tr, li, [role=row]").filter({ hasText: words });
  for (let i = (await rows.count()) - 1; i >= 0; i--) {
    const button = rows.nth(i).getByRole("button", { name }).or(rows.nth(i).getByRole("link", { name })).first();
    if (await button.isVisible()) return button;
  }
  throw new Error(`no row with "${words}" and a "${name}"`);
}
async function play(page, step, email) {
  const [kind] = Object.keys(step), value = step[kind];
  const text = (name) => seen(page, (exact) => page.getByText(name, { exact }).or(page.getByRole("button", { name, exact })).or(page.getByRole("link", { name, exact })), name);
  const field = (name) => seen(page, (exact) => page.getByLabel(name, { exact }), name);
  switch (kind) {
    case "click": return (await text(value)).click(ACT);
    case "doubleClick": return (await text(value)).dblclick(ACT);
    case "clickRole": return (await seen(page, (exact) => page.getByRole(value[0], { name: value[1], exact }), value[1])).click(ACT);
    case "clickIn": return (await inRow(page, value[0], value[1])).click(ACT);
    case "fill": return (await field(value[0])).fill(value[1], ACT);
    case "select": {
      const list = await field(value[0]);
      const choices = (await list.locator("option").allTextContents()).map((each) => each.trim());
      if (choices.length && !choices.includes(value[1])) throw new Error(`"${value[0]}" has no "${value[1]}"; it has: ${choices.slice(0, 40).join(", ")}`);
      return list.selectOption({ label: value[1] }, ACT);
    }
    case "check": return tick(page, await field(value), true);
    case "uncheck": return tick(page, await field(value), false);
    case "drag": return (await text(value[0])).dragTo(await text(value[1]), ACT);
    case "key": return page.keyboard.press(value);
    case "scroll": return page.mouse.wheel(0, value);
    case "wait": return page.waitForTimeout(Math.min(value, LONGEST_WAIT_SECONDS) * 1000);
    case "back": return page.goBack();
    case "reload": return page.reload();
    case "openLink": {
      // Only this site's own, and only one sent to him or shared in the chat.
      if (!links.has(value) && !(await project.inbox(email)).some((mail) => mail.text?.includes(value))) throw new Error("that link isn't in your inbox or the chat");
      if (new URL(value).origin !== new URL(project.site).origin) throw new Error("that link leaves the site");
      return page.goto(value);
    }
  }
}

async function pageText(page) {
  const text = await page.evaluate((rowsShown) => {
    const copy = document.body.cloneNode(true);
    // A copied radio shares its group's name, so the copy would take the page's own chosen mark.
    for (const radio of copy.querySelectorAll("input[type=radio]")) radio.removeAttribute("name");
    for (const list of copy.querySelectorAll("select")) list.textContent = "";
    for (const rows of copy.querySelectorAll("tbody")) {
      const over = [...rows.children].slice(rowsShown);
      for (const row of over) row.remove();
      if (over.length > 0) rows.insertAdjacentHTML("beforeend", `<tr><td>(${over.length} more rows not printed here)</td></tr>`);
    }
    const holder = document.createElement("div");
    holder.style.cssText = `position:absolute;left:-99999px;width:${innerWidth}px`;
    holder.append(copy); document.documentElement.append(holder);
    const words = copy.innerText; holder.remove();
    return words.replace(/\n\s*\n+/g, "\n");
  }, ROWS_SHOWN);
  return text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT)}\n(the page goes on)` : text;
}
const pageControls = (page) => page.evaluate((most) =>
  [...document.querySelectorAll("a,button,input,select,textarea,[role=tab],[role=radio],[role=checkbox]")]
    .filter((each) => each.getClientRects().length > 0)
    .map((each) => {
      const name = (each.getAttribute("aria-label") ?? each.labels?.[0]?.innerText ?? each.innerText ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
      const value = each.type === "checkbox" || each.type === "radio" ? (each.checked ? "ticked" : "not ticked") : each.tagName === "SELECT" ? each.selectedOptions[0]?.text : each.tagName === "INPUT" ? each.value : null;
      return `${each.getAttribute("role") ?? each.tagName.toLowerCase()}: ${name}${value === null ? "" : ` = ${value}`}${each.disabled ? " (off)" : ""}`;
    })
    .filter((line, i, all) => all.indexOf(line) === i).slice(0, most).join("\n"), CONTROLS_SHOWN);

async function look(page, shot) {
  await still(page);
  if (shot) { mkdirSync(dirname(shot), { recursive: true }); await page.screenshot({ path: shot, fullPage: false }); }
  return { address: new URL(page.url()).pathname, text: await pageText(page), controls: await pageControls(page) };
}

const shotPath = (name, title) => (title ? join(run, "shots", name, `${title.replace(/[^\w-]/g, "-")}.png`) : undefined);
const stageNow = () => (existsSync(files.stage) ? JSON.parse(readFileSync(files.stage, "utf8")) : null);
const jobsOf = (name) => project.jobs.filter((job) => job.stage === stageNow()?.stage && (!job.who || job.who.includes(name)));

const actions = {
  /** A player's hands and eyes. `by` is the checker when it is his window someone else is using. */
  async walk({ who, by = who, steps: given = [], title }) {
    const { email, runner } = personOf(who);
    if (!ready && !runner && by !== CHECKER) throw new Error("the kit check hasn't passed: the runner runs `ready` first");
    const steps = readSteps(given), window = await windowOf(who), { page } = window;
    window.errors.length = 0;
    let failed = null, waiting = null;
    for (const [i, step] of steps.entries()) {
      try {
        if ("waitFor" in step) {
          // Waiting for a turn isn't a fault: it is counted apart from a step that failed.
          const came = await page.getByText(step.waitFor).first().waitFor({ state: "visible", timeout: TURN_MS }).then(() => true, () => false);
          if (!came) { waiting = `NOT YET: "${step.waitFor}" hasn't come up in ${TURN_MS / 1000} seconds. Ask again.`; break; }
        } else if (!("full" in step)) await play(page, step, email);
        await still(page);
      } catch (error) {
        const blocked = /<[^>]+>.*intercepts pointer events/.exec(error.message)?.[0];
        failed = `STEP ${i + 1} FAILED ${JSON.stringify(step)}: ${error.message.split("\n")[0]}${blocked ? ` (something is over it: ${blocked.slice(0, 140)})` : ""}`;
        break;
      }
    }
    const shot = shotPath(by, title), view = await look(page, shot), last = window.seen;
    const same = last?.address === view.address && last.by === by && !steps.some((step) => "full" in step);
    window.seen = { ...view, by };
    addLine(files.log, { at: now(), who: by, seat: who, title, steps: steps.map((step) => ("openLink" in step ? { openLink: "a link" } : step)), failed, waiting, path: view.address, errors: window.errors });
    const text = same ? changes(last.text, view.text) : null, controls = same ? changes(last.controls, view.controls) : null;
    return { address: view.address, failed, waiting, errors: window.errors.slice(0, 10), shot,
      text: text === null ? view.text : text, textWhole: text === null, controls: controls === null ? view.controls : controls, controlsWhole: controls === null };
  },
  async inbox({ who }) { return (await project.inbox(personOf(who).email)).slice(-8); },
  async chat({ who, say }) {
    personOf(who);
    if (say) { chat.push({ who, say }); for (const link of say.match(/http:\/\/[^\s"<>]+/g) ?? []) if (link.startsWith(project.site)) links.add(link); }
    return chat.slice(-30);
  },
  /** His jobs this stage, as goals: never how it is checked. */
  async jobs({ who }) { personOf(who); return jobsOf(who).map(({ id, goal }) => ({ id, goal })); },
  async job({ who, id, said, why }) {
    if (!jobsOf(who).some((job) => job.id === id)) throw new Error(`you have no job "${id}" now`);
    if (!["done", "gave-up"].includes(said)) throw new Error("say done or gave-up");
    addLine(files.jobs, { at: now(), who, stage: stageNow().stage, id, said, why }); return "Noted.";
  },
  async find({ who, finding }) {
    personOf(who);
    const id = `F${readLines(files.findings).length + 1}`;
    addLine(files.findings, { id, at: now(), who, stage: stageNow()?.stage ?? null, ...readFinding(finding) }); return id;
  },

  // The checker's.
  async findings() { return judged(readLines(files.findings), readLines(files.verdicts)); },
  async judge({ id, verdict, why, same }) {
    if (!(verdict in VERDICTS)) throw new Error(`a verdict is one of ${Object.keys(VERDICTS).join(", ")}`);
    if (!why) throw new Error("say what you did and what you saw");
    const ids = readLines(files.findings).map((each) => each.id);
    if (!ids.includes(id) || (same && !ids.includes(same))) throw new Error("no such finding");
    addLine(files.verdicts, { at: now(), id, verdict, why, same: same ?? null }); return "Noted.";
  },

  // The runner's.
  async ready() {
    const checks = [];
    for (const { name, run: check } of project.checks) checks.push({ name, ...(await check().catch((error) => ({ ok: false, saw: error.message.split("\n")[0] }))) });
    ready = checks.every(({ ok }) => ok);
    return { ready, checks };
  },
  /** Opens a stage: jobs are checked against what is saved from here on. */
  async stage({ stage }) {
    if (!project.jobs.some((job) => job.stage === stage)) throw new Error(`no jobs for stage "${stage}"`);
    mkdirSync(run, { recursive: true });
    writeFileSync(files.stage, JSON.stringify({ stage, at: now(), before: await project.record(team.people) })); return `${stage} is open`;
  },
  async score() {
    const open = stageNow();
    if (!open) throw new Error("open a stage first");
    const saved = await project.record(team.people), said = readLines(files.jobs).filter((each) => each.stage === open.stage);
    const jobs = project.jobs.filter((job) => job.stage === open.stage).flatMap((job) => team.people.filter((person) => !person.runner && !person.random && (!job.who || job.who.includes(person.name))).map(({ name }) => {
      const word = said.filter((each) => each.who === name && each.id === job.id).at(-1);
      const check = job.done ? job.done(open.before[name], saved[name], name) : { ok: null, saw: null };
      return { job: job.id, who: name, result: outcome(word?.said ?? null, check.ok), saw: check.saw, why: word?.why };
    }));
    const calls = readLines(files.log).filter((each) => each.at >= open.at && each.who !== CHECKER);
    const use = Object.fromEntries(team.people.filter(({ runner }) => !runner).map(({ name }) => { const his = calls.filter((each) => each.who === name); return [name, { calls: his.length, failed: his.filter((each) => each.failed).length, waited: his.filter((each) => each.waiting).length, pages: new Set(his.map((each) => each.path)).size }]; }));
    return { stage: open.stage, jobs, use, findings: tally(await actions.findings()) };
  },
  async command({ name, args }) {
    if (!(name in project.commands)) throw new Error(`no such command; it has: ${Object.keys(project.commands).join(", ")}`);
    return (await project.commands[name](args)) ?? "done";
  },
  /** The random presser: `count` things one after another, the same ones again for the same seed on the same
   *  pages. Not an AI. He finds what nobody would think to try. */
  async random({ who, count = 20, seed = 1 }) {
    personOf(who);
    const { page, errors } = await windowOf(who);
    let state = seed >>> 0;
    const draw = (n) => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return Math.floor((state / 2 ** 32) * n); };
    const avoid = (name) => LEAVE_ALONE.test(name) || project.never?.test(name);
    const done = [], trouble = [];
    for (let i = 0; i < count; i++) {
      errors.length = 0;
      const all = page.locator("a[href], button, input, select, textarea, [role=tab], [role=radio], [role=checkbox]");
      const open = (await all.evaluateAll((nodes) => nodes.map((node, at) => ({ at, name: (node.getAttribute("aria-label") ?? node.labels?.[0]?.innerText ?? node.innerText ?? "").trim().replace(/\s+/g, " ").slice(0, 60),
        tag: node.tagName.toLowerCase(), type: node.type, href: node.href, off: node.disabled === true, drawn: node.getClientRects().length > 0, menu: node.closest("header, nav") !== null }))))
        .filter((each) => each.drawn && !each.off && !avoid(each.name) && (!each.href || each.href.startsWith(project.site)));
      const where = new URL(page.url()).pathname;
      if (open.length === 0) { trouble.push({ step: i + 1, where, said: ["nothing to press"] }); await page.goto("/"); continue; }
      // A kind first, then one of it, so a hundred "Show <player>" buttons count once; the menu one time in four.
      const onPage = open.filter(({ menu }) => !menu), from = onPage.length > 0 && draw(4) > 0 ? onPage : open;
      const kinds = [...Map.groupBy(from, ({ tag, name }) => `${tag} ${name.split(" ")[0]}`).values()], kind = kinds[draw(kinds.length)];
      const pick = kind[draw(kind.length)], target = all.nth(pick.at), roll = draw(12), quick = { timeout: 2000 };
      let what = `${pick.tag} "${pick.name}"`;
      try {
        if (roll === 0) { what = "back"; await page.goBack(quick); }
        else if (roll === 1) { what = "reload"; await page.reload(); }
        else if (pick.tag === "select") { const at = draw(await target.locator("option").count()); what += ` option ${at}`; await target.selectOption({ index: at }, quick); }
        else if (pick.tag === "textarea" || (pick.tag === "input" && !["checkbox", "radio", "button", "submit"].includes(pick.type))) { const word = ODD_WORDS[draw(ODD_WORDS.length)]; what += ` typed "${word.slice(0, 20)}"`; await target.fill(word, quick); }
        else if (roll === 2) { what = `double ${what}`; await target.dblclick(quick); }
        else await target.click({ ...quick, force: ["checkbox", "radio"].includes(pick.type) });
      } catch (error) { what += ` (couldn't: ${error.message.split("\n")[0].slice(0, 60)})`; }
      await still(page);
      if (!page.url().startsWith(project.site)) await page.goto("/");
      done.push(`${where}: ${what}`);
      const body = (await page.locator("body").innerText().catch(() => "")).trim();
      const said = [...errors, ...(body.length < 40 ? ["the page went blank"] : []), ...(/something went wrong|isn't loading|couldn't load/i.exec(body) ?? [])];
      if (said.length > 0) { trouble.push({ step: i + 1, where, what, said: said.slice(0, 4) }); await look(page, shotPath(who, `seed${seed}-${i + 1}`)); }
    }
    addLine(files.log, { at: now(), who, seat: who, title: "random", seed, steps: [], done, trouble, path: new URL(page.url()).pathname });
    return { seed, done, trouble };
  },
  async stop() { setTimeout(async () => { await browser.close().catch(() => {}); process.exit(0); }, 200); return "stopping"; },
};

createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => (body += chunk)).on("end", async () => {
    const answer = (status, value) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(value)); };
    try {
      const name = basename(request.url);
      if (request.method !== "POST" || !Object.hasOwn(actions, name)) return answer(404, { error: "no such action" });
      answer(200, await actions[name](JSON.parse(body || "{}")));
    } catch (error) { answer(500, { error: error.message }); }
  });
}).listen(team.ports.control, "127.0.0.1", () => console.log(`UP ${project.site}`));
