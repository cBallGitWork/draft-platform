// What the recorder reads and saves: each read of a poll, failed or not, and the start's one read
// of the match for its kickoff time. Running it over a match is tested in record-match.test.mjs.
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { SM_STATE } from "../../convex/football/sportmonks/sportmonksIds.ts";
import { liveFixturesUrl, teamSheetsUrl } from "../../convex/football/sportmonks/sportmonksUrls.ts";
import { poll, record, SAVED_TEXT_LIMIT } from "../../scripts/record-match.mjs";
import { matchState, summaryLine } from "../../scripts/record-match-summary.mjs";
import { bodyOf, HULL_EVERTON, KICKOFF, TOKEN } from "../support/scripts/recordMatch.harness.mjs";

// Pinned here, not imported, so a change to the recorder's timings fails a test.
const GIVE_UP = 4 * 60 * 60_000;
const MATCH_URL = liveFixturesUrl([HULL_EVERTON]);
const SHEETS_URL = teamSheetsUrl([HULL_EVERTON]);
const NEVER_MADE = join(tmpdir(), "record-match-never-made");

test("a refused read is saved with why, and the reads before it are kept", async () => {
  const match = { id: HULL_EVERTON, state_id: SM_STATE.notStarted };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => {
      if (url === SHEETS_URL) return new Response("Forbidden", { status: 403 });
      return Response.json(bodyOf(match));
    }),
  );

  const saved = await poll(HULL_EVERTON, TOKEN, 0);

  expect(saved.reads.map((read) => read.kind)).toEqual(["match", "teamSheets"]);
  expect(saved.reads[1].error).toBe(`${SHEETS_URL} answered 403`);
  expect(saved.reads[0].body.data).toEqual([match]);
  expect(matchState(saved)).toBe(SM_STATE.notStarted);
  expect(summaryLine(saved)).toContain(`teamSheets FAILED: ${SHEETS_URL} answered 403`);
  expect(saved.reads[1].answer).toEqual({ status: 403, contentType: "text/plain;charset=UTF-8", text: "Forbidden" });
  expect(saved.reads[0]).not.toHaveProperty("answer");
});

test(`a failed answer's text is kept up to ${SAVED_TEXT_LIMIT} characters`, async () => {
  const page = "x".repeat(SAVED_TEXT_LIMIT + 1);
  vi.stubGlobal("fetch", vi.fn(async () => new Response(page, { status: 503, headers: { "content-type": "text/html" } })));

  const [match] = (await poll(HULL_EVERTON, TOKEN, 0)).reads;

  expect(match.answer).toEqual({
    status: 503,
    contentType: "text/html",
    text: page.slice(0, SAVED_TEXT_LIMIT),
    fullLength: SAVED_TEXT_LIMIT + 1,
  });
});

test("an OK answer that is not JSON is saved as a failed read, with what came back", async () => {
  const page = "<html>Access denied</html>";
  vi.stubGlobal("fetch", vi.fn(async () => new Response(page, { status: 200, headers: { "content-type": "text/html" } })));

  const [match] = (await poll(HULL_EVERTON, TOKEN, 0)).reads;

  expect(match.error.startsWith(`${MATCH_URL} answered with no JSON: `)).toBe(true);
  expect(match).not.toHaveProperty("body");
  expect(match.answer).toEqual({ status: 200, contentType: "text/html", text: page });
});

/** A fake feed whose match reads answer `match`; counts its reads. */
function matchFeed(match) {
  const fetch = vi.fn(async () => Response.json(bodyOf(match)));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test("a match that answers with no kickoff time stops the recorder at once, saying so", async () => {
  const fetch = matchFeed({ id: HULL_EVERTON, state_id: SM_STATE.notStarted });

  await expect(record(HULL_EVERTON, NEVER_MADE, TOKEN)).rejects.toThrow(
    `${MATCH_URL} answered with no kickoff time`,
  );
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("started four hours or more after kickoff, the recorder stops at once: too long ago to record", async () => {
  vi.useFakeTimers({ now: KICKOFF + GIVE_UP });
  const fetch = matchFeed({ id: HULL_EVERTON, starting_at_timestamp: KICKOFF / 1000 });

  await expect(record(HULL_EVERTON, NEVER_MADE, TOKEN)).rejects.toThrow(
    `fixture ${HULL_EVERTON} kicked off at ${new Date(KICKOFF).toString()}: too long ago to record`,
  );
  expect(fetch).toHaveBeenCalledTimes(1);
});

/** What Node's fetch throws when the network fails: a bare "fetch failed", the reason on `cause`. */
const networkFailure = (code) => new TypeError("fetch failed", { cause: Object.assign(new Error(`connect ${code}`), { code }) });

test("a read that failed underneath is saved with its cause, and sums up with it", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url) => {
      if (url === MATCH_URL) throw networkFailure("ENOTFOUND");
      return Response.json(bodyOf({ id: HULL_EVERTON }));
    }),
  );

  const saved = await poll(HULL_EVERTON, TOKEN, 0);

  expect(saved.reads[0]).toMatchObject({ error: "fetch failed", cause: "ENOTFOUND" });
  expect(saved.reads[1]).not.toHaveProperty("cause");
  expect(summaryLine(saved)).toContain("match FAILED: fetch failed (ENOTFOUND)  |  named 0+0");
});

test("when the start-up kickoff read fails, the recorder stops at once, naming the URL and the cause", async () => {
  const fetch = vi.fn(async () => {
    throw networkFailure("ECONNRESET");
  });
  vi.stubGlobal("fetch", fetch);

  await expect(record(HULL_EVERTON, NEVER_MADE, TOKEN)).rejects.toThrow(
    `${MATCH_URL}: fetch failed (ECONNRESET)`,
  );
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("the token goes in the header alone: no saved poll holds it, nor the plan Sportmonks sends beside the data", async () => {
  const fetch = vi.fn(async (url) =>
    url === SHEETS_URL ? new Response("Forbidden", { status: 403 }) : Response.json({ ...bodyOf({ id: HULL_EVERTON }), subscription: [{ plan: "made up" }] }),
  );
  vi.stubGlobal("fetch", fetch);

  const saved = JSON.stringify(await poll(HULL_EVERTON, TOKEN, 0));

  expect(fetch.mock.calls.map(([, { headers }]) => headers.Authorization)).toEqual([TOKEN, TOKEN]);
  expect(fetch.mock.calls.some(([url]) => url.includes(TOKEN))).toBe(false);
  expect(saved).not.toContain(TOKEN);
  expect(saved).not.toContain("made up");
});
