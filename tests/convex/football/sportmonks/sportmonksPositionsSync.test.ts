// The positions read (#1419, #1427; spec/06): Sportmonks' lineups of each competition's played
// matches, last season's and this, filed once on each starter's row of `playerPositions` with
// Sportmonks' label from this season's squads, the admin's say left alone, each competition's run a
// row, and a season's regulars listed for Craig's check (`S06.3`).

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../../convex/_generated/api";
import { leagueSeasonsUrl, lineupsUrl, POSITIONS_SQUAD_INCLUDES, scheduleUrl, seasonTeamsUrl, SPORTMONKS_TOKEN_ENV } from "../../../../convex/football/sportmonks/sportmonksUrls";
import { LINEUPS_WAIT_DAYS, MATCHES_PER_RUN, NO_POSITIONS_COMPETITION, NO_STARTERS_GIVEN_UP_LOG, NO_STARTERS_LOG, REGULAR_STARTS } from "../../../../convex/football/sportmonks/sportmonksPositionsSync";
import type { RawFixture } from "../../../../convex/football/sportmonks/sportmonksRaw";
import { DAY_MS } from "../../../../convex/shared/time";
import { CRON_TRIGGER, PING_URL_ENV } from "../../../../convex/heartbeats/heartbeat";
import { START_WINDOW } from "../../../../convex/positions/positions";
import { asAdmin, heldPositions } from "../../../support/convex/positionsSync.harness";
import { PREMIER_LEAGUE, SCOTTISH } from "../../../support/convex/sportmonks.harness";
import { freshConvex, pendingJobs, silenceConsoleError, SLOW_TEST, type TestConvex } from "../../../support/convex/test.harness";
import { LINEUPS, sportmonksLineupsMatch } from "../../../support/recorded/sportmonksLineups.payloads";

const TOKEN = "test-token";
const LAST_SEASON = { id: 25000, name: "2025/2026" };
const THIS_SEASON = { id: 25598, name: "2026/2027" };
const NOW = Date.parse("2026-11-10T06:00:00Z");
/** A man in this season's squads who has started nothing: a new signing Sportmonks calls a defender. */
const NEW_SIGNING = 3001;
/** How far on the Premier League's ids are from the Scottish ones. */
const PL_IDS = 1_000_000;
const KICKOFF = Date.parse("2025-09-01T11:30:00Z");

/** The recorded match, and two more of last season like it a week apart. */
function playedMatches(): RawFixture[] {
  return [0, 1, 2].map((week) => ({ ...sportmonksLineupsMatch(), id: LINEUPS.match + week, starting_at_timestamp: (KICKOFF + week * 7 * DAY_MS) / 1000 }));
}

/** What Sportmonks answers for one league: its seasons, last season's played matches and one this
 *  season not yet played, their lineups, and this season's squads with their positions. The Premier
 *  League's seasons and matches are the same ones, their ids moved on by `PL_IDS`. */
function leagueBodies(competition: number, matches: RawFixture[], label: string): Record<string, unknown> {
  const [last, current] = [LAST_SEASON, THIS_SEASON].map((season) => ({ ...season, id: season.id + (competition === PREMIER_LEAGUE ? PL_IDS : 0) }));
  const listed = (fixture: RawFixture) => ({ id: fixture.id, state_id: fixture.state_id, starting_at: null, starting_at_timestamp: fixture.starting_at_timestamp });
  const upcoming = { id: 19200001, state_id: 1, starting_at: null, starting_at_timestamp: NOW / 1000 + DAY_MS / 1000 };
  const squadMan = (id: number, position: string, detailed: string | null) => ({
    player_id: id,
    player: { id, name: `Player ${id}`, position: { id: 25, name: position }, detailedposition: detailed === null ? null : { id: 148, name: detailed } },
  });
  return {
    [leagueSeasonsUrl(competition)]: { data: { id: competition, currentseason: current, seasons: [last, current] } },
    [scheduleUrl(last.id)]: { data: [{ id: 1, rounds: [{ id: 1, name: "1", fixtures: matches.map(listed) }] }] },
    [scheduleUrl(current.id)]: { data: [{ id: 2, rounds: [{ id: 2, name: "1", fixtures: [upcoming] }] }] },
    [seasonTeamsUrl(current.id, 1, POSITIONS_SQUAD_INCLUDES)]: {
      data: [{ id: LINEUPS.celtic, name: "Celtic", short_code: "CEL", players: [squadMan(LINEUPS.celtic433[2], "Defender", label), squadMan(NEW_SIGNING, "Defender", null)] }],
      pagination: { has_more: false },
    },
  };
}

