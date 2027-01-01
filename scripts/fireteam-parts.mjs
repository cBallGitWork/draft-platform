// Fireteam's shared parts (Forge kit; /fireteam): where a project's Fireteam lives, the steps a player may
// take, what changed on a page since he last looked, and how jobs and findings add up. Nothing here opens
// a browser or a port, so it is all tested in Forge.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

/** A project's own half: team.json (the people, the ports) and site.mjs (its site, jobs and kit checks). */
const DEFAULT_HOME = ".studio/fireteam";
const HOME_ENV = "FIRETEAM_HOME";
const DEFAULT_PORTS = { control: 5710, live: 5712 };
/** The seat that replays findings. It may use any player's window, and its steps never count as his. */
export const CHECKER = "checker";

/** Every kind of step; each step names one. None goes to an address: a player gets about by pressing things. */
export const STEP_KINDS = ["click", "doubleClick", "clickRole", "clickIn", "fill", "select", "check", "uncheck", "drag",
  "key", "scroll", "wait", "waitFor", "back", "reload", "openLink", "full"];
/** What a finding can turn out to be. Only the first is a fault to fix; taste goes to a person. */
export const VERDICTS = { site: "the site's fault", kit: "our set-up or tool", intended: "meant to be like that", taste: "a matter of taste", "wont-repeat": "couldn't be made to happen again" };
const KINDS = ["broken", "confusing", "missing", "dull"];
/** More than this share of a page changed, and it is shown whole. */
const WHOLE_PAGE_SHARE = 0.5;
const CONTEXT_LINES = 2;
/** A longer page is shown whole rather than compared line by line. */
const COMPARE_LIMIT = 1500;

export function homeOf(env = process.env) {
  return resolve(env[HOME_ENV] || DEFAULT_HOME);
}

/** The people and ports, or why they can't be used. */
export function readTeam(text) {
  const team = JSON.parse(text);
  if (!Array.isArray(team.people) || team.people.length === 0) throw new Error('team.json: "people" must list at least one person');
  const names = new Set();
  for (const person of team.people) {
    if (!/^[a-z]+$/.test(person.name ?? "")) throw new Error(`team.json: a name is lower-case letters only; got ${JSON.stringify(person.name)}`);
    if (person.name === CHECKER || names.has(person.name)) throw new Error(`team.json: "${person.name}" is taken`);
    names.add(person.name);
    if (!person.email || !person.brief) throw new Error(`team.json: ${person.name} needs an email and a brief`);
  }
  return { league: "Fireteam", ...team, ports: { ...DEFAULT_PORTS, ...team.ports } };
}
export const loadTeam = (home) => readTeam(readFileSync(join(home, "team.json"), "utf8"));
/** Where a run's diaries, log, pictures and findings go. Never committed: see the skill. */
export const runFolder = (home) => join(home, "run");

export function addLine(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, `${JSON.stringify(value)}\n`);
}
/** A file of one JSON value a line. A half-written last line is left out. */
export function readLines(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8").split("\n").filter(Boolean).flatMap((line) => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
}

/** The steps, checked. */
export function readSteps(text) {
  const steps = typeof text === "string" ? JSON.parse(text) : text;
  if (!Array.isArray(steps)) throw new Error("the steps must be a JSON list");
  for (const step of steps) {
    const kinds = step && typeof step === "object" ? Object.keys(step) : [];
    if (kinds.length !== 1 || !STEP_KINDS.includes(kinds[0])) throw new Error(`a step is one of ${STEP_KINDS.join(", ")}; got ${JSON.stringify(step)}`);
  }
  return steps;
}

