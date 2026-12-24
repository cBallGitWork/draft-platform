// scripts/fake-world.mjs, the fake outside world an e2e run's throwaway server reaches (spec/20,
// S20.17; #2288), asked as the server asks it: through outsideUrl, with OUTSIDE_WORLD_URL set.

import { afterEach, expect, test, vi } from "vitest";
import { mapSportmonksMatch } from "../../convex/football/sportmonks/sportmonksMatch.ts";
import { SM_STATE } from "../../convex/football/sportmonks/sportmonksIds.ts";
import { labelOf } from "../../convex/football/sportmonks/sportmonksPositions.ts";
import {
  leagueSeasonsUrl,
  leagueUrl,
  lineupsUrl,
  liveFixturesUrl,
  POSITIONS_SQUAD_INCLUDES,
  scheduleUrl,
  seasonTeamsUrl,
  teamSheetsUrl,
} from "../../convex/football/sportmonks/sportmonksUrls.ts";
import { SEEDED_MANAGERS } from "../../convex/e2e/seed.ts";
import { areasOf } from "../../convex/lineup/pitch.ts";
import { labelPositions } from "../../convex/positions/positionTables.ts";
import { areaMinimumsOf, FIRST_RULES } from "../../convex/rules/firstRules.ts";
import { squadMaximumFor, STARTING_SQUAD_MAXIMUMS } from "../../convex/rules/squadMaximums.ts";
import { DEFAULT_DEADLINE_RULE } from "../../convex/gameweeks/deadline.ts";
import { OUTSIDE_WORLD_SETTING } from "../../convex/outbound/deploymentSettings.ts";
import { RESEND_API_URL } from "../../convex/outbound/resend.ts";
import { outsideUrl } from "../../convex/outbound/outsideWorld.ts";
import { PREMIER_LEAGUE } from "../../convex/shared/competitions.ts";
import { HOUR_MS, MINUTE_MS } from "../../convex/shared/time.ts";
import { DEADLINE_BEFORE_KICKOFF_MS, FAKE_PATH, RECORDED_GAMEWEEK, shiftTimes, startFakeWorld } from "../../scripts/fake-world.mjs";
import { MATCH, recordedMatch } from "../support/recorded/gw6.payloads.ts";
import { SHEET } from "../support/recorded/positions.payloads.ts";
import { FIXTURE_CODE, recordedSeason } from "../support/recorded/season.payloads.ts";
import { linkIn, newestMatch } from "../../scripts/sign-in-inbox.mjs";

// Arsenal v Leeds, gameweek 6's first kickoff in the recording.
const RECORDED_FIRST_KICKOFF = Date.parse("2026-10-10T11:30:00Z");
const HULL_EVERTON = MATCH.hullEverton.code;
const THIS_SEASON = recordedSeason().league.currentseason.id;
const SCOTLAND = 501;

const RUN_START = Date.parse("2026-11-16T09:00:00Z");
const SITE = "http://127.0.0.1:5999";

let fake;
afterEach(async () => {
  await fake?.close();
  fake = undefined;
});

async function started(options = {}) {
  fake = await startFakeWorld({ now: () => RUN_START, ...options });
  vi.stubEnv(OUTSIDE_WORLD_SETTING, fake.url);
  return fake;
}

const read = async (url) => {
  const response = await fetch(outsideUrl(url));
  return { status: response.status, body: await response.json() };
};

const kickoffOf = (match) => match.starting_at_timestamp * 1000;
const roundsOf = (schedule) => schedule.flatMap((stage) => stage.rounds);