const LINEUPS_ASKED = /\/fixtures\/multi\/([\d,]+)\?/;
/** The lineups reads among a fake's calls. */
const lineupsReads = (fake: ReturnType<typeof fakeSportmonks>) => fake.mock.calls.map(([url]) => url).filter((url) => LINEUPS_ASKED.test(url));

/** Sportmonks with both leagues' `matches`, answering any lineups asked for; `refuse` answers 403,
 *  `unfiled` is a match it holds no lineups of, and `label` the first squad man's. */
function fakeSportmonks({ refuse, unfiled, matches = playedMatches(), label = "Centre Back" }: { refuse?: string; unfiled?: number; matches?: RawFixture[]; label?: string } = {}) {
  const premierLeague = matches.map((match) => ({ ...match, id: match.id + PL_IDS }));
  const bodies = { ...leagueBodies(SCOTTISH, matches, label), ...leagueBodies(PREMIER_LEAGUE, premierLeague, label) };
  const sent = new Map([...matches, ...premierLeague].map((match) => [match.id, match.id === unfiled ? { ...match, lineups: [] } : match]));
  return vi.fn(async (url: string, init?: RequestInit) => {
    expect((init?.headers as Record<string, string>).Authorization).toBe(TOKEN);
    if (url === refuse) return Response.json({ message: "You do not have access to this endpoint." }, { status: 403 });
    const asked = LINEUPS_ASKED.exec(url);
    if (asked !== null) return Response.json({ data: asked[1].split(",").map((id) => sent.get(Number(id))) });
    if (!(url in bodies)) throw new Error(`no fake for ${url}`);
    return Response.json(bodies[url]);
  });
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const runs = (t: TestConvex) => t.run((ctx) => ctx.db.query("sportmonksPositionsSyncs").collect());
const rowOf = (t: TestConvex, playerCode: number) =>
  t.run((ctx) => ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", playerCode)).unique());

async function read(t: TestConvex, fake = fakeSportmonks()) {
  vi.stubGlobal("fetch", fake);
  await t.action(internal.football.sportmonks.sportmonksPositionsSync.run, { trigger: "manual" });
  return fake;
}

test("a run files every starter's starts from last season's played matches, each label from this season's squads, and records what it did", async () => {
  const t = freshConvex();
  await read(t);

  const [run] = await runs(t);
  expect(run).toMatchObject({
    trigger: "manual",
    ranAt: NOW,
    outcome: { ok: true, matchesRead: 3, matchesLeft: 0, startsAdded: 66, labelsReceived: 2, labelsChanged: 2, unknownFormations: [], unknownLabels: [] },
  });
  const cb = await rowOf(t, LINEUPS.celtic433[2]);
  expect(cb?.plLabel).toBe("Centre Back");
  expect(cb?.starts.map((each) => [each.fixtureCode, each.formation, each.line, each.place])).toEqual([
    [LINEUPS.match + 2, "4-3-3", 1, 1],
    [LINEUPS.match + 1, "4-3-3", 1, 1],
    [LINEUPS.match, "4-3-3", 1, 1],
  ]);
  expect(await rowOf(t, LINEUPS.celticBench)).toBeNull();
  expect(await rowOf(t, NEW_SIGNING)).toMatchObject({ plLabel: "Defender", starts: [] });
});

test("a run again reads no match it has filed, and adds nothing", async () => {
  const t = freshConvex();
  await read(t);
  const fake = await read(t);

  expect(lineupsReads(fake)).toEqual([]);
  const [, again] = await runs(t);
  expect(again.outcome).toMatchObject({ ok: true, matchesRead: 0, startsAdded: 0, labelsChanged: 0 });
  expect((await rowOf(t, LINEUPS.celtic433[2]))?.starts).toHaveLength(3);
});

test("a match filed twice, as by two runs at once, is filed once", async () => {
  const t = freshConvex();
  const start = { fixtureCode: LINEUPS.match, kickoff: KICKOFF, formation: "4-3-3", line: 1, place: 0 };
  const matches = [{ fixtureCode: LINEUPS.match, season: 2025, starts: [{ playerCode: NEW_SIGNING, start }] }];
  const file = () => t.mutation(internal.football.sportmonks.sportmonksPositionsSync.recordStarts, { matches });

  expect(await file()).toBe(1);
  expect(await file()).toBe(0);
  expect(await rowOf(t, NEW_SIGNING)).toMatchObject({ starts: [start], startsBySeason: [{ season: 2025, starts: 1 }] });
});

const lineupsRead = (t: TestConvex) => t.run(async (ctx) => (await ctx.db.query("sportmonksLineupsRead").collect()).map((each) => each.fixtureCode).sort());

test("a played match whose lineups come back with no starters is logged and left to read again", async () => {
  vi.setSystemTime(KICKOFF + (LINEUPS_WAIT_DAYS - 1) * DAY_MS);
  const t = freshConvex();
  const logged = silenceConsoleError();
  await read(t, fakeSportmonks({ unfiled: LINEUPS.match }));

  expect(logged).toHaveBeenCalledWith(`${NO_STARTERS_LOG}: ${LINEUPS.match}`);
  expect(await lineupsRead(t)).toEqual([LINEUPS.match + 1, LINEUPS.match + 2]);
  expect((await rowOf(t, LINEUPS.celtic433[2]))?.starts).toHaveLength(2);
});

test("a played match still with no starters a week after kickoff, such as an awarded one, is marked read with none and logged once", async () => {
  const t = freshConvex();
  const logged = silenceConsoleError();
  await read(t, fakeSportmonks({ unfiled: LINEUPS.match }));

  expect(logged).toHaveBeenCalledTimes(1);
  expect(logged).toHaveBeenCalledWith(`${NO_STARTERS_GIVEN_UP_LOG}: ${LINEUPS.match}`);
  expect(await lineupsRead(t)).toEqual([LINEUPS.match, LINEUPS.match + 1, LINEUPS.match + 2]);
  expect((await rowOf(t, LINEUPS.celtic433[2]))?.starts).toHaveLength(2);

  const fake = await read(t, fakeSportmonks({ unfiled: LINEUPS.match }));
  expect(lineupsReads(fake)).toEqual([]);
  expect(logged).toHaveBeenCalledTimes(1);
  const [, again] = await runs(t);
  expect(again.outcome).toMatchObject({ ok: true, matchesRead: 0, matchesLeft: 0 });
});

test("a refused read is a failed run on record, and nothing is filed", async () => {
  const t = freshConvex();
  silenceConsoleError();
  await read(t, fakeSportmonks({ refuse: lineupsUrl(playedMatches().map((match) => match.id)) }));

  const [run] = await runs(t);
  expect(run.outcome).toMatchObject({ ok: false, error: expect.stringContaining("answered 403") });
  expect(await t.run((ctx) => ctx.db.query("sportmonksLineupsRead").collect())).toEqual([]);
});

// The daily read's heartbeat (#1554): pinged once the cron's last run is done, never by hand.
test("the cron's run that leaves no match to read schedules the heartbeat; a run by hand none", async () => {
  vi.stubEnv(PING_URL_ENV, "https://hc-ping.com/ping-key");
  const beat = internal.heartbeats.heartbeat.beat;
  const byHand = freshConvex();
  await read(byHand);
  expect(await pendingJobs(byHand, beat)).toEqual([]);

  const t = freshConvex();
  vi.stubGlobal("fetch", fakeSportmonks());
  await t.action(internal.football.sportmonks.sportmonksPositionsSync.run, { trigger: CRON_TRIGGER });
  expect((await pendingJobs(t, beat)).map((job) => job.args)).toEqual([[{ check: "sportmonksPositions" }]]);
});

test("where the deployment has no token, a run reads nothing and writes no row", async () => {
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, "");
  const t = freshConvex();
  const fake = await read(t);

  expect(fake).not.toHaveBeenCalled();
  expect(await runs(t)).toEqual([]);
});

/** `count` played matches of last season, a day apart. */
const seasonOf = (count: number) => Array.from({ length: count }, (_, day) => ({ ...sportmonksLineupsMatch(), id: LINEUPS.match + day, starting_at_timestamp: (KICKOFF + day * DAY_MS) / 1000 }));

test("S06.3 last season's regulars list each man with enough starts, his club and his positions, for Craig's check, however many he has started since", async () => {
  const t = freshConvex();
  await read(t, fakeSportmonks({ matches: seasonOf(REGULAR_STARTS) }));
  const RASKIN = LINEUPS.rangers4231[5];
  await t.run(async (ctx) => {
    await ctx.db.insert("clubs", { code: LINEUPS.rangers, name: "Rangers", shortName: "RAN" });
    await ctx.db.insert("players", { code: RASKIN, name: "Raskin", fullName: "Nicolas Raskin", clubCode: LINEUPS.rangers });
  });
  const { starts } = (await rowOf(t, RASKIN))!;
  const thisSeason = Array.from({ length: START_WINDOW }, (_, n) => ({
    fixtureCode: n,
    season: 2026,
    starts: [{ playerCode: RASKIN, start: { ...starts[0], fixtureCode: n, kickoff: NOW + n } }],
  }));
  await t.mutation(internal.football.sportmonks.sportmonksPositionsSync.recordStarts, { matches: thisSeason });

  const regulars = await t.query(internal.football.sportmonks.sportmonksPositionsSync.regulars, { season: 2025 });
  expect(regulars).toHaveLength(22);
  expect(regulars).toContainEqual({ playerCode: RASKIN, name: "Raskin", club: "Rangers", starts: REGULAR_STARTS, positions: ["CDM"], label: null });
});

// What the site makes of the read (spec/06), the admin's say beside it.
const CB = LINEUPS.celtic433[2];
const CDM = LINEUPS.rangers4231[5];

test("S06.2 S06.3 S06.4 each man plays on Sportmonks' label until the admin approves his starts' positions: a 4-2-3-1's deepest midfielder DM, a 4-3-3's CM", async () => {
  const t = freshConvex();
  await read(t);
  const admin = await asAdmin(t);

  expect(await heldPositions(t, CB)).toEqual({ CB: "label?" });
  expect(await heldPositions(t, NEW_SIGNING)).toEqual({ CB: "label?", FB: "label?" });
  expect(await heldPositions(t, CDM)).toEqual({});
  for (const code of [CDM, LINEUPS.celtic433[5]]) await admin.mutation(api.positions.playerPositions.approvePlayer, { code });
  expect(await heldPositions(t, CDM)).toEqual({ CDM: "starts" });
  expect(await heldPositions(t, LINEUPS.celtic433[5])).toEqual({ CM: "starts" });
});

test("S06.2 where Sportmonks sends no formation, a start counts at the detailed position it sends for him in the match", async () => {
  const t = freshConvex();
  await read(t, fakeSportmonks({ matches: playedMatches().map((match) => ({ ...match, formations: [] })) }));
  await (await asAdmin(t)).mutation(api.positions.playerPositions.approvePlayer, { code: CDM });
  expect(await heldPositions(t, CDM)).toEqual({ CDM: "starts" });
});

test("a position the admin set, one he removed and his line stay through every read, and a new match's starts and a new label join them", async () => {
  const t = freshConvex();
  await read(t);
  const admin = await asAdmin(t);
  await admin.mutation(api.positions.playerPositions.setPosition, { code: CB, position: "SS" });
  await admin.mutation(api.positions.playerPositions.removePosition, { code: CB, position: "CB" });
  await admin.mutation(api.positions.playerLines.setLine, { code: CB, line: "AM" });

  await read(t, fakeSportmonks({ matches: [...playedMatches(), { ...sportmonksLineupsMatch(), id: LINEUPS.match + 9 }], label: "Right Back" }));

  expect(await rowOf(t, CB)).toMatchObject({ set: ["SS"], removed: ["CB"], line: "AM", plLabel: "Right Back", starts: { length: 4 } });
  expect(await heldPositions(t, CB)).toEqual({ FB: "label?", SS: "admin" });
});

test("a refused read keeps every position held; one that finds nothing new writes to no player's row", async () => {
  const t = freshConvex();
  const rows = () => t.run((ctx) => ctx.db.query("playerPositions").collect());
  await read(t);
  const held = await rows();
  silenceConsoleError();

  await read(t, fakeSportmonks({ refuse: leagueSeasonsUrl(SCOTTISH) }));
  expect((await runs(t)).at(-1)!.outcome).toMatchObject({ ok: false });
  expect(await rows()).toEqual(held);

  await read(t);
  expect((await runs(t)).at(-1)!.outcome).toMatchObject({ ok: true, startsAdded: 0, labelsChanged: 0 });
  expect(await rows()).toEqual(held);
});

test("a match whose lineups can't be read as sent is refused alone, on the run's row, and read again next run", async () => {
  const t = freshConvex();
  const logged = silenceConsoleError();
  const matches = playedMatches();
  matches[0].lineups![0].formation_field = "keeper";
  await read(t, fakeSportmonks({ matches }));

  const refused = expect.stringContaining(`formation field "keeper" in match ${LINEUPS.match}`);
  expect((await runs(t))[0].outcome).toMatchObject({ ok: true, matchesRefused: [refused], startsAdded: 44 });
  expect(logged).toHaveBeenCalledWith(expect.stringContaining("matchesRefused"));
  expect(await lineupsRead(t)).toEqual([LINEUPS.match + 1, LINEUPS.match + 2]);
  await read(t);
  expect(await lineupsRead(t)).toHaveLength(3);
});

test("a good read warns every league and has the stars of men whose positions moved worked out again; a failed one does neither", async () => {
  silenceConsoleError();
  const jobs = async (fake: ReturnType<typeof fakeSportmonks>) => {
    const t = freshConvex();
    await t.run((ctx) => ctx.db.insert("leagues", { name: "League", maxTeams: 4, commissionerEmail: "commissioner@example.com" }));
    await read(t, fake);
    return [await pendingJobs(t, internal.positions.positionWarnings.warnLeagueSoon), await pendingJobs(t, internal.stars.starsRefresh.refreshMoved)].map((found) => found.length);
  };
  expect(await jobs(fakeSportmonks())).toEqual([1, 1]);
  expect(await jobs(fakeSportmonks({ refuse: leagueSeasonsUrl(SCOTTISH) }))).toEqual([0, 0]);
});

test("S06.8 a run with matches left carries on straight away, by hand too, only for the competition with some left", SLOW_TEST, async () => {
  const t = freshConvex();
  await holdCompetitions(t, [SCOTLAND_MARKED, PREMIER_LEAGUE_MARKED]);
  // One man a match, so the matches of a whole run are filed quickly.
  const matches = seasonOf(MATCHES_PER_RUN + 1).map((match) => ({ ...match, lineups: match.lineups!.slice(0, 1) }));
  await t.run(async (ctx) => {
    for (const { id } of matches) await ctx.db.insert("sportmonksLineupsRead", { fixtureCode: id });
  });
  await read(t, fakeSportmonks({ matches }));

  expect((await runs(t)).map(({ competition, outcome }) => [competition, outcome.ok && outcome.matchesLeft])).toEqual([
    [SCOTTISH, 0],
    [PREMIER_LEAGUE, 1],
  ]);
  expect((await pendingJobs(t, internal.football.sportmonks.sportmonksPositionsSync.run)).map((job) => job.args)).toEqual([[{ trigger: "manual", competitions: [PREMIER_LEAGUE] }]]);
  await t.action(internal.football.sportmonks.sportmonksPositionsSync.run, { trigger: "manual", competitions: [PREMIER_LEAGUE] });
  expect((await runs(t)).at(-1)).toMatchObject({ competition: PREMIER_LEAGUE, outcome: { ok: true, matchesRead: 1, matchesLeft: 0 } });
  expect((await rowOf(t, LINEUPS.celtic433[0]))?.starts).toHaveLength(START_WINDOW);
});

test("a run reads the oldest matches first, and only the cron's last run schedules the heartbeat", SLOW_TEST, async () => {
  vi.stubEnv(PING_URL_ENV, "https://hc-ping.com/ping-key");
  const beat = internal.heartbeats.heartbeat.beat;
  const t = freshConvex();
  const matches = seasonOf(MATCHES_PER_RUN + 1).map((match) => ({ ...match, lineups: match.lineups!.slice(0, 1) }));
  vi.stubGlobal("fetch", fakeSportmonks({ matches: [...matches].reverse() }));
  const byCron = () => t.action(internal.football.sportmonks.sportmonksPositionsSync.run, { trigger: CRON_TRIGGER });

  await byCron();
  const newest = matches.at(-1)!.id;
  expect(await t.query(internal.football.sportmonks.sportmonksPositionsSync.unreadMatches, { fixtureCodes: matches.map(({ id }) => id) })).toEqual([newest]);
  expect(await pendingJobs(t, beat)).toEqual([]);
  await byCron();
  expect((await pendingJobs(t, beat)).map((job) => job.args)).toEqual([[{ check: "sportmonksPositions" }]]);
});

test("the cron's run that could file none of the matches it read waits for the next day, as the next would read the same", SLOW_TEST, async () => {
  const t = freshConvex();
  const logged = silenceConsoleError();
  const matches = seasonOf(MATCHES_PER_RUN + 1).map((match) => ({ ...match, lineups: [{ ...match.lineups![0], formation_field: "keeper" }] }));
  vi.stubGlobal("fetch", fakeSportmonks({ matches }));
  await t.action(internal.football.sportmonks.sportmonksPositionsSync.run, { trigger: CRON_TRIGGER });

  expect((await runs(t)).map(({ outcome }) => outcome)).toEqual([expect.objectContaining({ ok: true, matchesRead: MATCHES_PER_RUN, matchesLeft: 1, startsAdded: 0 })]);
  expect(logged).toHaveBeenCalledWith(expect.stringContaining("matchesRefused"));
  expect(await pendingJobs(t, internal.football.sportmonks.sportmonksPositionsSync.run)).toEqual([]);
});

// Its leagues come from the competitions list, never a constant (#3450; spec/20 S20.39, S20.44).
const competitionsRead = (t: TestConvex) => t.query(internal.football.sportmonks.sportmonksPositionsSync.competitionsRead, {});
type Listed = { name: string; competition: number; on: boolean; positionsRead?: true };
const SCOTLAND: Listed = { name: "Scottish Premiership", competition: SCOTTISH, on: true };
const PREMIER: Listed = { name: "Premier League", competition: PREMIER_LEAGUE, on: true }; // one-home-ok: a competitions row's name, as the list holds it
const SCOTLAND_MARKED: Listed = { ...SCOTLAND, positionsRead: true };
const PREMIER_LEAGUE_MARKED: Listed = { ...PREMIER, positionsRead: true };
const holdCompetitions = (t: TestConvex, rows: Listed[]) =>
  t.run(async (ctx) => {
    for (const row of rows) await ctx.db.insert("sportmonksCompetitions", row);
  });

test.each([
  ["none held: the seeded one that is on", [], [SCOTTISH]],
  ["the one marked", [SCOTLAND, PREMIER_LEAGUE_MARKED], [PREMIER_LEAGUE]],
  ["both marked", [SCOTLAND_MARKED, PREMIER_LEAGUE_MARKED], [SCOTTISH, PREMIER_LEAGUE]],
  ["one marked but off, as Scotland on the live site", [{ ...SCOTLAND_MARKED, on: false }, PREMIER_LEAGUE_MARKED], [PREMIER_LEAGUE]],
  ["a list from before the mark: the seeded marks, of those on", [SCOTLAND, PREMIER], [SCOTTISH, PREMIER_LEAGUE]],
])("S20.39 the read is for each competition on and marked for it: %s", async (_, rows, read) => {
  const t = freshConvex();
  await holdCompetitions(t, rows);
  expect(await competitionsRead(t)).toEqual(read);
});

test("S20.39 two competitions marked are each read, a run row each; one refused fails alone, and a man's starts in both count together", async () => {
  silenceConsoleError();
  const both = freshConvex();
  await holdCompetitions(both, [SCOTLAND_MARKED, PREMIER_LEAGUE_MARKED]);
  await read(both);
  expect((await runs(both)).map(({ competition, outcome }) => [competition, outcome.ok])).toEqual([
    [SCOTTISH, true],
    [PREMIER_LEAGUE, true],
  ]);
  expect((await rowOf(both, CB))?.starts).toHaveLength(6);

  const one = freshConvex();
  await holdCompetitions(one, [SCOTLAND_MARKED, PREMIER_LEAGUE_MARKED]);
  await read(one, fakeSportmonks({ refuse: leagueSeasonsUrl(SCOTTISH) }));
  expect((await runs(one)).map(({ competition, outcome }) => [competition, outcome.ok])).toEqual([
    [SCOTTISH, false],
    [PREMIER_LEAGUE, true],
  ]);
  expect((await rowOf(one, CB))?.starts).toHaveLength(3);
});

test("S20.39 with no competition on and marked, nothing is read, the log says so, and no heartbeat calls it well", async () => {
  vi.stubEnv(PING_URL_ENV, "https://ping.example/key");
  const t = freshConvex();
  const logged = silenceConsoleError();
  await holdCompetitions(t, [{ ...SCOTLAND_MARKED, on: false }]);
  expect(await read(t)).not.toHaveBeenCalled();
  expect(logged).toHaveBeenCalledWith(NO_POSITIONS_COMPETITION);
  await t.action(internal.football.sportmonks.sportmonksPositionsSync.run, { trigger: CRON_TRIGGER });
  expect(await pendingJobs(t, internal.heartbeats.heartbeat.beat)).toEqual([]);
});

// 06:00 UK time whatever the clocks: 06:00 UTC in winter, 05:00 UTC in summer.
test.each([
  ["a winter 06:00 UTC", 1, "2026-11-10T06:00:00Z"],
  ["a winter 05:00 UTC", 0, "2026-11-10T05:00:00Z"],
  ["a summer 05:00 UTC", 1, "2027-07-10T05:00:00Z"],
  ["a summer 06:00 UTC", 0, "2027-07-10T06:00:00Z"],
])("the daily cron at %s starts %i runs", async (_, runs, at) => {
  vi.setSystemTime(Date.parse(at));
  const t = freshConvex();

  await t.mutation(internal.football.sportmonks.sportmonksPositionsSync.daily, {});

  const pending = await pendingJobs(t, internal.football.sportmonks.sportmonksPositionsSync.run);
  expect(pending.map((job) => job.args)).toEqual(Array.from({ length: runs }, () => [{ trigger: CRON_TRIGGER }]));
});
