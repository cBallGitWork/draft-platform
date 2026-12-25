// The fresh start on Sportmonks (spec/20 S20.39 to S20.41; #3446): what scripts/fresh-start.mjs
// empties, keeps and refuses, run whole on made-up backups against a deployment held in memory,
// which answers the script's own queries and takes its ZIP as `convex import --replace` does.

import { spawnSync } from "node:child_process";
import { chmodSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, expect, test } from "vitest";
import { SITE_URL_SETTING, TIMED_JOBS_SETTING } from "../../convex/outbound/deploymentSettings.ts";
import { FAILURE_EMAIL_KINDS, FEEDS, lateAfterSetting } from "../../convex/football/feed/feedSchedule";
import { SEEDED_COMPETITIONS } from "../../convex/football/feed/sportmonks";
import { DAY_MS } from "../../convex/shared/time.ts";
import { COMPETITIONS, EMPTIED, EMPTIED_ON_LIVE, FEEDS_KEPT, KEPT, KEPT_IN_PART, emptiedOn, freshStart, withoutRule } from "../../scripts/fresh-start.mjs";
import { LIVE_SITE_URL } from "../../scripts/live-site.mjs";
import { zip } from "../../scripts/qa-pack.mjs";
import { LIVE, STAGING, schemaJson } from "../../scripts/release.mjs";
import { REPO_ROOT } from "../support/scripts/repoRoot.mjs";
import { scratchDir } from "../support/scripts/scratchDir.mjs";

const NAME = "made-up-otter-123";
const STAGING_SITE = "https://staging.example.com";
const NOW = Date.parse("2026-12-22T15:00:00Z");
const DOCUMENTS = "/documents.jsonl";
const PART_TABLES = Object.keys(KEPT_IN_PART);
const schemaTables = JSON.parse(await schemaJson(join(REPO_ROOT, "convex/schema.ts"))).tables;
const TABLES = schemaTables.map(({ tableName }) => tableName);
const AsyncFunction = (async () => {}).constructor;

let dir;
beforeEach(() => {
  dir = scratchDir("fresh-start-test-");
});

/** One made-up row in every table, and the ones the rules split, a secret-looking body in one. */
function filled() {
  const held = Object.fromEntries(TABLES.map((table) => [table, [{ _id: `${table}-1`, _creationTime: 1.5 }]]));
  held.letters = [
    { _id: "letter-site", subject: "café", body: "PRIVATE" },
    { _id: "letter-league", leagueId: "leagues-1", subject: "Waivers" },
  ];
  held.platformSettings = ["playerKey", "clubKey", "matchKey", ...FEEDS.map(lateAfterSetting), "scoutsPerTeam", "showPlayerPhotos"].map((name) => ({ _id: name, name }));
  held.feedStatuses = FEEDS.map((feed) => ({ _id: feed, feed }));
  held.feedFailureEmails = FAILURE_EMAIL_KINDS.map((feed) => ({ _id: feed, feed }));
  return held;
}

const lines = (rows) => rows.map((row) => `${JSON.stringify(row)}\n`).join("");

/** `held` as `npx convex export` leaves it, made `at`. */
function backupOf(held, at = NOW) {
  const path = join(dir, `backup-${Math.random()}.zip`);
  const parts = Object.entries(held).flatMap(([table, rows]) => [[table + DOCUMENTS, lines(rows)], ...(rows.length > 0 ? [[`${table}/generated_schema.jsonl`, '"uniform"\n']] : [])]);
  writeFileSync(path, zip({ "README.md": "", [`_tables${DOCUMENTS}`]: '{"name":"clubs","id":10001}\n', ...Object.fromEntries(parts) }));
  utimesSync(path, at / 1000, at / 1000);
  return path;
}

const unzipped = (path, part) => spawnSync("unzip", ["-p", path, part], { encoding: "utf8" }).stdout;

/** A deployment holding `held`, serving `site`, and what was asked of it. */
function deployment(held, { site = STAGING_SITE, timedJobs = "" } = {}) {
  const env = { CONVEX_CLOUD_URL: `https://${NAME}.convex.cloud`, [SITE_URL_SETTING]: site, [TIMED_JOBS_SETTING]: timedJobs };
  const calls = [];
  const imports = [];
  const pages = (rows) => ({
    take: async (n) => rows.slice(0, n),
    // A row a page, so a read that stops at its first page is caught.
    paginate: async ({ cursor }) => ({ page: rows.slice(cursor ?? 0, (cursor ?? 0) + 1), isDone: (cursor ?? 0) + 1 >= rows.length, continueCursor: (cursor ?? 0) + 1 }),
  });
  /** The queries are worked ahead of the script's (synchronous) reads: here they are awaited. */
  const convex = async (args) => {
    calls.push(args);
    if (args[0] === "run") {
      const db = { query: (table) => pages(held[table] ?? []) };
      return JSON.stringify(await new AsyncFunction("ctx", "process", args[2])({ db }, { env }));
    }
    if (args[0] === "data") return `${Object.keys(held).join("\n")}\n`;
    const file = args.find((arg) => arg.endsWith(".zip"));
    const parts = spawnSync("unzip", ["-Z1", file], { encoding: "utf8" }).stdout.split("\n").filter((part) => part.endsWith(DOCUMENTS));
    const taken = Object.fromEntries(parts.map((part) => [part.slice(0, -DOCUMENTS.length), unzipped(file, part)]));
    imports.push(taken);
    for (const [table, text] of Object.entries(taken)) held[table] = text.split("\n").filter(Boolean).map((line) => JSON.parse(line));
    return "";
  };
  return { held, convex, calls, imports };
}

