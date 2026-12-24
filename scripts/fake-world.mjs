// The fake outside world for an e2e run (#2288, spec/20, S20.17): the one server a throwaway Convex
// server's OUTSIDE_WORLD_URL points at (convex/outbound/outsideWorld.ts), so the run reaches no real
// feed and sends no real email. Each ask arrives as `/<real host>/<path>`:
// - Sportmonks' reads of the Premier League answer with the season in tests/support/recorded/ (the
//   league, its squads, its schedule, an empty table) and gameweek 6's one match held whole, Hull v Everton
//   (gw6.payloads.ts there says what they hold, and that they are not read from Sportmonks). Every
//   kickoff is moved so gameweek 6's deadline falls when the run asks (`deadlineAt`, the run's start
//   unless given); its matches are over already and every later gameweek's still to come.
// - The positions read answers from sportmonks-positions.json (positions.payloads.ts says what it
//   holds: four clubs' men with positions, four of Newcastle's matches last season), whose men join
//   the squads, and sportmonks-gw6-positions.json, the season's other men, each with the position
//   FPL's feed gave him in the recordings the season was made from (fpl-gw6-bootstrap.json,
//   fpl-bootstrap-static.json), NOT READ FROM SPORTMONKS. So every man has a position, and an e2e
//   league of four has enough of each to draft. A line-ups read answers with the matches asked for
//   that are recorded whole, Hull v Everton among them.
// - Resend's send is caught, not sent: `GET /_fake/emails` lists every one caught, newest last, in
//   the shape scripts/sign-in-inbox.mjs's `newestMatch` reads, so a test opens its sign-in link. A
//   send whose body isn't a JSON object answers 400 and is kept as a miss (below).
// - Anything else, Scotland and Anthropic among them, answers 404 naming the address, and is kept:
//   `GET /_fake/misses` lists them, so a run can fail on a read nobody recorded rather than pass
//   on an empty answer.
//
// Usage: node scripts/fake-world.mjs [port]   prints its address, and runs until stopped.

import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { SM_STATE } from "../convex/football/sportmonks/sportmonksIds.ts";
import {
  leagueSeasonsUrl,
  leagueUrl,
  lineupsUrl,
  liveFixturesUrl,
  liveStandingsUrl,
  POSITIONS_SQUAD_INCLUDES,
  scheduleUrl,
  seasonTeamsUrl,
  standingsUrl,
  teamSheetsUrl,
} from "../convex/football/sportmonks/sportmonksUrls.ts";
import { MINUTE_MS, SECOND_MS } from "../convex/shared/time.ts";
import { CHECKOUT, ranDirectly } from "./thisScript.mjs";

const RECORDED = join(CHECKOUT, "tests", "support", "recorded");
const readRecorded = (file) => JSON.parse(readFileSync(join(RECORDED, file), "utf8"));

/** The gameweek the run is played in, the one with a match recorded whole. */
export const RECORDED_GAMEWEEK = 6;
/** How long before a gameweek's first kickoff its deadline falls: every new league's rule. A copy of
 *  DEFAULT_DEADLINE_RULE in convex/gameweeks/deadline.ts, which plain node can't import: it imports its
 *  neighbours with no extension. tests/scripts/fake-world.test.mjs holds the two equal. */
export const DEADLINE_BEFORE_KICKOFF_MS = 15 * MINUTE_MS;

/** Where the fake's own lists are read, clear of any real host. */
export const FAKE_PATH = "/_fake";

const RESEND_HOST = "api.resend.com";

const kickoffMs = (match) => match.starting_at_timestamp * SECOND_MS;

/** The season, its schedule as it stood at gameweek 6: every later gameweek's matches not yet played.
 *  Its squads hold the positions read's men too, as the squad read sends them, without positions. */
function recordedSeason() {
  const { league, teams, schedule } = readRecorded("sportmonks-gw6-season.json");
  for (const round of schedule.flatMap((stage) => stage.rounds)) {
    if (Number(round.name) <= RECORDED_GAMEWEEK) continue;
    for (const match of round.fixtures) Object.assign(match, { state_id: SM_STATE.notStarted, scores: [] });
  }
  const placed = readRecorded("sportmonks-positions.json");
  for (const team of teams) {
    const held = new Set(team.players.map(({ player_id }) => player_id));
    for (const { player_id, player } of placed.teams.find(({ id }) => id === team.id)?.players ?? []) {
      if (held.has(player_id)) continue;
      const { position, detailedposition, ...himself } = player;
      team.players.push({ player_id, team_id: team.id, player: himself });
    }
  }
  return { league, teams, schedule, placed };
}

/** The positions read's squads: each man in the season's, with his position from
 *  sportmonks-positions.json or, for the rest, sportmonks-gw6-positions.json. */
function placedSquads(teams, placed) {
  const placedMen = new Map(
    [...readRecorded("sportmonks-gw6-positions.json").teams, ...placed.teams].flatMap((team) => team.players.map((man) => [man.player_id, man])),
  );
  return teams.map(({ id, name, short_code, players }) => ({ id, name, short_code, players: players.map((man) => placedMen.get(man.player_id) ?? man) }));
}

/** The played matches recorded with their line-ups, by id: last season's four of Newcastle's, and Hull v Everton. */
function recordedLineups(placed, match) {
  return new Map([...placed.matches, ...match].map((each) => [each.id, each]));
}

/** The positions read's ask for `url`'s matches' line-ups, answered with those of them recorded, as
 *  Sportmonks sends only the matches it holds; undefined for any other address. */
function lineupsAnswer(url, lineups) {
  const ids = /\/fixtures\/multi\/([\d,]+)\?/.exec(url)?.[1].split(",").map(Number);
  if (ids === undefined || lineupsUrl(ids) !== url) return undefined;
  return ids.flatMap((id) => lineups.get(id) ?? []);
}