test("S20.17: the season's three reads answer, gameweek 6's deadline moved to the run's start", async () => {
  await started();
  const league = await read(leagueUrl(PREMIER_LEAGUE));
  expect(league.status).toBe(200);
  expect(league.body.data.currentseason.id).toBe(THIS_SEASON);
  expect((await read(seasonTeamsUrl(THIS_SEASON, 1))).body.data).toHaveLength(20);

  const rounds = roundsOf((await read(scheduleUrl(THIS_SEASON))).body.data);
  const gameweek = rounds.find((round) => round.name === String(RECORDED_GAMEWEEK));
  expect(Math.min(...gameweek.fixtures.map(kickoffOf))).toBe(RUN_START + DEADLINE_BEFORE_KICKOFF_MS);
  // Each kickoff is sent twice, and both say the same.
  const [match] = gameweek.fixtures;
  expect(Date.parse(`${match.starting_at.replace(" ", "T")}Z`)).toBe(kickoffOf(match));
});

test("S20.17: every gameweek after the one the run plays is still to come", async () => {
  await started();
  const rounds = roundsOf((await read(scheduleUrl(THIS_SEASON))).body.data);
  const statesOf = (gameweek) => new Set(rounds.find((round) => round.name === String(gameweek)).fixtures.map((match) => match.state_id));
  expect(statesOf(RECORDED_GAMEWEEK)).toEqual(new Set([SM_STATE.fullTime]));
  expect(statesOf(RECORDED_GAMEWEEK + 1)).toEqual(new Set([SM_STATE.notStarted]));
});

test("S20.17, S04.34: the positions read gives every man in the squads a position", async () => {
  await started();
  const squads = (await read(seasonTeamsUrl(THIS_SEASON, 1))).body.data;
  const placed = (await read(seasonTeamsUrl(THIS_SEASON, 1, POSITIONS_SQUAD_INCLUDES))).body.data;
  const men = (teams) => teams.flatMap((team) => team.players.map(({ player_id }) => player_id)).sort();
  expect(men(placed)).toEqual(men(squads));
  const unplaced = placed.flatMap((team) => team.players).filter(({ player }) => labelPositions(labelOf(player) ?? "") === null);
  expect(unplaced).toEqual([]);
  expect((await read(leagueSeasonsUrl(PREMIER_LEAGUE))).body.data.seasons.length).toBeGreaterThan(1);
  expect(fake.misses()).toEqual([]);
});

test("S20.17, S03.13: the squads hold enough men in each area for a seeded league of four to fill its squads", async () => {
  await started();
  const placed = (await read(seasonTeamsUrl(THIS_SEASON, 1, POSITIONS_SQUAD_INCLUDES))).body.data;
  const men = placed.flatMap((team) => team.players).map(({ player }) => areasOf(labelPositions(labelOf(player)) ?? []));
  const maximum = squadMaximumFor(STARTING_SQUAD_MAXIMUMS, SEEDED_MANAGERS);
  expect(men.length).toBeGreaterThanOrEqual(SEEDED_MANAGERS * maximum);
  for (const [area, minimum] of Object.entries(areaMinimumsOf(FIRST_RULES))) {
    expect(men.filter((areas) => areas.includes(area)).length, area).toBeGreaterThanOrEqual(SEEDED_MANAGERS * minimum);
  }
});

test("S20.17: a line-ups read answers with the matches asked for that are recorded whole, and misses nothing", async () => {
  await started();
  const unrecorded = FIXTURE_CODE.arsenalVCoventry;
  const { status, body } = await read(lineupsUrl([unrecorded, HULL_EVERTON, SHEET.newcastleOct]));
  expect(status).toBe(200);
  expect(body.data.map(({ id }) => id)).toEqual([HULL_EVERTON, SHEET.newcastleOct]);
  expect(body.data[0].lineups).toEqual(recordedMatch().lineups);
  expect(fake.misses()).toEqual([]);
});

test("the fake's deadline is every new league's own", () => {
  expect(DEADLINE_BEFORE_KICKOFF_MS).toBe(DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS);
});

