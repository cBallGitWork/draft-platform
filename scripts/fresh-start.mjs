// The fresh start on Sportmonks (spec/20 S20.39 to S20.41; #3446, #3447): empties a deployment's
// football and league tables before the code that reads only Sportmonks reaches it, and readies it
// for the reload. Run from this checkout, on staging first, then live (docs/setup.md, The fresh start):
//
//   node scripts/fresh-start.mjs empty --site staging --backup <file>.zip        DELETES, for good but for the backup
//   node scripts/fresh-start.mjs check-empty --site staging                      counts what is left
//   node scripts/fresh-start.mjs copy-dates --site staging --from <live backup>  live's round dates onto staging
//   node scripts/fresh-start.mjs competitions --site staging                     Premier League on, Scotland off
//
// It runs from here, with no server code, as a function couldn't be deployed ahead of the wipe it
// is for. Each write is one `npx convex import --replace` of a ZIP holding only the tables it
// changes: Convex swaps them all at once and leaves every other table alone. It prints counts and
// names of tables, never a row or a setting's value, bar the site's own address.

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { SITE_URL_SETTING, TIMED_JOBS_SETTING } from "../convex/outbound/deploymentSettings.ts";
import { PREMIER_LEAGUE_NAME, SCOTTISH_PREMIERSHIP_NAME } from "../convex/football/competitionNames.ts";
import { PREMIER_LEAGUE, SCOTTISH_PREMIERSHIP, inPremierLeague } from "../convex/shared/competitions.ts";
import { londonDay } from "../convex/shared/moments.ts";
import { LIVE_SITE_URL } from "./live-site.mjs";
import { zip } from "./qa-pack.mjs";
import { LIVE, STAGING } from "./release.mjs";
import { ranDirectly } from "./thisScript.mjs";

/** Emptied on both sites: all that holds a player, club or match, and all that was worked out from
 *  them. A table a later change drops, or has dropped already, may stay here. */
export const EMPTIED = [
  // Clubs, players and matches.
  "clubs", "players", "fixtures", "gameweeks", "rounds", "matchScores", "clubNumbers", "clubColours", "clubPointsOverrides", "plPointsOverrides", "clubStandings",
  // Match stats.
  "playerMatchStats", "matchStatsStatus", "lateStatCorrections", "matchStatEdits", "movedGoals", "winningGoalTicks", "matchStatsTries", "matchStatsUnseenFrom", "abandonedMatches", "abandonedMarksTakenBack",
  "playerSeasonStats", "playerSeasonPoints", "teamGameweekStats", "teamSeasonStats",
  // Live matches and the match page.
  "liveTickChains", "liveMatchPrints", "livePointsDelays", "matchCommentary", "commentaryChunks", "thresholdStepReads",
  "thresholdSteps", "matchTeamStats", "matchTeamSheets",
  // Gameweeks.
  "gameweekKickoffs", "matchMoves", "matchMoveLog", "passedDeadlines", "keptDeadlines", "deadlineAlarms", "testGameweeks",
  // What the site and the admin add to a player.
  "playerPositions", "positionSheets", "positionWarnings", "availabilitySettings", "scoutingPlayers", "playerRoleStars",
  "deadlineStars", "draftRanking",
  // The old copy of past seasons, dropped: Sportmonks' are in the tables above (S20.40).
  "pastPlayerMatchStats", "pastSeasonPlayers", "pastSeasonPoints",
  // League play: a league kept goes back to before its draft.
  "drafts", "draftPicks", "draftLists", "squadPlayers", "shortlistPlayers", "waiverPlayers", "waiverClaims", "waiverOrders",
  "waiverStarts", "tradeOffers", "closedTradeOffers", "lineups", "savedPlans", "awayGameweeks", "playedFixtures", "finalScores", "liveScores",
  "awards", "recaps", "pointsOverrides", "teamOverrides", "scouts", "leagueEvents",
  // Sportmonks' own tables.
  "sportmonksCompetitions", "sportmonksClubs", "sportmonksPlayers", "sportmonksFixtures", "sportmonksRounds", "sportmonksScores",
  "sportmonksMatches", "dubiousGoals", "sportmonksPlayerMatchStats", "sportmonksPlayerStarts", "sportmonksLineupsRead",
  // The link to FPL's codes and the switch the fresh start replaced.
  "sportmonksFplLinks", "sportmonksFirstMinutes", "sportmonksPastSquadMen", "unlinkedSavedPlayers", "playerSwitchRuns",
  "clubSwitchRuns", "matchSwitchRuns", "switchStandIns",
  // Run logs, and each feed's state: all of it, so no row names a feed that goes.
  "footballSyncs", "matchStatsSyncs", "positionsSyncs", "liveStatsTicks", "teamSheetsRuns", "teamStatsRuns", "thresholdStepsRuns",
  "sportmonksSyncs", "sportmonksLiveTicks", "sportmonksPositionsSyncs", "feedChecks", "feedStatuses", "feedFailureEmails", "skippedLeagues",
];