/** Gameweek 6's deadline as recorded, in ms: the moment `deadlineAt` moves. */
function recordedDeadline(schedule) {
  const { fixtures } = schedule.flatMap((stage) => stage.rounds).find((round) => Number(round.name) === RECORDED_GAMEWEEK);
  return Math.min(...fixtures.map(kickoffMs)) - DEADLINE_BEFORE_KICKOFF_MS;
}

/** Every recorded answer's `data`, by the address the site asks for it at, its times unmoved. */
function recordedAnswers({ league, teams, schedule, placed }, match) {
  const ids = match.map(({ id }) => id);
  const thisSeason = league.currentseason.id;
  const lastSeasons = Object.entries(placed.schedules).filter(([season]) => Number(season) !== thisSeason);
  return new Map([
    [leagueUrl(league.id), league],
    [seasonTeamsUrl(thisSeason, 1), teams],
    [scheduleUrl(thisSeason), schedule],
    // No Premier League table is recorded, live or not: an empty one, so neither read stores one.
    [standingsUrl(thisSeason), []],
    [liveStandingsUrl(league.id), []],
    ...[liveFixturesUrl(ids), teamSheetsUrl(ids)].map((url) => [url, match]),
    // The positions read's: the league with its seasons, last season's schedule, and the squads with positions.
    [leagueSeasonsUrl(league.id), placed.league],
    ...lastSeasons.map(([season, stages]) => [scheduleUrl(Number(season)), stages]),
    [seasonTeamsUrl(thisSeason, 1, POSITIONS_SQUAD_INCLUDES), placedSquads(teams, placed)],
  ]);
}

/** Sportmonks' "2026-10-11 13:00:00", UTC, `byMs` later. */
const movedKickoff = (value, byMs) =>
  new Date(Date.parse(`${value.replace(" ", "T")}Z`) + byMs).toISOString().replace("T", " ").replace(/\.\d+Z$/, "");

/** A copy of `payload` with every kickoff in it, sent both as a time and as seconds, moved by `byMs`; an
 *  empty one stays empty. No other time in it moves, such as a player's birth date. */
export function shiftTimes(payload, byMs) {
  if (Array.isArray(payload)) return payload.map((each) => shiftTimes(each, byMs));
  if (payload === null || typeof payload !== "object") return payload;
  return Object.fromEntries(
    Object.entries(payload).map(([key, value]) => {
      if (key === "starting_at" && typeof value === "string") return [key, movedKickoff(value, byMs)];
      if (key === "starting_at_timestamp" && typeof value === "number") return [key, value + Math.round(byMs / SECOND_MS)];
      return [key, shiftTimes(value, byMs)];
    }),
  );
}

/** One caught email as `newestMatch` reads it: `to` a list, `created_at` when it was caught. */
function caughtEmail(body, caughtAt) {
  const to = Array.isArray(body.to) ? body.to : [body.to];
  return { to, from: body.from, subject: body.subject, text: body.text, created_at: new Date(caughtAt).toISOString() };
}

const json = (response, status, body) => {
  response.writeHead(status, { "Content-Type": "application/json" });
  response.end(JSON.stringify(body));
};

/** `text` read as a JSON object, or null when it isn't one (not JSON, or `null`, a list, a number). */
function jsonObject(text) {
  try {
    const value = JSON.parse(text);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

async function bodyOf(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * Starts the fake on `port` (0 picks a free one). `deadlineAt` (ms) is when gameweek 6's deadline
 * falls, the run's start unless given; `now` is the tests'. Resolves to its address, the emails
 * caught and the addresses missed so far, and `close`.
 */
export async function startFakeWorld({ port = 0, deadlineAt, now = Date.now } = {}) {
  const season = recordedSeason();
  const { data: match } = readRecorded("sportmonks-gw6-match.json");
  const answers = recordedAnswers(season, match);
  const lineups = recordedLineups(season.placed, match);
  const byMs = (deadlineAt ?? now()) - recordedDeadline(season.schedule);
  const emails = [];
  const misses = [];

  const server = createServer(async (request, response) => {
    const address = new URL(request.url, "http://fake");
    if (address.pathname === `${FAKE_PATH}/emails`) return json(response, 200, emails);
    if (address.pathname === `${FAKE_PATH}/misses`) return json(response, 200, misses);
    const [, host, ...rest] = address.pathname.split("/");
    const pathAndQuery = `/${rest.join("/")}${address.search}`;
    const asked = `${request.method} https://${host}${pathAndQuery}`;
    if (request.method === "POST" && host === RESEND_HOST && pathAndQuery === "/emails") {
      const body = jsonObject(await bodyOf(request));
      if (body === null) {
        const malformed = `${asked}, its body not a JSON object`;
        misses.push(malformed);
        return json(response, 400, { error: `the fake outside world caught ${malformed}` });
      }
      emails.push(caughtEmail(body, now()));
      return json(response, 200, { id: `fake-email-${emails.length}` });
    }
    const url = `https://${host}${pathAndQuery}`;
    const data = request.method === "GET" ? (answers.get(url) ?? lineupsAnswer(url, lineups)) : undefined;
    if (data !== undefined) return json(response, 200, { data: shiftTimes(data, byMs) });
    misses.push(asked);
    return json(response, 404, { error: `the fake outside world has no recording of ${asked}` });
  });

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    emails: () => structuredClone(emails),
    misses: () => [...misses],
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

if (ranDirectly(import.meta.url)) {
  const port = process.argv[2] === undefined ? 0 : Number(process.argv[2]);
  const fake = await startFakeWorld({ port });
  console.log(fake.url);
}