test("S20.17: the deadline falls when the run asks, with every kickoff the same time after it", async () => {
  const deadlineAt = RUN_START + 2 * HOUR_MS;
  await started({ deadlineAt });
  const { body } = await read(liveFixturesUrl([HULL_EVERTON]));
  const movedBy = deadlineAt + DEADLINE_BEFORE_KICKOFF_MS - RECORDED_FIRST_KICKOFF;
  expect(kickoffOf(body.data[0]) - kickoffOf(recordedMatch())).toBe(movedBy);
});

test("S20.17: a match and its team sheets replay as the site reads them, only the kickoff moved", async () => {
  await started();
  const live = await read(liveFixturesUrl([HULL_EVERTON]));
  expect(live.status).toBe(200);
  expect(mapSportmonksMatch(live.body.data[0])).toEqual(mapSportmonksMatch(recordedMatch()));
  expect((await read(teamSheetsUrl([HULL_EVERTON]))).body).toEqual(live.body);
});

test("only a kickoff moves; a birth date, or a kickoff not set yet, stays as recorded", () => {
  const sent = [{ date_of_birth: "2001-09-05", starting_at: null }, { starting_at: "2026-10-11 13:00:00", starting_at_timestamp: 1_791_723_600 }];
  expect(shiftTimes(sent, HOUR_MS)).toEqual([sent[0], { starting_at: "2026-10-11 14:00:00", starting_at_timestamp: 1_791_727_200 }]);
});

test("S20.17: an address with no recording answers 404 naming it, and is listed as missed", async () => {
  await started();
  const missed = await read(leagueUrl(SCOTLAND));
  expect(missed.status).toBe(404);
  expect(missed.body.error).toContain(leagueUrl(SCOTLAND));
  // Known in part is not recorded: a second page of squads.
  expect((await read(seasonTeamsUrl(THIS_SEASON, 2))).status).toBe(404);
  const anthropic = await fetch(outsideUrl("https://api.anthropic.com/v1/messages"), { method: "POST", body: "{}" });
  expect(anthropic.status).toBe(404);
  expect(fake.misses()).toEqual([`GET ${leagueUrl(SCOTLAND)}`, `GET ${seasonTeamsUrl(THIS_SEASON, 2)}`, "POST https://api.anthropic.com/v1/messages"]);
  expect(await (await fetch(`${fake.url}${FAKE_PATH}/misses`)).json()).toEqual(fake.misses());
});

test("S20.17: an email sent through Resend is caught, not sent, and its sign-in link read back", async () => {
  await started();
  const to = "manager1@e2e.test";
  const sent = await fetch(outsideUrl(`${RESEND_API_URL}/emails`), {
    method: "POST",
    headers: { Authorization: "Bearer re_fake", "Content-Type": "application/json" },
    body: JSON.stringify({ from: "Draft <signin@e2e.test>", to, subject: "Your link to sign in, 16 Nov", text: `Sign in: ${SITE}/?code=123` }),
  });
  expect(sent.status).toBe(200);
  expect((await sent.json()).id).toBeTruthy();

  const emails = await (await fetch(`${fake.url}${FAKE_PATH}/emails`)).json();
  expect(emails).toEqual(fake.emails());
  const email = newestMatch(emails, { to, subject: "Your link to sign in", since: RUN_START });
  expect(linkIn(email.text, SITE)).toBe(`${SITE}/?code=123`);
  expect(fake.misses()).toEqual([]);
});

test("S20.17: a send to Resend with a malformed body answers 400 and is listed as missed, and the fake keeps running", async () => {
  await started();
  const send = (body) => fetch(outsideUrl(`${RESEND_API_URL}/emails`), { method: "POST", body });
  const notJson = await send("{not json");
  expect(notJson.status).toBe(400);
  expect((await notJson.json()).error).toContain("POST https://api.resend.com/emails");
  expect((await send("null")).status).toBe(400);
  expect(fake.emails()).toEqual([]);
  const malformed = "POST https://api.resend.com/emails, its body not a JSON object";
  expect(fake.misses()).toEqual([malformed, malformed]);
  expect((await read(leagueUrl(PREMIER_LEAGUE))).status).toBe(200);
});
