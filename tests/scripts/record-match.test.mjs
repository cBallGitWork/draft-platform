// Running the recorder: when it polls, what each poll saves, when it stops and what it says.
// What one read saves, and how the recorder starts, are tested in record-match-reads.test.mjs;
// how a saved poll sums up, in record-match-summary.test.mjs.
import { spawn } from "node:child_process";
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { SM_STATE } from "../../convex/football/sportmonks/sportmonksIds.ts";
import { liveFixturesUrl, SPORTMONKS_TOKEN_ENV, teamSheetsUrl } from "../../convex/football/sportmonks/sportmonksUrls.ts";
import { LIVE_WINDOW_MS } from "../../convex/shared/dueMatches.ts";
import { doneLine, phase, pollReads, record } from "../../scripts/record-match.mjs";
import { REPO_ROOT } from "../support/scripts/repoRoot.mjs";
import { bodyOf, HULL_EVERTON, KICKOFF, TOKEN } from "../support/scripts/recordMatch.harness.mjs";
import { scratchDir } from "../support/scripts/scratchDir.mjs";

// Pinned here, not imported, so a change to the recorder's timings fails a test.
const MINUTE = 60_000;
const POLL = 30_000;
const PAUSE = 1_000;
const LEAD = 90 * MINUTE;
const AFTER_FULL_TIME = 15 * MINUTE;
const GIVE_UP = 4 * 60 * MINUTE;

test("a poll reads the match, then its team sheets, on the site's own URLs", () => {
  expect(pollReads(HULL_EVERTON).map((read) => read.url)).toEqual([liveFixturesUrl([HULL_EVERTON]), teamSheetsUrl([HULL_EVERTON])]);
});

const FULL_TIME_SEEN = KICKOFF + 115 * MINUTE;

test.each([
  ["a minute short of 90 minutes before kickoff", "wait", KICKOFF - LEAD - MINUTE, null],
  ["90 minutes before kickoff", "record", KICKOFF - LEAD, null],
  ["during the match", "record", KICKOFF + 45 * MINUTE, null],
  ["full time, just seen", "record", FULL_TIME_SEEN, FULL_TIME_SEEN],
  ["a minute short of the quarter hour after full time", "record", FULL_TIME_SEEN + AFTER_FULL_TIME - MINUTE, FULL_TIME_SEEN],
  ["the quarter hour after full time", "stop", FULL_TIME_SEEN + AFTER_FULL_TIME, FULL_TIME_SEEN],
  ["a minute short of four hours on, with no full time seen", "record", KICKOFF + GIVE_UP - MINUTE, null],
  ["four hours on, with no full time seen", "stop", KICKOFF + GIVE_UP, null],
])("%s is %s", (_when, expected, now, fullTimeSeenAt) => {
  expect(phase(now, KICKOFF, fullTimeSeenAt)).toBe(expected);
});

// The recorder keeps its own copy of the live poller's window, as plain node can't import the server's.
test("with no full time seen, the recorder gives up where the live poller's window ends", () => {
  expect(phase(KICKOFF + LIVE_WINDOW_MS - MINUTE, KICKOFF, null)).toBe("record");
  expect(phase(KICKOFF + LIVE_WINDOW_MS, KICKOFF, null)).toBe("stop");
});

/** Runs the recorder from `startAt` against a fake feed whose match is in the state `stateAt(now)`,
 *  into a folder already holding `earlierPolls` polls; gives the time of each read of each kind,
 *  the number of polls in the folder at the end and the lines it logged. */
async function recordAgainst(startAt, stateAt, earlierPolls = 0) {
  vi.useFakeTimers({ now: startAt });
  const logged = [];
  vi.spyOn(console, "log").mockImplementation((line) => logged.push(line));
  const asked = { match: [], teamSheets: [] };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => {
      const sheets = url === teamSheetsUrl([HULL_EVERTON]);
      if (!sheets && url !== liveFixturesUrl([HULL_EVERTON])) throw new Error(`no fake for ${url}`);
      (sheets ? asked.teamSheets : asked.match).push(Date.now());
      const match = { id: HULL_EVERTON, starting_at_timestamp: KICKOFF / 1000, state_id: stateAt(Date.now()), comments: [] };
      return Response.json(bodyOf(match));
    }),
  );
  const dir = scratchDir("record-match-");
  for (let index = 0; index < earlierPolls; index += 1) writeFileSync(join(dir, `earlier-${index}.json`), "{}");
  let done = false;
  const recording = record(HULL_EVERTON, dir, TOKEN).finally(() => (done = true));
  while (!done) await vi.advanceTimersByTimeAsync(MINUTE);
  await recording;
  return { asked, polls: readdirSync(dir).length, logged };
}

const gapsOf = (times) => times.slice(1).map((time, index) => time - times[index]);
// Each plays hours of polls through fake timers: about 2s alone on a Mac, but past vitest's 5s
// default on a loaded machine (seen 20 Oct 2026), and CI's runner is smaller.
const HOURS_OF_POLLS = { timeout: 30_000 };