/** The script run on `server`, its name typed as asked unless `typed` says otherwise. */
async function ran(server, options, typed = NAME) {
  const said = [];
  const asked = [];
  const ask = async (question) => {
    asked.push(question);
    return typed;
  };
  const ok = await freshStart({ site: STAGING, now: NOW, convex: server.convex, ask, print: (line) => said.push(line), ...options }).catch((error) => {
    said.push(error.message);
    return false;
  });
  return { ok, said: said.join("\n"), asked };
}

const onLive = { site: LIVE_SITE_URL };

test("S20.39: every table in the schema has one rule, so a new one can't be left out", () => {
  expect(withoutRule(TABLES)).toEqual([]);
  const ruled = [...EMPTIED, ...EMPTIED_ON_LIVE, ...KEPT, ...PART_TABLES];
  expect(ruled.filter((table, at) => ruled.indexOf(table) !== at)).toEqual([]);
});

test("S20.39: no table kept on staging holds a player, club or match key, which the fresh start leaves on FPL's codes", () => {
  const emptied = new Set(emptiedOn(STAGING));
  const keyed = schemaTables.filter(({ documentType }) => /"(playerCode|clubCode|fixtureCode)s?"/.test(JSON.stringify(documentType)));
  expect(keyed.length).toBeGreaterThan(20);
  expect(keyed.map(({ tableName }) => tableName).filter((table) => !emptied.has(table))).toEqual([]);
});

test("S20.39: emptying staging empties its football tables, keeps its leagues and people, and takes only settings and letters in part", async () => {
  const before = filled();
  const server = deployment(filled());
  const { ok, said } = await ran(server, { command: "empty", backup: backupOf(before) });
  expect(said).toContain(`STAGING: deployment ${NAME}, serving ${STAGING_SITE}`);
  expect(ok).toBe(true);
  for (const table of EMPTIED.filter((name) => TABLES.includes(name))) expect(server.held[table], table).toEqual([]);
  for (const table of [...KEPT, ...EMPTIED_ON_LIVE]) expect(server.held[table], table).toEqual(before[table]);
  expect(server.held.letters).toEqual([before.letters[0]]);
  expect(server.held.platformSettings.map(({ name }) => name)).toEqual([...FEEDS_KEPT.map(lateAfterSetting), "scoutsPerTeam", "showPlayerPhotos"]);
  // One import, so nobody reads a half-empty site, and it names no kept table at all.
  expect(server.imports).toHaveLength(1);
  expect(Object.keys(server.imports[0]).filter((table) => KEPT.includes(table) || EMPTIED_ON_LIVE.includes(table))).toEqual([]);
  expect((await ran(server, { command: "check-empty" })).ok).toBe(true);
});

test("S20.41: emptying live takes its leagues too, on the production deployment, every call of it", async () => {
  const before = filled();
  const server = deployment(filled(), onLive);
  expect((await ran(server, { command: "empty", site: LIVE, backup: backupOf(before) })).ok).toBe(true);
  for (const table of EMPTIED_ON_LIVE) expect(server.held[table], table).toEqual([]);
  for (const table of KEPT) expect(server.held[table], table).toEqual(before[table]);
  expect(server.calls.every((args) => args.includes("--prod"))).toBe(true);
  expect((await ran(server, { command: "check-empty", site: LIVE })).ok).toBe(true);
});

test("S20.39: only Sportmonks' feeds outlast the move, so no saved row names one that goes", () => {
  expect(FEEDS_KEPT).toEqual(FEEDS.filter((feed) => feed.startsWith("sportmonks")));
  expect(EMPTIED).toEqual(expect.arrayContaining(["feedStatuses", "feedFailureEmails"]));
});

test("a table with no rule stops it before anything is asked or changed", async () => {
  const held = { ...filled(), newThings: [] };
  const server = deployment(held);
  const { ok, said, asked } = await ran(server, { command: "empty", backup: backupOf(held) });
  expect(ok).toBe(false);
  expect(said).toContain("no rule for newThings");
  expect(asked).toEqual([]);
  expect(server.imports).toEqual([]);
  expect((await ran(server, { command: "check-empty" })).said).toContain("no rule for newThings");
});