/** Emptied on live only: the leagues themselves. Live's test leagues go (S20.41), staging's stay. */
export const EMPTIED_ON_LIVE = [
  "leagues", "teams", "leagueRules", "invites", "inviteLinks", "joinRequests", "commissionerAsks", "lastLeagues", "leagueChecks",
  "leagueJobFailureEmails", "fixtureEdits",
];

/** The feeds that were always Sportmonks' own (convex/football/feed/feedSchedule.ts), whose late settings and
 *  rows stay. The rest's go, those the old feeds shared with them too, whose late settings start afresh. */
export const FEEDS_KEPT = ["sportmonks", "sportmonksLive", "sportmonksPositions"];
const LATE_AFTER = "LateAfterMinutes";
/** The settings naming the key each table was on, which go with the switch. */
const KEY_SETTINGS = ["playerKey", "clubKey", "matchKey"];

/** Kept in part on both sites: whether a row stays. A saved setting the later schema doesn't name
 *  would stop its deploy, so those go whether or not they were ever set. */
export const KEPT_IN_PART = {
  /** The site's own letters stay; a league's go with what they tell of. */
  letters: ({ leagueId }) => leagueId === undefined,
  platformSettings: ({ name }) =>
    !KEY_SETTINGS.includes(name) && (!name.endsWith(LATE_AFTER) || FEEDS_KEPT.includes(name.slice(0, -LATE_AFTER.length))),
};

/** The gameweeks' round dates, which Sportmonks' fixture list as it stands can't give back. */
const ROUND_DATES = ["roundStarts", "gameweekStarts"];

/** Kept whole on both sites. */
export const KEPT = [
  // People and sign-in.
  "users", "authSessions", "authAccounts", "authRefreshTokens", "authVerificationCodes", "authVerifiers", "authRateLimits",
  "allowedEmails", "signInAsks", "emailChanges", "timeZones", "displayNames", "emailsOff", "testSignIns",
  // The site's own.
  "siteScoring", "siteScoringDraft", "bookingLimits", "patchBannerDismissals", "defaultLeagueRules", "squadMaximums", "positionSettings",
  "guideSections", "guideEntries", "guideEntryTexts", "guideFormationEntries", "feedback", "emailSends", "unemailedDeletions",
  "oneOffsRun", ...ROUND_DATES,
];

const ofKeptFeed = ({ feed }) => FEEDS_KEPT.includes(feed);
const always = () => true;
/** What Sportmonks' own timed reads may write between the wipe and the load, and whether a row is
 *  theirs, so fits the code to come. Code from before #3459 runs them wherever its token is set,
 *  whatever the timed jobs' setting says; since it, only where that is on (sportmonksSync.ts). */
const REFILLED = {
  sportmonksCompetitions: always,
  sportmonksSyncs: always,
  sportmonksPositionsSyncs: always,
  feedStatuses: ofKeptFeed,
  feedFailureEmails: ofKeptFeed,
};

/** The competitions list to start from: the Premier League read, and read for positions; Scotland
 *  off until Craig wants it. Written before the token, or the code seeds its own with Scotland on. */
