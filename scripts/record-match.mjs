// Records one match as Sportmonks sends it, for a real recording to test on: how often the text
// commentary moves while the match is played, when the line-ups first appear and are confirmed, and
// whether the team stats update live. Every 30 seconds, from 90 minutes before kickoff to 15 minutes
// after full time, it makes the live tick's read of the match and the team sheets read, one after the
// other (the same URLs and timeout, from football/sportmonks/sportmonksUrls.ts and football.ts), and
// saves each poll with its time to
// .recordings/<fixture id>/ in this checkout, which git ignores. A failed read is saved with what
// came back (its status, content type and text, cut at SAVED_TEXT_LIMIT characters), a body it
// can't sum up is saved whole, both are shown, and polling goes on. Each line says how the
// commentary changed since the last read of it: "+N -M ~K", lines added, gone and reworded.
// Sportmonks' token is read from SPORTMONKS_API_TOKEN where the script runs. It goes in a header
// alone, so no saved poll, line or error holds it.
//
// Usage, with Sportmonks' fixture id, and its token in SPORTMONKS_API_TOKEN to record:
//   caffeinate -is node scripts/record-match.mjs <fixtureId>  records; start it any time before
//                                                             90 minutes before kickoff
//   node scripts/record-match.mjs <fixtureId> --summary       one line per poll saved so far
// `caffeinate -is` keeps the Mac awake while it is plugged in with the lid open (`-s` does nothing on
// battery, and a closed lid still sleeps it): a sleeping Mac leaves gaps that look like a stalled feed.

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TIMEOUT_MS } from "../convex/football/football.ts";
import { SM_STATE } from "../convex/football/sportmonks/sportmonksIds.ts";
import { liveFixturesUrl, SPORTMONKS_TOKEN_ENV, teamSheetsUrl } from "../convex/football/sportmonks/sportmonksUrls.ts";
import { errorMessage } from "../convex/shared/errors.ts";
import { LOCALE } from "../convex/shared/moments.ts";
import { HOUR_MS, MINUTE_MS, SECOND_MS } from "../convex/shared/time.ts";
import { kickoffOf, lastMatch, matchState, summaryLine } from "./record-match-summary.mjs";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";

const POLL_MS = 30 * SECOND_MS;
/** spec/10 wants the lineups "about an hour before kickoff", so recording starts half an hour earlier
 *  than that, to see them arrive. */
const LEAD_MS = 90 * MINUTE_MS;
/** Kept on after full time, for late lines and corrected totals. */
const AFTER_FULL_TIME_MS = 15 * MINUTE_MS;
/** A match abandoned, or a state that never turns to full time, stops recording here. The same
 *  window as LIVE_WINDOW_MS in convex/shared/dueMatches.ts, which plain node can't import: it imports its
 *  neighbours with no extension. tests/scripts/record-match.test.mjs holds the two equal. */
const GIVE_UP_MS = 4 * HOUR_MS;
/** Between one read and the next in a poll: politeness, not a rule of the feed. */
const PAUSE_MS = SECOND_MS;
const RECORDINGS_DIR = join(CHECKOUT, ".recordings");
/** The most of a failed answer's text a poll keeps: enough for an error page, not a whole feed. */
export const SAVED_TEXT_LIMIT = 20_000;
const POLL_FILE_SUFFIX = ".json";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The two reads a poll makes, in order. */
export function pollReads(fixtureId) {
  return [
    { kind: "match", url: liveFixturesUrl([fixtureId]) },
    { kind: "teamSheets", url: teamSheetsUrl([fixtureId]) },
  ];
}

/** What to do at `now`: "wait" until `LEAD_MS` before kickoff, "record", or "stop". */
export function phase(now, kickoffMs, fullTimeSeenAt) {
  if (now < kickoffMs - LEAD_MS) return "wait";
  if (fullTimeSeenAt !== null && now >= fullTimeSeenAt + AFTER_FULL_TIME_MS) return "stop";
  return now >= kickoffMs + GIVE_UP_MS ? "stop" : "record";
}

/** One poll: each read in turn, its body or why it failed, with the time it was asked. */
export async function poll(fixtureId, token, pauseMs = PAUSE_MS) {
  const polledAt = new Date().toISOString();
  const reads = [];
  for (const [index, { kind, url }] of pollReads(fixtureId).entries()) {
    if (index > 0) await sleep(pauseMs);
    const askedAt = new Date().toISOString();
    try {
      reads.push({ kind, url, askedAt, ...(await readAnswer(url, token)) });
    } catch (error) {
      const cause = causeOf(error);
      reads.push({ kind, url, askedAt, error: errorMessage(error), ...(cause === undefined ? {} : { cause }) });
    }
  }
  return { polledAt, reads };
}

/** One read, asked as the site asks: `{ body }`, its `data` alone, with none of the plan and
 *  rate-limit fields Sportmonks sends beside it, and its message where it sends one; or, for an answer
 *  that is not OK or not JSON, the error with the answer's status, content type and text (cut at
 *  SAVED_TEXT_LIMIT, with `fullLength` then saying how long it was). A fetch that fails outright throws. */
