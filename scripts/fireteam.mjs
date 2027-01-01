#!/usr/bin/env node
// Fireteam's one command (Forge kit; /fireteam). FIRETEAM_HOME names the project's Fireteam folder.
// A player:   node scripts/fireteam.mjs <name> '[{"click":"Home"}]' [picture]   do things, then see what changed
//             node scripts/fireteam.mjs <name> jobs | job <id> done|gave-up "why"
//             node scripts/fireteam.mjs <name> say "a thought" [good|bad] | page "Home" too-much|right|too-little "why"
//             node scripts/fireteam.mjs <name> find '{"kind":"broken","what":"","expected":"","where":"","steps":[""]}'
//             node scripts/fireteam.mjs <name> inbox | chat ["message"]
// The checker: node scripts/fireteam.mjs checker@<name> '<steps>' [picture] | checker findings
//             node scripts/fireteam.mjs checker judge <id> site|kit|intended|taste|wont-repeat "what I saw" [same as id]
// The runner: node scripts/fireteam.mjs run ready | stage <stage> | score | random <name> <seed> [count] | stop | <the project's own> [args…]
import { join } from "node:path";
import { addLine, CHECKER, homeOf, loadTeam, runFolder } from "./fireteam-parts.mjs";

const home = homeOf(), team = loadTeam(home);
const [seat = "", what = "[]", ...rest] = process.argv.slice(2);
const MOODS = ["good", "bad"], PAGE_VERDICTS = ["too-much", "right", "too-little"];
const NOTE_LIMIT = 600;

const stop = (message) => { console.error(message); process.exit(1); };
async function ask(action, body = {}) {
  const answer = await fetch(`http://127.0.0.1:${team.ports.control}/${action}`, { method: "POST", body: JSON.stringify(body) })
    .catch(() => stop("TOOL PROBLEM: the site isn't running"));
  const value = await answer.json();
  if (!answer.ok) stop(`TOOL PROBLEM: ${value.error}`);
  return value;
}
const show = (value) => console.log(typeof value === "string" ? value : JSON.stringify(value, null, 1));

async function walk(who, by, steps, title) {
  let given;
  try { given = JSON.parse(steps); } catch { stop("the steps aren't a proper JSON list"); }
  const page = await ask("walk", { who, by, steps: given, title });
  for (const line of [page.failed, page.waiting]) if (line) console.log(line);
  if (page.errors.length) console.log(`ERRORS\n${page.errors.join("\n")}\n`);
  const part = (name, text, whole) => (whole ? `${name}\n${text}` : text === "" ? `${name}: nothing changed` : `${name}, what changed (+ new, - gone; {"full":true} prints it all)\n${text}`);
  console.log(`ADDRESS ${page.address}\n\n${part("PAGE", page.text, page.textWhole)}\n\n${part("CONTROLS", page.controls, page.controlsWhole)}`);
  if (page.shot) console.log(`\nPICTURE ${page.shot}`);
}

const note = (name, value) => { addLine(join(runFolder(home), "diary", `${name}.jsonl`), { at: new Date().toISOString(), ...value }); console.log("Noted."); };
const player = {
  say: (name, [text, mood]) => (text ? note(name, { text: text.slice(0, NOTE_LIMIT), mood: MOODS.includes(mood) ? mood : "plain" }) : stop("Say something.")),
  page: (name, [page, verdict, why = ""]) => (page && PAGE_VERDICTS.includes(verdict) ? note(name, { kind: "page", page: page.slice(0, 40), verdict, text: why.slice(0, NOTE_LIMIT) }) : stop(`page "Home" ${PAGE_VERDICTS.join("|")} "why"`)),
  jobs: async (who) => { for (const { id, goal } of await ask("jobs", { who })) console.log(`${id}: ${goal}`); },
  job: async (who, [id, said, why]) => show(await ask("job", { who, id, said, why })),
  find: async (who, [finding]) => console.log(`Noted as ${await ask("find", { who, finding })}.`),
  inbox: async (who) => { for (const mail of await ask("inbox", { who })) console.log(`--- ${mail.at}  ${mail.subject}\n${mail.text}\n`); },
  chat: async (who, [say]) => { for (const line of await ask("chat", { who, say })) console.log(`${line.who}: ${line.say}`); },
};
const runner = {
  ready: async () => { const { ready, checks } = await ask("ready"); for (const { name, ok, saw } of checks) console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${saw}`); console.log(ready ? "READY" : "NOT READY: nobody can play yet"); if (!ready) process.exitCode = 1; },
  stage: async ([stage]) => show(await ask("stage", { stage })),
  score: async () => show(await ask("score")),
  random: async ([who, seed = "1", count = "40"]) => show(await ask("random", { who, seed: Number(seed), count: Number(count) })),
  stop: async () => show(await ask("stop")),
};

const [role, at] = seat.split("@");
if (seat === "run") await (Object.hasOwn(runner, what) ? runner[what](rest) : ask("command", { name: what, args: rest }).then(show));
else if (role === CHECKER && at) await walk(at, CHECKER, what, rest[0]);
else if (seat === CHECKER && what === "findings") show(await ask("findings"));
else if (seat === CHECKER && what === "judge") show(await ask("judge", { id: rest[0], verdict: rest[1], why: rest[2], same: rest[3] }));
else if (!team.people.some(({ name }) => name === seat)) stop("Use your own name.");
else if (Object.hasOwn(player, what)) await player[what](seat, rest);
else await walk(seat, seat, what, rest[0]);