export const COMPETITIONS = [
  { name: PREMIER_LEAGUE_NAME, competition: PREMIER_LEAGUE, on: true, positionsRead: true },
  { name: SCOTTISH_PREMIERSHIP_NAME, competition: SCOTTISH_PREMIERSHIP, on: false },
];

const SITES = [STAGING, LIVE];
/** The tables whose ids show a backup is this deployment's, as it stands: nobody signs up or makes a league between. */
const TELLING_TABLES = ["users", "leagues"];
/** How many rows of one table each read back asks for. */
const ROWS_A_PAGE = 2_000;
/** The most rows counted in each table by check-empty, as one query reads them all. */
const COUNTED_MOST = 20;
const OUTPUT_MOST_BYTES = 2 ** 30;
/** How much of a failure's reason is shown, in characters. */
const REASON_MOST = 500;
/** How the Convex CLI marks a line saying what failed, and one saying what it is doing. */
const FAILED = "✖";
const DOING = "- ";
/** Where a reason goes on to quote the row or value refused. */
const QUOTED = /\b(Object|Value): |\{/;
const DOCUMENTS = "/documents.jsonl";
const SHAPES = "/generated_schema.jsonl";
/** Convex's own tables and folders in an export, such as `_tables`. */
const CONVEX_OWN = /^_/;

/** Why a command failed, from its error output: what the Convex CLI was doing comes first there, and
 *  a refusal can end by quoting a row, so neither is shown. */
function reasonIn(stderr) {
  const lines = stderr.split("\n").filter((line) => line.trim() && !line.startsWith(DOING));
  const failedAt = lines.findIndex((line) => line.includes(FAILED));
  return lines.slice(Math.max(failedAt, 0)).join(" ").split(QUOTED)[0].trim().slice(0, REASON_MOST);
}

/** Runs a command and gives back what it printed; a failure says why. */
function run(command, args) {
  const ran = spawnSync(command, args, { encoding: "utf8", maxBuffer: OUTPUT_MOST_BYTES, stdio: ["ignore", "pipe", "pipe"] });
  if (ran.status !== 0) {
    const said = ran.error?.message ?? reasonIn(ran.stderr);
    throw new Error(`\`${command} ${args[0]} ${args[1] ?? ""}\` failed: ${said || `exit ${ran.status}`}`);
  }
  return ran;
}

/** `npx convex <args>`; `showCounts` prints an import's own table of rows made and deleted. */
function convexCli(args, { showCounts = false } = {}) {
  const { stdout, stderr } = run("npx", ["convex", ...args]);
  if (showCounts) console.log(stderr.split("\n").filter((line) => line.includes(" | ")).join("\n"));
  return stdout;
}

/** One line from whoever is running it; nothing when there is none to read. */
async function askLine(question) {
  const lines = createInterface({ input: process.stdin });
  process.stdout.write(question);
  for await (const line of lines) return line;
  return "";
}

const partsIn = (path) => run("unzip", ["-Z1", path]).stdout.split("\n").filter(Boolean);
const partIn = (path, part) => run("unzip", ["-p", path, part]).stdout;
/** Rows as an export gives them, one JSON object a line. */
const linesOf = (text) => text.split("\n").filter((line) => line.trim());
const tablesIn = (parts) =>
  parts.filter((part) => part.endsWith(DOCUMENTS)).map((part) => part.slice(0, -DOCUMENTS.length)).filter((table) => !CONVEX_OWN.test(table));

/** The tables emptied on a site. */
export const emptiedOn = (site) => (site === LIVE ? [...EMPTIED, ...EMPTIED_ON_LIVE] : EMPTIED);

/** The tables of `tables` no rule names. */
export const withoutRule = (tables) => {
  const ruled = new Set([...EMPTIED, ...EMPTIED_ON_LIVE, ...KEPT, ...Object.keys(KEPT_IN_PART)]);
  return tables.filter((table) => !ruled.has(table));
};

function refuseUnknown(tables) {
  const unknown = withoutRule(tables);
  if (unknown.length > 0) throw new Error(`no rule for ${unknown.join(", ")}: say in scripts/fresh-start.mjs whether each is emptied or kept`);
}

/** A row with its fields in one order, so two reads of it compare. */
const sorted = (value) =>
  Array.isArray(value) ? value.map(sorted)
  : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])]))
  : value;