/** Each line of `now`, and each line gone from `before`, in page order: " " kept, "+" new, "-" gone. */
function compared(before, now) {
  const width = now.length + 1;
  const longest = new Uint16Array((before.length + 1) * width);
  for (let i = before.length - 1; i >= 0; i--)
    for (let j = now.length - 1; j >= 0; j--)
      longest[i * width + j] = before[i] === now[j] ? longest[(i + 1) * width + j + 1] + 1 : Math.max(longest[(i + 1) * width + j], longest[i * width + j + 1]);
  const lines = [];
  let i = 0, j = 0;
  while (i < before.length || j < now.length) {
    if (i < before.length && j < now.length && before[i] === now[j]) { lines.push([" ", now[j]]); i++; j++; }
    else if (i < before.length && (j === now.length || longest[(i + 1) * width + j] >= longest[i * width + j + 1])) lines.push(["-", before[i++]]);
    else lines.push(["+", now[j++]]);
  }
  return lines;
}

/**
 * What changed on a page since the same person last saw it, with the lines around each change; null when it
 * should be shown whole (a new page, or too much of it changed); "" when nothing did.
 */
export function changes(before, now) {
  if (before === null || before === undefined) return null;
  const was = before.split("\n"), is = now.split("\n");
  if (was.length > COMPARE_LIMIT || is.length > COMPARE_LIMIT) return null;
  const lines = compared(was, is);
  const changed = lines.filter(([mark]) => mark !== " ").length;
  if (changed === 0) return "";
  if (changed > WHOLE_PAGE_SHARE * (was.length + is.length)) return null;
  const near = lines.map((_, at) => lines.slice(Math.max(0, at - CONTEXT_LINES), at + CONTEXT_LINES + 1).some(([mark]) => mark !== " "));
  const shown = [];
  lines.forEach(([mark, line], at) => {
    if (near[at]) shown.push(`${mark} ${line}`);
    else if (at > 0 && near[at - 1]) shown.push("…");
  });
  return shown.join("\n");
}

/** The names on the page most like one that wasn't found, so the next try isn't a guess. */
export function likeliest(name, names, count = 5) {
  const words = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter(Boolean);
  const wanted = new Set(words(name));
  return [...new Set(names)]
    .map((each) => ({ each, shared: words(each).filter((word) => wanted.has(word)).length }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared || a.each.length - b.each.length)
    .slice(0, count).map(({ each }) => each);
}

/** A finding as a player reports it, checked. */
export function readFinding(text) {
  const finding = JSON.parse(text);
  for (const key of ["what", "expected", "where"]) if (!finding[key]) throw new Error(`a finding needs "${key}"`);
  if (!KINDS.includes(finding.kind)) throw new Error(`a finding's "kind" is one of ${KINDS.join(", ")}`);
  if (finding.kind === "broken" && !(Array.isArray(finding.steps) && finding.steps.length > 0)) throw new Error('a broken thing needs "steps": what to press to see it again');
  const { kind, what, expected, where, steps, picture } = finding;
  return { kind, what, expected, where, steps, picture };
}

/** Each finding with the checker's latest verdict on it, or none yet. */
export function judged(findings, verdicts) {
  const latest = new Map(verdicts.map((each) => [each.id, each]));
  return findings.map((finding) => ({ ...finding, verdict: latest.get(finding.id)?.verdict ?? null, why: latest.get(finding.id)?.why ?? null, same: latest.get(finding.id)?.same ?? null }));
}

/**
 * How one job went: what the player said, beside what the site saved.
 * `said` is done, gave-up or null; `saved` is true, false, or null when nothing saved can show it.
 */
export function outcome(said, saved) {
  if (saved === true) return said === "gave-up" ? "done, but he thought it hadn't worked" : "done";
  if (said === "gave-up") return "gave up";
  if (said === "done") return saved === null ? "says done, nothing saved to check" : "says done, but it isn't saved";
  return saved === null ? "no word" : "not done";
}

/** Findings that are the site's fault, and how many were false alarms: what Fireteam itself is judged on. */
export function tally(findings) {
  const own = findings.filter(({ same }) => !same);
  const count = (verdict) => own.filter((each) => each.verdict === verdict).length;
  return { ...Object.fromEntries(Object.keys(VERDICTS).map((verdict) => [verdict, count(verdict)])), unchecked: own.filter(({ verdict }) => !verdict).length, repeats: findings.length - own.length };
}