test("the recorder waits until 90 minutes before kickoff, polls every 30 seconds, and stops a quarter hour after full time", HOURS_OF_POLLS, async () => {
  const fullTimeAt = KICKOFF + 112 * MINUTE;
  const stateAt = (now) => (now < KICKOFF ? SM_STATE.notStarted : now < fullTimeAt ? SM_STATE.secondHalf : SM_STATE.fullTime);

  const { asked, polls, logged } = await recordAgainst(KICKOFF - LEAD - 5.5 * MINUTE, stateAt);

  // The first read of the match is for the kickoff time; the rest are the polls'.
  const pollTimes = asked.match.slice(1);
  expect(pollTimes[0]).toBe(KICKOFF - LEAD);
  expect(new Set(gapsOf(pollTimes))).toEqual(new Set([POLL]));
  // Each poll's team sheets are read a second after its match.
  expect(asked.teamSheets.map((time, index) => time - pollTimes[index])).toEqual(pollTimes.map(() => PAUSE));
  // Full time is seen at the first poll on or after it; the last poll is the one a quarter hour on.
  expect(pollTimes.at(-1)).toBe(fullTimeAt + AFTER_FULL_TIME);
  expect(polls).toBe(pollTimes.length);
  // Seeing full time is said once, and the last line says that is why it stopped.
  expect(logged.filter((line) => line.startsWith("Full time seen at "))).toHaveLength(1);
  expect(logged.at(-1)).toMatch(/; stopped 15 min after full time \(seen .+\)$/);
});

test("a match that never reaches full time stops being recorded four hours after kickoff", HOURS_OF_POLLS, async () => {
  const { asked, logged } = await recordAgainst(KICKOFF - LEAD, () => SM_STATE.secondHalf);

  expect(asked.match.at(-1)).toBe(KICKOFF + GIVE_UP - POLL);
  expect(logged.at(-1)).toMatch(/; GAVE UP 4h after kickoff, full time never seen$/);
});

test("a rerun into the same folder says how many polls it already holds, and Done counts only this run's", async () => {
  const earlierPolls = 3;
  const { asked, polls, logged } = await recordAgainst(KICKOFF + 2 * 60 * MINUTE, () => SM_STATE.fullTime, earlierPolls);

  expect(logged[0]).toMatch(new RegExp(`, which holds ${earlierPolls} polls already$`));
  expect(polls).toBe(asked.teamSheets.length + earlierPolls);
  expect(logged.at(-1)).toMatch(new RegExp(`^Done: ${asked.teamSheets.length} polls in `));
});

test("each poll's line after the first says how the commentary changed since the poll before", async () => {
  const { logged } = await recordAgainst(KICKOFF + 2 * 60 * MINUTE, () => SM_STATE.fullTime);
  const pollLines = logged.filter((line) => line.includes("  |  commentary: "));

  expect(pollLines.length).toBeGreaterThan(1);
  expect(pollLines[0]).toContain("|  commentary: none  |");
  expect(pollLines.slice(1).every((line) => line.includes("|  commentary: none, +0 -0 ~0  |"))).toBe(true);
});

// The recorder runs under plain node, not vitest: this proves it, and the files it imports
// (convex/football/, convex/outbound/outsideWorld.ts, convex/shared/), still load there.
/** Runs the recorder under plain node with no token set: its exit code and what it printed. */
const underNode = (...args) =>
  new Promise((resolve) => {
    const { [SPORTMONKS_TOKEN_ENV]: _token, ...env } = process.env;
    const child = spawn(process.execPath, [join(REPO_ROOT, "scripts/record-match.mjs"), ...args], { env, stdio: ["ignore", "pipe", "pipe"] });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("close", (code) => resolve({ code, output }));
  });

test("under plain node, the recorder loads and, given no fixture id, prints its usage and exits 2", async () => {
  const { code, output } = await underNode();
  expect(output).toContain("Usage: node scripts/record-match.mjs <fixtureId> [--summary]");
  expect(code).toBe(2);
});

test("with no Sportmonks token set, the recorder says so and exits 2, reading nothing", async () => {
  const { code, output } = await underNode(String(HULL_EVERTON));
  expect(output.trim()).toBe("SPORTMONKS_API_TOKEN is not set here, so nothing can be read");
  expect(code).toBe(2);
});

const RECORDING_DIR = "/r/128999";

test("the last line says the recording stopped after full time, and when full time was seen", () => {
  expect(doneLine(250, RECORDING_DIR, FULL_TIME_SEEN)).toBe(
    `Done: 250 polls in /r/128999/; stopped 15 min after full time (seen ${new Date(FULL_TIME_SEEN).toLocaleTimeString("en-GB")})`,
  );
});

test("the last line says the recording gave up when full time was never seen", () => {
  expect(doneLine(660, RECORDING_DIR, null)).toBe("Done: 660 polls in /r/128999/; GAVE UP 4h after kickoff, full time never seen");
});
