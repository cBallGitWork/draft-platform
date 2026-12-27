// What one live minute reads (#4076): `npm run live-reads` counts the documents and bytes the live
// tick's league work reads on a throwaway Convex server, never staging or live, and what they come to
// over a month. Measure only: nothing here changes how the tick works or scores.
//
// It runs inside scripts/throwaway-convex.mjs, sets the server up as `npm run e2e` does, the
// recorded Premier League on it through the fake world, fills each club's squad to a real one's
// size with made-up men, then makes LEAGUE_SIZES' leagues of bots and drafts them (convex/e2e/liveReads.ts). It begins the next gameweek, puts its first EARLY
// matches live, and measures a minute; then MOST of them, and measures again. A minute is what the
// tick does once it has written its matches: `sportmonksLive:live`, the query it starts with, and
// `liveScores:scoreEveryLeague`, which scores every league's live gameweek, each league its own
// `scoreLeague` (sportmonksLive.ts `scoreLeague`). One league's figure is `live` and one `scoreLeague`
// of the first league. The counts are Convex's own, from its function log's `usageStats`. Reading
// Sportmonks and writing its matches cost the same however many leagues there are, and aren't counted.

import { setTimeout as sleep } from "node:timers/promises";
import { convex, serverWithFootball } from "./e2e.mjs";
import { startFakeWorld } from "./fake-world.mjs";
import { localUrl } from "./port.mjs";
import { ranDirectly } from "./thisScript.mjs";
import { freePorts } from "./throwaway-convex.mjs";

/** Six leagues of about 80 teams between them, the first the one measured alone. */
const LEAGUE_SIZES = [14, 14, 13, 13, 13, 13];
/** Matches being played or played early in a gameweek, and once most are. */
const EARLY = 2;
const MOST = 8;
/** A month's live minutes: a gameweek's seven kickoff slots (Friday night to Monday night), each read
 *  for about 115 minutes from kickoff until its stats are whole, and about four gameweeks a month. */
const LIVE_MINUTES_PER_MONTH = 7 * 115 * 4;
const DRAFT_WAIT_MS = 15 * 60_000;
const ASK_MS = 2_000;
const SCHEDULED_WAIT_MS = 60_000;
const LOG_PATH = "/api/stream_function_logs";
const LIVE = "football/feed/sportmonksLive:live";
const SCORE_EVERY_LEAGUE = "table/liveScores:scoreEveryLeague";
const SCORE_LEAGUE = "table/liveScores:scoreLeague";
const COUNTED = [LIVE, SCORE_EVERY_LEAGUE, SCORE_LEAGUE];

/** Every function run the server has logged since `cursor`, and the cursor after them. */
async function logSince(cursor) {
  const answer = await fetch(`${process.env.CONVEX_SELF_HOSTED_URL}${LOG_PATH}?cursor=${cursor}`, {
    headers: { Authorization: `Convex ${process.env.CONVEX_SELF_HOSTED_ADMIN_KEY}` },
  });
  if (!answer.ok) throw new Error(`the server's function log answered ${answer.status}: ${await answer.text()}`);
  const { entries, newCursor } = await answer.json();
  return { runs: entries.filter((entry) => entry.kind === "Completion"), cursor: newCursor };
}

/** The runs logged since `cursor` once `done` says they are all in, waiting for scheduled ones. */
async function runsOnceIn(cursor, done) {
  const runs = [];
  const until = Date.now() + SCHEDULED_WAIT_MS;
  for (;;) {
    const read = await logSince(cursor);
    runs.push(...read.runs);
    cursor = read.cursor;
    if (done(runs)) return { runs, cursor };
    if (Date.now() > until) {
      const logged = [...new Set(runs.map((each) => `${each.identifier}${each.error ? ` (${each.error})` : ""}`))].join("\n");
      throw new Error(`the minute's runs weren't all logged within ${SCHEDULED_WAIT_MS / 1000}s; these were:\n${logged}`);
    }
    await sleep(ASK_MS);
  }
}