test("a table a later change has dropped isn't made again", async () => {
  const held = filled();
  delete held.sportmonksClubs;
  const server = deployment(held);
  await ran(server, { command: "empty", backup: backupOf(held) });
  expect(server.held).not.toHaveProperty("sportmonksClubs");
});

const HOUR = DAY_MS / 24;
test.each([
  ["no backup is named", {}, () => undefined, /--backup/],
  ["the backup is yesterday's", onLive, (held) => backupOf(held, NOW - DAY_MS), /wasn't made today/],
  ["the backup is from before midnight in London", onLive, (held) => backupOf(held, NOW - 15.5 * HOUR), /wasn't made today/],
  ["the backup holds nothing", onLive, () => backupOf({}), /holds no tables/],
  ["the backup is another deployment's", onLive, (held) => backupOf({ ...held, users: [{ _id: "someone-else" }] }), /users aren't the deployment's/],
  ["a letter has come since the backup", onLive, (held) => backupOf({ ...held, letters: held.letters.slice(1) }), /letters has changed since/],
  ["a setting has changed since the backup", onLive, (held) => backupOf({ ...held, platformSettings: held.platformSettings.map((row) => ({ ...row, value: 1 })) }), /platformSettings has changed/],
  ["the timed jobs are still on", { ...onLive, timedJobs: "on" }, (held) => backupOf(held), /timed jobs are on/],
])("live is refused when %s", async (_why, settings, backup, words) => {
  const server = deployment(filled(), { ...onLive, ...settings });
  const { ok, said, asked } = await ran(server, { command: "empty", site: LIVE, backup: backup(filled()) });
  expect(ok).toBe(false);
  expect(said).toMatch(words);
  expect(asked).toEqual([]);
  expect(server.imports).toEqual([]);
});

test.each([
  ["staging named, live reached", STAGING, onLive, /is the live site's/],
  ["live named, another reached", LIVE, {}, /isn't the live site's/],
  ["a deployment that doesn't say which it is", STAGING, { site: "" }, /no telling which/],
])("%s: refused", async (_what, site, settings, words) => {
  for (const command of ["empty", "check-empty", "copy-dates", "competitions"]) {
    const server = deployment(filled(), settings);
    const { ok, said } = await ran(server, { command, site, backup: backupOf(filled()), from: backupOf(filled()) });
    expect(ok).toBe(false);
    expect(said).toMatch(words);
    expect(server.imports).toEqual([]);
  }
});

test.each(["", "yes", STAGING])("typing %j in place of the deployment's name changes nothing", async (typed) => {
  for (const command of ["empty", "copy-dates", "competitions"]) {
    const server = deployment(filled());
    const { ok, asked } = await ran(server, { command, backup: backupOf(filled()), from: backupOf(filled()) }, typed);
    expect(ok).toBe(false);
    expect(asked).toHaveLength(1);
    expect(server.imports).toEqual([]);
  }
});

test("it prints counts, never a row", async () => {
  const server = deployment(filled());
  const emptied = await ran(server, { command: "empty", backup: backupOf(filled()) });
  expect(emptied.said).toContain("letters: 1 kept, 1 deleted");
  expect(emptied.said + (await ran(server, { command: "check-empty" })).said).not.toMatch(/PRIVATE|café|letter-site|users-1/);
});

test("the check names each table still holding a row, a late setting included, and fails", async () => {
  const server = deployment(filled());
  await ran(server, { command: "empty", backup: backupOf(filled()) });
  server.held.players = Array.from({ length: 30 }, (_, at) => ({ _id: `p${at}` }));
  server.held.platformSettings.push({ _id: "late", name: "footballLateAfterMinutes" });
  const { ok, said } = await ran(server, { command: "check-empty" });
  expect(ok).toBe(false);
  expect(said).toContain("players: 20 or more");
  expect(said).toContain("platformSettings: 1 that should have gone");
  expect(said).toContain("NOT EMPTY: 2 tables");
});

test("the check passes what Sportmonks' own timed read wrote since, and no other feed's", async () => {
  const server = deployment(filled());
  await ran(server, { command: "empty", backup: backupOf(filled()) });
  Object.assign(server.held, { sportmonksCompetitions: [{ _id: "c" }], sportmonksSyncs: [{ _id: "s" }], feedStatuses: [{ _id: "f", feed: "sportmonks" }] });
  expect((await ran(server, { command: "check-empty" })).ok).toBe(true);
  server.held.feedStatuses.push({ _id: "g", feed: "football" });
  expect((await ran(server, { command: "check-empty" })).ok).toBe(false);
});

test("live's round dates go onto staging as the Premier League's, with new ids, and nothing else of live's does", async () => {
  const live = filled();
  live.roundStarts = [{ _id: "r1", _creationTime: 1, season: 2026, round: 1 }, { _id: "r2", _creationTime: 2, competition: 501, season: 2026, round: 1 }];
  live.gameweekStarts = [{ _id: "g1", _creationTime: 1, competition: 8, season: 2026, gameweek: 1, finalAt: 5 }];
  const server = deployment(filled());
  expect((await ran(server, { command: "copy-dates", from: backupOf(live) })).ok).toBe(true);
  expect(server.held).toEqual({
    ...filled(),
    roundStarts: [{ competition: 8, season: 2026, round: 1 }],
    gameweekStarts: [{ competition: 8, season: 2026, gameweek: 1, finalAt: 5 }],
  });
});

test("live's round dates are never copied onto live, nor an empty set onto staging", async () => {
  const live = deployment(filled(), onLive);
  expect((await ran(live, { command: "copy-dates", site: LIVE, from: backupOf(filled()) })).said).toContain("copied to staging only");
  const staging = deployment(filled());
  expect((await ran(staging, { command: "copy-dates", from: backupOf({ ...filled(), roundStarts: [] }) })).said).toContain("no Premier League roundStarts");
  expect([...live.imports, ...staging.imports]).toEqual([]);
});

test("the competitions list starts with the Premier League on and read for positions, Scotland off", async () => {
  const server = deployment(filled());
  expect((await ran(server, { command: "competitions" })).ok).toBe(true);
  expect(server.held.sportmonksCompetitions).toEqual([
    { name: "Premier League", competition: 8, on: true, positionsRead: true }, // one-home-ok: the name stored with the competition, not the screen's title
    { name: "Scottish Premiership", competition: 501, on: false },
  ]);
  expect(Object.keys(server.imports[0])).toEqual(["sportmonksCompetitions"]);
  const named = (list) => list.map(({ name, competition }) => `${competition} ${name}`).sort();
  expect(named(COMPETITIONS)).toEqual(named(SEEDED_COMPETITIONS));
});

// The script as it is typed, with a fake `npx` first on the PATH: it says which deployment it is,
// then fails the import with `stderr`, in the shapes the Convex CLI prints when nobody is at a terminal.
function typedWithImportFailing(stderr) {
  const said = join(dir, "stderr");
  const npx = join(dir, "npx");
  writeFileSync(said, stderr);
  const told = JSON.stringify({ url: `https://${NAME}.convex.cloud`, site: STAGING_SITE, timedJobs: false });
  writeFileSync(npx, `#!/bin/sh\nif [ "$2" = "run" ]; then echo '${told}'; exit 0; fi\ncat "${said}" >&2\nexit 1\n`);
  chmodSync(npx, 0o755);
  return spawnSync(process.execPath, [join(REPO_ROOT, "scripts/fresh-start.mjs"), "competitions", "--site", STAGING], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    input: `${NAME}\n`,
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}` },
  });
}

const PROGRESS = "- Importing changes.zip (162 bytes)\n\n- Importing changes.zip (162 bytes)\n\n";
const IMPORT_FAILED = '✖ Importing data from "changes.zip" failed';
test.each([
  ["refused as it is sent", `${PROGRESS}${IMPORT_FAILED}\n✖ Error fetching POST 400 Bad Request: InvalidImport: no such table\n`, "InvalidImport: no such table"],
  [
    "refused by the schema",
    `${PROGRESS}✔ Checked 1 table\n- Importing\n\n${IMPORT_FAILED}\n\nA document in table "letters" does not match the schema: Object has an extra field \`tone\`.\n\nObject: {body: "PRIVATE", tone: 1.0}\nValidator: v.object({body: v.string()})\n`,
    "Object has an extra field `tone`.",
  ],
  ["refused for one value", `${PROGRESS}${IMPORT_FAILED}\n\nValue does not match validator.\nPath: .body\nValue: "PRIVATE"\nValidator: v.id("users")\n`, "Path: .body"],
  ["stopped before the CLI began", "npm error could not determine executable to run\n", "npm error could not determine executable to run"],
])("an import %s says why, never its progress or a row", (_how, stderr, reason) => {
  const { status, stderr: said } = typedWithImportFailing(stderr);
  expect(status).toBe(1);
  expect(said).toContain("fresh-start: `npx convex import` failed: ");
  expect(said).toContain(reason);
  expect(said).not.toMatch(/- Importing|PRIVATE/);
});

test("a long reason is cut short", () => {
  const { stderr } = typedWithImportFailing(`${PROGRESS}${IMPORT_FAILED}\n\n${"long ".repeat(1_000)}`);
  expect(stderr).toContain("long long");
  expect(stderr.length).toBeLessThan(1_000);
});
