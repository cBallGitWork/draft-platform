#!/usr/bin/env node
// The sightings check (Forge kit; Spark, forge#93). Every find a Spark hunter makes is one line of JSON
// in its run's sightings file, in the fixed shape below, and this fails, one line per problem, on any
// line that strays from it: a missing or blank field, a value outside its list, a field nobody named,
// an ID given twice, anything that looks like a secret, or a find called confirmed with no proof.
// Josh's handover: 45 free-form rows had to be fixed by hand until the shape was enforced, and a code
// read called "confirmed" died on the device, so here only a find proved by running it is confirmed.
// The Arbiter reads only lines that pass. Run from the project: node scripts/sightings.mjs <file.jsonl>
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { looksSecret } from "./spark-secrets.mjs";

/** The hunters, each one lens (forge#93). Kat: access. Linda: rules and data. Kelly: flows. Jun: one screen. Rookie: the site only. */
export const HUNTERS = ["kat", "linda", "kelly", "jun", "rookie"];
/** How the hunter came on it: reading the code, or using the site. */
export const FOUND = ["code", "browser"];
/** Where it shows: a server answer, or a screen. */
export const KINDS = ["server", "screen"];
/** How it was proved. sniper: a Cortana call beside a control call. laser: a scripted browser run. */
export const PROOFS = ["none", "sniper", "laser"];
/** lead until the Arbiter judges it; dead leads are kept, never deleted, so a sample can be rechecked. */
export const STATUSES = ["lead", "confirmed", "dead", "known"];
/** high: scoring, the draft, saved league data or who can see or change what. */
export const SEVERITIES = ["high", "medium", "low"];

const TEXT = ["id", "run", "title", "claim", "expected", "actual"];
const LISTS = ["where", "steps"];
const CHOICES = { hunter: HUNTERS, found: FOUND, kind: KINDS, proof: PROOFS, status: STATUSES, severity: SEVERITIES };
/** Filled only when they apply: what proved it, the control beside a sniper call, the Arbiter's reason, the known issue. */
const WHEN = ["proofRef", "control", "verdict", "known"];
export const FIELDS = [...TEXT, ...LISTS, ...Object.keys(CHOICES), ...WHEN];
const TITLE_LIMIT = 120;
const ISSUE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/;

const blank = (value) => typeof value !== "string" || value.trim() === "";

/** What's wrong with one sighting: none when it's sound. */
export function sightingProblems(s) {
  if (s === null || typeof s !== "object" || Array.isArray(s)) return ["a sighting is one JSON object"];
  const problems = [];
  for (const key of Object.keys(s)) if (!FIELDS.includes(key)) problems.push(`"${key}" isn't a field (the fields are ${FIELDS.join(", ")})`);
  for (const key of TEXT) if (blank(s[key])) problems.push(`"${key}" is empty`);
  for (const key of LISTS) {
    if (!Array.isArray(s[key]) || !s[key].length || s[key].some(blank)) problems.push(`"${key}" is a list of one or more lines, none blank`);
  }
  for (const [key, list] of Object.entries(CHOICES)) if (!list.includes(s[key])) problems.push(`"${key}" is one of ${list.join(", ")}, not ${JSON.stringify(s[key])}`);
  for (const key of WHEN) if (key in s && blank(s[key])) problems.push(`"${key}" is left out when it doesn't apply, never blank`);
  if (typeof s.title === "string" && s.title.length > TITLE_LIMIT) problems.push(`"title" is one line of at most ${TITLE_LIMIT} characters`);
  if (s.proof !== "none" && blank(s.proofRef)) problems.push(`proof "${s.proof}" needs "proofRef": the Cortana log lines, or the browser script`);
  if (s.proof === "sniper" && blank(s.control)) problems.push(`proof "sniper" needs "control": the call beside it that behaves as it should`);
  if (s.status === "confirmed" && s.proof === "none") problems.push(`"confirmed" needs proof by running it; read in code only, it stays a lead`);
  if (s.status !== "lead" && blank(s.verdict)) problems.push(`status "${s.status}" needs the Arbiter's "verdict"`);
  if (s.status === "known" && !ISSUE.test(s.known ?? "")) problems.push(`status "known" needs "known": the issue's full GitHub address`);
  if (looksSecret(JSON.stringify(s))) problems.push("something in it looks like a secret: take it out, and never paste a key into a sighting");
  return problems;
}

/** What's wrong with a sightings file: one line each, with its line number and ID. */
export function fileProblems(text) {
  const problems = [];
  const seen = new Set();
  text.split("\n").forEach((line, index) => {
    if (line.trim() === "") return;
    let sighting;
    try {
      sighting = JSON.parse(line);
    } catch (error) {
      problems.push(`line ${index + 1}: not JSON (${error.message})`);
      return;
    }
    const at = `line ${index + 1}${typeof sighting?.id === "string" ? ` (${sighting.id})` : ""}`;
    for (const problem of sightingProblems(sighting)) problems.push(`${at}: ${problem}`);
    if (typeof sighting?.id === "string") {
      if (seen.has(sighting.id)) problems.push(`${at}: ID given twice`);
      seen.add(sighting.id);
    }
  });
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [file] = process.argv.slice(2);
  if (!file) {
    console.error("use: node scripts/sightings.mjs <sightings.jsonl>");
    process.exitCode = 1;
  } else {
    const problems = fileProblems(readFileSync(file, "utf8"));
    for (const problem of problems) console.log(problem);
    console.log(problems.length ? `${problems.length} problem(s)` : "every sighting is in shape");
    process.exitCode = problems.length ? 1 : 0;
  }
}