/** Documents and bytes `runs` read, summed. Pure. */
function readsOf(runs) {
  const counted = runs.filter((run) => COUNTED.includes(run.identifier));
  // A league its scorer couldn't score logs why and reads less: a figure from it would be too small.
  for (const run of counted) {
    const failure = run.error ?? run.logLines.find((line) => String(line).includes("[ERROR]"));
    if (failure) throw new Error(`${run.identifier} failed: ${failure}`);
  }
  return counted.reduce(
    (sum, { usageStats }) => ({ documents: sum.documents + usageStats.databaseReadDocuments, bytes: sum.bytes + usageStats.databaseReadBytes }),
    { documents: 0, bytes: 0 },
  );
}

const run = async (fn, args = {}) => JSON.parse((await convex(["run", fn, JSON.stringify(args)])) || "null");

/** One minute's reads, for the first league alone and for every league. */
async function minute(cursor, gameweek, firstLeague) {
  const now = Date.now();
  const before = await logSince(cursor); // the setup's own runs, not counted
  await run(LIVE, { now });
  await run(SCORE_LEAGUE, { leagueId: firstLeague, gameweeks: [gameweek] });
  const one = await runsOnceIn(before.cursor, (runs) => runs.some((each) => each.identifier === SCORE_LEAGUE));
  await run(LIVE, { now });
  await run(SCORE_EVERY_LEAGUE, { gameweeks: [gameweek] });
  const all = await runsOnceIn(one.cursor, (runs) => runs.filter((each) => each.identifier === SCORE_LEAGUE).length === LEAGUE_SIZES.length);
  return { one: readsOf(one.runs), all: readsOf(all.runs), cursor: all.cursor };
}

const megabytes = (bytes) => `${(bytes / 1e6).toFixed(2)} MB`;
const gigabytes = (bytes) => `${(bytes / 1e9).toFixed(1)} GB`;

/** One line of the figures: a minute's documents and bytes, and the bytes over a month. Pure. */
function figureLine(label, { documents, bytes }) {
  return `${label.padEnd(34)} ${String(documents).padStart(7)} documents  ${megabytes(bytes).padStart(10)} a minute  ${gigabytes(bytes * LIVE_MINUTES_PER_MONTH).padStart(8)} a month`;
}

async function measure() {
  if (!process.env.CONVEX_SELF_HOSTED_URL) throw new Error("run it as `npm run live-reads`, which starts the throwaway Convex server first");
  const fake = await startFakeWorld();
  try {
    const [appPort] = await freePorts();
    await serverWithFootball(fake, localUrl(appPort));
    console.error(`Squads filled with ${await run("e2e/liveReads:fillSquads")} made-up men`);
    const leagues = [];
    for (const teams of LEAGUE_SIZES) leagues.push(await run("e2e/liveReads:seedLeague", { teams }));
    console.error(`${leagues.length} leagues drafting`);
    const until = Date.now() + DRAFT_WAIT_MS;
    for (const leagueId of leagues) {
      while (!(await run("e2e/draftedLeague:isDrafted", { leagueId }))) {
        if (Date.now() > until) throw new Error(`the leagues' drafts didn't end within ${DRAFT_WAIT_MS / 60_000} minutes`);
        await sleep(ASK_MS);
      }
    }
    console.error("Drafted; beginning the gameweek");
    const { gameweek, fixtureCodes } = await run("e2e/liveReads:beginGameweek");
    let { cursor } = await logSince(0);
    const lines = [`Gameweek ${gameweek}, ${fixtureCodes.length} matches; ${LEAGUE_SIZES.length} leagues of ${LEAGUE_SIZES.join(", ")} teams; a month is ${LIVE_MINUTES_PER_MONTH} live minutes`];
    for (const played of [EARLY, MOST]) {
      await run("e2e/liveReads:playLive", { fixtureCodes: fixtureCodes.slice(0, played) });
      const read = await minute(cursor, gameweek, leagues[0]);
      cursor = read.cursor;
      lines.push(figureLine(`${played} matches on, one league:`, read.one), figureLine(`${played} matches on, ${LEAGUE_SIZES.length} leagues:`, read.all));
      if (played === EARLY) lines.push("");
    }
    console.log(lines.join("\n"));
  } finally {
    await fake.close();
  }
}

if (ranDirectly(import.meta.url)) {
  await measure().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
