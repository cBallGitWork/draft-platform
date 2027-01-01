#!/usr/bin/env node
// Fireteam's diaries as they are written, for the owner to watch (Forge kit; /fireteam): what each player says,
// what he pressed, and what has been found. Reads the run's files and nothing else, on this machine only.
// Run: node scripts/fireteam-live.mjs   (FIRETEAM_HOME names the project's Fireteam folder)
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { homeOf, judged, loadTeam, readLines, runFolder, VERDICTS } from "./fireteam-parts.mjs";

const home = homeOf(), run = runFolder(home), team = loadTeam(home), { live: port } = team.ports;
const people = team.people.filter(({ runner }) => !runner);
const LATEST = 60;
const safe = (text) => String(text ?? "").replace(/[&<>"]/g, (each) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[each]);
const clock = (at) => new Date(at).toLocaleTimeString("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", second: "2-digit" });
const titled = (name) => name[0].toUpperCase() + name.slice(1);
const PAGE_WORDS = { "too-much": "too much on it", right: "about right", "too-little": "not enough on it" };

/** A step in plain words. */
function did(step) {
  const [kind] = Object.keys(step), value = step[kind], [first, second] = Array.isArray(value) ? value : [value];
  const words = { click: `pressed ${first}`, doubleClick: `double-clicked ${first}`, clickRole: `pressed ${second}`, clickIn: `pressed ${second} by ${first}`, fill: `typed "${second}" in ${first}`,
    select: `chose ${second}`, check: `ticked ${first}`, uncheck: `unticked ${first}`, drag: `dragged ${first} to ${second}`, key: `hit ${first}`, back: "went back", reload: "reloaded", openLink: "opened a link" };
  return words[kind];
}
function card({ name, brief }, log) {
  const acts = log.filter(({ who }) => who === name).map((each) => {
    const what = each.title === "random" ? `${each.done.length} random things, trouble ${each.trouble.length}` : each.steps.map(did).filter(Boolean).join(", ") || "looked";
    return { at: each.at, html: `<span class="act">${safe(what)} <i>${safe(each.path)}</i>${each.failed ? " <b>didn't work</b>" : each.waiting ? " <i>waiting</i>" : ""}</span>` };
  });
  const said = readLines(join(run, "diary", `${name}.jsonl`)).map((each) => {
    const shade = each.kind === "page" ? (each.verdict === "right" ? "good" : "bad") : each.mood;
    return { at: each.at, html: `<span class="say ${safe(shade)}">${each.kind === "page" ? `<strong>${safe(each.page)}: ${PAGE_WORDS[each.verdict]}.</strong> ` : ""}${safe(each.text)}</span>` };
  });
  const all = [...acts, ...said].sort((a, b) => (a.at < b.at ? 1 : -1));
  const picture = log.filter((each) => each.who === name && each.title && each.title !== "random").at(-1)?.title;
  return `<section><h2>${safe(titled(name))}<small>${all[0] ? `last seen ${clock(all[0].at)}` : "not started"}</small></h2><p class="who">${safe(brief.split(". ")[0])}</p>`
    + (picture ? `<a href="/shot/${name}/${encodeURIComponent(picture.replace(/[^\w-]/g, "-"))}.png" target="_blank">Latest picture</a>` : "")
    + `<ol>${all.slice(0, LATEST).map((each) => `<li><time>${clock(each.at)}</time>${each.html}</li>`).join("")}</ol></section>`;
}
function found() {
  const findings = judged(readLines(join(run, "findings.jsonl")), readLines(join(run, "verdicts.jsonl"))).filter(({ same }) => !same).reverse();
  if (findings.length === 0) return "";
  return `<table><tr><th>Found</th><th>By</th><th>Checked</th></tr>${findings.map((each) => `<tr><td>${safe(each.what)}</td><td>${safe(titled(each.who))}</td><td>${each.verdict ? safe(VERDICTS[each.verdict]) : "not yet"}</td></tr>`).join("")}</table>`;
}
function cards() {
  const log = readLines(join(run, "log.jsonl"));
  return people.map((person) => card(person, log)).join("") + `<div class="found">${found()}</div>`;
}
const STYLE = `body{margin:0;padding:16px;background:#111214;color:#fff;font:14px/20px "Archivo Narrow","Arial Narrow",sans-serif}h1{margin:0 0 4px;font-size:24px;line-height:30px}label{color:#caced4}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:8px;margin-top:12px}section{background:#1a1b1f}h2{margin:0;padding:8px 12px;background:#2a1f86;font-size:16px;display:flex;justify-content:space-between}
small,.who,time{color:#caced4;font-weight:400;font-size:12px}.who{margin:8px 12px 0}a{color:#6bfdfa;margin:0 12px}ol{list-style:none;margin:8px 0 0;padding:0;max-height:420px;overflow:auto}li{padding:6px 12px;border-top:1px solid #111214;display:flex;gap:8px}
time{flex:none}.act{color:#a1a5ab;overflow-wrap:anywhere}i{font-style:normal;color:#6a6e76}.act b,.bad{color:#ff9b3d}.say{font-size:15px}.good{color:#7ee08a}.found{grid-column:1/-1}table{border-collapse:collapse;background:#1a1b1f}th{background:#2a1f86;text-align:left}th,td{padding:6px 12px;border-top:1px solid #111214}.quiet li:has(.act){display:none}`;
const REFRESH = `const main=document.querySelector("main"),quiet=document.querySelector("input");quiet.onchange=()=>main.classList.toggle("quiet",quiet.checked);
setInterval(async()=>{try{const html=await(await fetch("/cards")).text(),at=[...main.querySelectorAll("ol")].map(l=>l.scrollTop);main.innerHTML=html;[...main.querySelectorAll("ol")].forEach((l,i)=>l.scrollTop=at[i]||0)}catch{}},4000)`;
const page = () => `<!doctype html><html lang="en-GB"><meta charset="utf-8"><title>${safe(team.league)}, live</title><style>${STYLE}</style><h1>${safe(team.league)}, live</h1><label><input type="checkbox"> Only what they say</label><main>${cards()}</main><script>${REFRESH}</script></html>`;

createServer((request, response) => {
  const send = (type, body, status = 200) => { response.writeHead(status, { "content-type": type }); response.end(body); };
  const path = new URL(request.url, "http://localhost").pathname, shot = /^\/shot\/([a-z]+)\/([\w-]+\.png)$/.exec(path);
  if (path === "/") return send("text/html; charset=utf-8", page());
  if (path === "/cards") return send("text/html; charset=utf-8", cards());
  const file = shot && people.some(({ name }) => name === shot[1]) ? join(run, "shots", shot[1], shot[2]) : null;
  return file && existsSync(file) ? send("image/png", readFileSync(file)) : send("text/plain", "Not here", 404);
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