async function readAnswer(url, token) {
  const res = await fetch(url, { headers: { Authorization: token, Accept: "application/json" }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  const text = await res.text();
  const answer = {
    status: res.status,
    contentType: res.headers.get("content-type"),
    text: text.slice(0, SAVED_TEXT_LIMIT),
    ...(text.length > SAVED_TEXT_LIMIT ? { fullLength: text.length } : {}),
  };
  if (!res.ok) return { error: `${url} answered ${res.status}`, answer };
  try {
    const { data, message } = JSON.parse(text);
    return { body: { data, message } };
  } catch (error) {
    return { error: `${url} answered with no JSON: ${errorMessage(error)}`, answer };
  }
}

/** Why a failed fetch failed underneath, when it says: Node's fetch throws a bare "fetch failed"
 *  and keeps the reason (ENOTFOUND, ECONNRESET, a timeout) on `cause`. */
function causeOf(error) {
  return error?.cause?.code ?? error?.cause?.message;
}

/** A poll's file name: its time, sortable, with no colons. */
const fileName = (polledAt) => `${polledAt.replaceAll(":", "-")}${POLL_FILE_SUFFIX}`;
/** The polls saved in `dir`, in time order. */
const pollFiles = (dir) => readdirSync(dir).filter((name) => name.endsWith(POLL_FILE_SUFFIX)).sort();

const localTime = (ms) => new Date(ms).toLocaleTimeString(LOCALE);
const AFTER_FULL_TIME_MINUTES = AFTER_FULL_TIME_MS / MINUTE_MS;

/** The last line of a recording: this run's polls, and why it stopped. */
export function doneLine(pollCount, dir, fullTimeSeenAt) {
  const why =
    fullTimeSeenAt === null
      ? `GAVE UP ${GIVE_UP_MS / HOUR_MS}h after kickoff, full time never seen`
      : `stopped ${AFTER_FULL_TIME_MINUTES} min after full time (seen ${localTime(fullTimeSeenAt)})`;
  return `Done: ${pollCount} polls in ${dir}/; ${why}`;
}

/** Waits until `LEAD_MS` before kickoff, then polls every `POLL_MS` into `dir` until `phase` says stop. */
export async function record(fixtureId, dir, token) {
  const url = liveFixturesUrl([fixtureId]);
  let kickoffMs;
  try {
    const { body, error } = await readAnswer(url, token);
    if (error !== undefined) throw new Error(error);
    kickoffMs = kickoffOf(body);
  } catch (error) {
    // Still fails fast, with no retry (#148), but says what failed underneath.
    throw new Error(`${url}: ${errorMessage(error)} (${causeOf(error) ?? "no cause"})`, { cause: error });
  }
  if (typeof kickoffMs !== "number") throw new Error(`${url} answered with no kickoff time`);
  if (phase(Date.now(), kickoffMs, null) === "stop") {
    throw new Error(`fixture ${fixtureId} kicked off at ${new Date(kickoffMs).toString()}: too long ago to record`);
  }
  mkdirSync(dir, { recursive: true });
  console.log(
    `Kickoff ${new Date(kickoffMs).toString()}; recording from ${new Date(kickoffMs - LEAD_MS).toString()} into ${dir}/, ` +
      `which holds ${pollFiles(dir).length} polls already`,
  );
  let prevMatch;
  let pollCount = 0;
  let fullTimeSeenAt = null;
  for (;;) {
    const step = phase(Date.now(), kickoffMs, fullTimeSeenAt);
    if (step === "stop") break;
    if (step === "wait") {
      // In steps of a minute, so a Mac that slept still starts on time.
      await sleep(Math.min(MINUTE_MS, kickoffMs - LEAD_MS - Date.now()));
      continue;
    }
    const startedAt = Date.now();
    const saved = await poll(fixtureId, token);
    writeFileSync(join(dir, fileName(saved.polledAt)), JSON.stringify(saved));
    pollCount += 1;
    console.log(summaryLine(saved, prevMatch));
    prevMatch = lastMatch(saved, prevMatch);
    if (fullTimeSeenAt === null && matchState(saved) === SM_STATE.fullTime) {
      fullTimeSeenAt = Date.now();
      console.log(`Full time seen at ${localTime(fullTimeSeenAt)}; stopping ${AFTER_FULL_TIME_MINUTES} min from now`);
    }
    await sleep(Math.max(0, POLL_MS - (Date.now() - startedAt)));
  }
  console.log(doneLine(pollCount, dir, fullTimeSeenAt));
}

/** One line per poll saved in `dir`, in time order; a file it can't read is named, and the rest go on. */
export function summarise(dir) {
  if (!existsSync(dir)) {
    console.error(`No polls saved in ${dir}/`);
    process.exit(1);
  }
  let prevMatch;
  for (const file of pollFiles(dir)) {
    try {
      const saved = JSON.parse(readFileSync(join(dir, file), "utf8"));
      console.log(summaryLine(saved, prevMatch));
      prevMatch = lastMatch(saved, prevMatch);
    } catch (error) {
      console.log(`${file} UNREADABLE: ${errorMessage(error)}`);
    }
  }
}

if (ranDirectly(import.meta.url)) {
  const [id, flag] = process.argv.slice(2);
  if (!/^\d+$/.test(id ?? "") || (flag !== undefined && flag !== "--summary")) {
    console.error("Usage: node scripts/record-match.mjs <fixtureId> [--summary]");
    process.exit(2);
  }
  const dir = join(RECORDINGS_DIR, id);
  if (flag === "--summary") summarise(dir);
  else {
    const token = process.env[SPORTMONKS_TOKEN_ENV];
    if (!token) {
      console.error(`${SPORTMONKS_TOKEN_ENV} is not set here, so nothing can be read`);
      process.exit(2);
    }
    await record(Number(id), dir, token).catch((error) => {
      console.error(errorMessage(error));
      process.exit(1);
    });
  }
}