const asText = (rows) => rows.map((row) => JSON.stringify(sorted(row))).sort().join("\n");
const sameRows = (a, b) => asText(a) === asText(b);

/** The four commands. `convex`, `ask`, `print` and `now` are swapped in tests. */
export async function freshStart({ command, site, backup, from, convex = convexCli, ask = askLine, print = console.log, now = Date.now() }) {
  const jobs = { empty, "check-empty": checkEmpty, "copy-dates": copyDates, competitions };
  if (!Object.hasOwn(jobs, command ?? "") || !SITES.includes(site)) {
    throw new Error(`usage: node scripts/fresh-start.mjs ${Object.keys(jobs).join("|")} --site ${SITES.join("|")} [--backup <file>] [--from <file>]`);
  }
  const on = (args, options) => convex([...args, ...(site === LIVE ? ["--prod"] : [])], options);
  const query = async (source) => JSON.parse(await on(["run", "--inline-query", source]));
  async function rowsOf(table) {
    const rows = [];
    for (let read = { isDone: false, continueCursor: null }; !read.isDone; rows.push(...read.page)) {
      read = await query(`return await ctx.db.query("${table}").paginate({ cursor: ${JSON.stringify(read.continueCursor)}, numItems: ${ROWS_A_PAGE} })`);
    }
    return rows;
  }

  // Which deployment this is, from the deployment itself, never from what this checkout thinks.
  const told = await query(
    `return { url: process.env.CONVEX_CLOUD_URL ?? "", site: process.env.${SITE_URL_SETTING} ?? "", timedJobs: Boolean(process.env.${TIMED_JOBS_SETTING}) }`,
  );
  if (!told.url || !told.site) throw new Error(`the deployment doesn't say its own address and ${SITE_URL_SETTING}, so there is no telling which it is`);
  const isLive = new URL(told.site).origin === LIVE_SITE_URL;
  const deployment = new URL(told.url).host.replace(/\.convex\.cloud$/, "");
  print(`${site.toUpperCase()}: deployment ${deployment}, serving ${told.site}`);
  if (isLive !== (site === LIVE)) throw new Error(`that deployment ${isLive ? "is the live site's" : "isn't the live site's"}, and you named ${site}: nothing was changed`);

  /** Asks for the deployment's name, then swaps in `parts` in one import. */
  async function replace(parts, what) {
    print(what);
    const typed = await ask(`Type the deployment's name, ${deployment}, to go ahead: `);
    if (typed.trim() !== deployment) throw new Error("that isn't its name: nothing was changed");
    const dir = mkdtempSync(join(tmpdir(), "fresh-start-"));
    try {
      const file = join(dir, "changes.zip");
      writeFileSync(file, zip(parts), { mode: 0o600 });
      await on(["import", "--replace", "--yes", file], { showCounts: true });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  async function empty() {
    if (!backup) throw new Error("name the backup with --backup: without one, what this deletes is gone for good");
    if (londonDay(statSync(backup).mtimeMs) !== londonDay(now)) throw new Error("the backup wasn't made today: take a new one");
    if (told.timedJobs) throw new Error(`the timed jobs are on, and would fill the tables again: remove ${TIMED_JOBS_SETTING} first`);
    const held = partsIn(backup);
    const tables = tablesIn(held);
    if (tables.length === 0) throw new Error("the backup holds no tables");
    refuseUnknown(tables);
    const backedUp = (table) => (tables.includes(table) ? linesOf(partIn(backup, table + DOCUMENTS)) : []);

    // The backup must be this deployment's, and as it is now: the rows kept in part are written back from it.
    for (const table of TELLING_TABLES) {
      const ids = (rows) => rows.map(({ _id }) => _id);
      if (!sameRows(ids(backedUp(table).map((line) => JSON.parse(line))), ids(await rowsOf(table)))) {
        throw new Error(`the backup's ${table} aren't the deployment's: it is another site's, or too old. Take a new one`);
      }
    }
    const parts = {};
    const going = tables.filter((table) => emptiedOn(site).includes(table));
    for (const table of going) parts[table + DOCUMENTS] = "";
    for (const [table, stays] of Object.entries(KEPT_IN_PART)) {
      if (!tables.includes(table)) continue;
      const lines = backedUp(table);
      if (!sameRows(lines.map((line) => JSON.parse(line)), await rowsOf(table))) throw new Error(`${table} has changed since the backup: take a new one`);
      // Each line as Convex wrote it, so a row kept keeps its id and every number its type.
      const kept = lines.filter((line) => stays(JSON.parse(line)));
      parts[table + DOCUMENTS] = kept.map((line) => `${line}\n`).join("");
      if (held.includes(table + SHAPES)) parts[table + SHAPES] = partIn(backup, table + SHAPES);
      print(`${table}: ${kept.length} kept, ${lines.length - kept.length} deleted`);
    }
    await replace(
      parts,
      `This DELETES every row in ${going.length} tables on ${site}${site === LIVE ? `, its ${backedUp("leagues").length} leagues among them` : ", leaving its leagues with no draft, squads or letters"}. Only the backup brings them back.`,
    );
    print(`Emptied. Now: node scripts/fresh-start.mjs check-empty --site ${site}`);
    return true;
  }

  async function checkEmpty() {
    refuseUnknown(linesOf(await on(["data"])).map((name) => name.trim()));
    const counts = await query(
      `const counts = {}; for (const table of ${JSON.stringify(emptiedOn(site))}) counts[table] = (await ctx.db.query(table).take(${COUNTED_MOST})).length; return counts`,
    );
    let left = 0;
    for (const table of emptiedOn(site)) {
      const stands = REFILLED[table];
      const refilled = counts[table] > 0 && stands !== undefined && (await rowsOf(table)).every(stands);
      if (counts[table] > 0 && !refilled) left++;
      const count = counts[table] === COUNTED_MOST ? `${COUNTED_MOST} or more` : counts[table];
      print(`${table}: ${count}${refilled ? " (from Sportmonks' own timed read since, which is fine)" : ""}`);
    }
    for (const [table, stays] of Object.entries(KEPT_IN_PART)) {
      const over = (await rowsOf(table)).filter((row) => !stays(row)).length;
      if (over > 0) left++;
      print(`${table}: ${over} that should have gone`);
    }
    print(left === 0 ? `${site} is empty.` : `NOT EMPTY: ${left} tables still hold rows that should have gone.`);
    return left === 0;
  }

  async function copyDates() {
    if (site === LIVE) throw new Error("live has its own round dates: they are copied to staging only");
    if (!from) throw new Error("name live's backup with --from");
    const parts = {};
    for (const table of ROUND_DATES) {
      // Live's ids mean nothing here, so each row takes a new one.
      const rows = linesOf(partIn(from, table + DOCUMENTS))
        .map((line) => JSON.parse(line))
        .filter(inPremierLeague)
        .map(({ _id, _creationTime, ...row }) => ({ ...row, competition: PREMIER_LEAGUE }));
      if (rows.length === 0) throw new Error(`that backup holds no Premier League ${table}`);
      parts[table + DOCUMENTS] = rows.map((row) => `${JSON.stringify(row)}\n`).join("");
      print(`${table}: ${rows.length} to copy`);
    }
    await replace(parts, `This puts them in place of ${site}'s own.`);
    return true;
  }

  async function competitions() {
    await replace(
      { [`sportmonksCompetitions${DOCUMENTS}`]: COMPETITIONS.map((row) => `${JSON.stringify(row)}\n`).join("") },
      `This sets the competitions read from Sportmonks: ${COMPETITIONS.map(({ name, on: read }) => `${name} ${read ? "on" : "off"}`).join(", ")}.`,
    );
    return true;
  }

  return jobs[command]();
}

if (ranDirectly(import.meta.url)) {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { site: { type: "string" }, backup: { type: "string" }, from: { type: "string" } },
    });
    process.exitCode = (await freshStart({ command: positionals[0], ...values })) ? 0 : 1;
  } catch (error) {
    console.error(`fresh-start: ${error.message}`);
    process.exitCode = 1;
  }
}
