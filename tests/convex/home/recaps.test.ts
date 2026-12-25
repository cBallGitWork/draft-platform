import { describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { benchPointsOf, performersOf } from "../../../convex/home/recaps";
import { RECAP_SYSTEM, recapPrompt, recapUpLetter } from "../../../convex/home/recapWords";
import { CLAUDE_RETRY_MS, CLAUDE_TRIES_MOST, tryWriting, WRITING_MODEL } from "../../../convex/outbound/claude";
import { HOUR_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { EVERTON_POINTS, GAMEWEEK, homeAt, HULL_POINTS, LEAGUE_FULL_TIME_READ, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, holdMovedIn, lockMatch, storeLeague, WRITTEN_OVER, writeOverAnns } from "../../support/convex/gameweekScoresMatch.harness";
import { deletes, undoes } from "../../support/convex/leagueDeletion.harness";
import { actingAs, COMMISSIONER, lettersTo, ANN, BOB, TEAM_1, TEAM_2 } from "../../support/convex/leagues.harness";
import { fakeClaude, fakeReport } from "../../support/convex/scouts.harness";
import { documentsReadBy, elapse, pendingJobs, silenceConsoleError } from "../../support/convex/test.harness";
import { teamNumbered } from "../../../convex/leagues/teams";

// It really runs, but a test can have a writing job die part-way.
vi.mock("../../../convex/outbound/claude", async (actual) => {
  const claude = await actual<typeof import("../../../convex/outbound/claude")>();
  return { ...claude, tryWriting: vi.fn(claude.tryWriting) };
});

// League home's weekly recap (#387; spec/12, League home): once every match of the gameweek is
// final, Claude writes one recap for the league from facts only, Mail says it is up, and League
// home shows it until the next gameweek's first matchday mode begins. Written once, never again: a
// score changed since puts a line under it (Craig, 6 Nov 2026). Ann's Team 1 plays Bob's Team 2 in
// gameweek 6's one match.

/** The scores league, gameweek 6 locked and stored final, with Claude faked. */
async function finalLeague() {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  const claude = fakeClaude();
  await storeLeague(league);
  await elapse(league.t, 0);
  return { league, claude };
}

const recapOf = async ({ t, leagueId }: ScoresLeague, gameweek = GAMEWEEK) => (await actingAs(t, BOB)).query(api.home.recaps.ofGameweek, { leagueId, gameweek });
const recapLettersTo = async ({ t }: ScoresLeague, email: string) => (await lettersTo(t, email)).filter(({ subject }) => subject === recapUpLetter(GAMEWEEK).subject);
const AFTER = LEAGUE_FULL_TIME_READ + 3 * HOUR_MS;

test("once the gameweek is final, Claude writes the recap from its facts, and Mail tells the whole league it is up", async () => {
  const { league, claude } = await finalLeague();

  expect(claude.asked).toHaveLength(1);
  const [{ model, system, messages }] = claude.asked;
  expect({ model, system }).toEqual({ model: WRITING_MODEL, system: RECAP_SYSTEM });
  const prompt = messages[0].content;
  expect(prompt).toContain(`Results:\n${TEAM_1} ${HULL_POINTS}, ${TEAM_2} ${EVERTON_POINTS}`);
  // Each team, most points first, with what it left on the bench.
  expect(prompt).toMatch(new RegExp(`${TEAM_2}: ${EVERTON_POINTS}, bench \\d+\n${TEAM_1}: ${HULL_POINTS}, bench \\d+`));
  const section = (heading: string) => prompt.split(`${heading}, points for their team:\n`)[1].split("\n").slice(0, 3);
  expect(section("Top performers")).toHaveLength(3);
  expect(section("Letdowns")).toHaveLength(3);

  const recap = { gameweek: GAMEWEEK, text: fakeReport(prompt), changedTeamId: null };
  expect(await recapOf(league)).toMatchObject(recap);
  expect((await homeAt(league, AFTER))!.recap).toMatchObject(recap);
  for (const email of [ANN, BOB]) expect(await lettersTo(league.t, email)).toContainEqual(recapUpLetter(GAMEWEEK));
  // Its one link is that gameweek's recap, never the latest one a later week's would be (S16.2).
  const links = await league.t.run(async (ctx) => (await ctx.db.query("letters").collect()).filter(({ kind }) => kind === "recap").map(({ link }) => link));
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) expect(link).toEqual({ to: "recap", gameweek: GAMEWEEK });
});

test("it is written once: the gameweek stored again writes no second recap", async () => {
  const { league, claude } = await finalLeague();
  await league.t.mutation(internal.table.finalScores.rescore, { leagueId: league.leagueId, gameweek: GAMEWEEK });
  await elapse(league.t, 0);

  expect(claude.asked).toHaveLength(1);
  const recaps = await league.t.run((ctx) => ctx.db.query("recaps").collect());
  expect(recaps).toHaveLength(1);
});

test("a gameweek stored final after a newer one gets no recap: only the newest is written and Mailed", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  const claude = fakeClaude();
  // A later gameweek already stored final, as when a pass catches up on several.
  await league.t.run((ctx) =>
    ctx.db.insert("finalScores", { leagueId: league.leagueId, gameweek: GAMEWEEK + 1, teamId: league.annsTeam, points: 0, fixtureCodes: [], storedAt: 0 }),
  );
  await storeLeague(league);
  await elapse(league.t, 0);

  expect(claude.asked).toEqual([]);
  expect(await league.t.run((ctx) => ctx.db.query("recaps").collect())).toEqual([]);
});

test("a score changed after it is written leaves the recap as written, with a line naming that team's matchup", async () => {
  const { league } = await finalLeague();
  const before = await recapOf(league);
  await writeOverAnns(league);

  expect(WRITTEN_OVER).not.toBe(HULL_POINTS);
  expect(await recapOf(league)).toEqual({ ...before, changedTeamId: league.annsTeam });
  expect((await homeAt(league, AFTER))!.recap).toEqual({ ...before, changedTeamId: league.annsTeam });
});

/** The recap as Bob opens it, and how many documents that reads. */
const recapReads = async ({ t, leagueId }: ScoresLeague) =>
  documentsReadBy(await actingAs(t, BOB), (ctx) => ctx.runQuery(api.home.recaps.ofGameweek, { leagueId, gameweek: GAMEWEEK }));

test("a commissioner's override of a team's total since puts the line under it, and taking it away takes the line away (S14.3)", async () => {
  const { league } = await finalLeague();
  const before = await recapOf(league);
  const { leagueId, annsTeam: teamId } = league;
  const commissioner = await actingAs(league.t, COMMISSIONER);
  await commissioner.mutation(api.table.teamOverrides.overrideTeam, { leagueId, gameweek: GAMEWEEK, teamId, points: HULL_POINTS + 1, reason: "Scored wrong" });
  expect(await recapOf(league)).toEqual({ ...before, changedTeamId: teamId });

  await commissioner.mutation(api.table.teamOverrides.removeTeamOverride, { leagueId, gameweek: GAMEWEEK, teamId });
  expect(await recapOf(league)).toEqual(before);
});

test("opening it reads the saved totals, never the gameweek's match records; a gameweek reopened since is scored from them", async () => {
  const { league } = await finalLeague();
  await writeOverAnns(league);
  const records = await league.t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).length);
  const saved = await recapReads(league);
  expect(saved.output?.changedTeamId).toBe(league.annsTeam);
  expect(saved.documents).toBeLessThan(records);

  // A match moved in sets the saved totals aside, the one written over among them.
  await holdMovedIn(league);
  const reopened = await recapReads(league);
  expect(reopened.output?.changedTeamId).toBeNull();
  expect(reopened.documents).toBeGreaterThan(records);
});

test("League home shows it until the next gameweek's first matchday mode begins, 3 hours before its first kickoff", async () => {
  const { league } = await finalLeague();
  const nextKickoff = LEAGUE_FULL_TIME_READ + WEEK_MS;
  await league.t.run((ctx) => ctx.db.insert("fixtures", { code: 900_001, gameweek: GAMEWEEK + 1, homeClubCode: 1, awayClubCode: 2, kickoff: nextKickoff }));

  expect((await homeAt(league, nextKickoff - 3 * HOUR_MS - MINUTE_MS))!.recap).not.toBeNull();
  expect((await homeAt(league, nextKickoff - 3 * HOUR_MS))!.recap).toBeNull();
  // Read the recap still opens it.
  expect(await recapOf(league)).not.toBeNull();
});

/** The recap the recap's own address opens, no gameweek named (#1967). */
const latestRecapOf = async ({ t, leagueId }: ScoresLeague) => (await actingAs(t, BOB)).query(api.home.recaps.ofGameweek, { leagueId });

test("with no gameweek named, the recap page opens the latest written, even once League home no longer shows it", async () => {
  const { league } = await finalLeague();
  const nextKickoff = LEAGUE_FULL_TIME_READ + WEEK_MS;
  await league.t.run((ctx) => ctx.db.insert("fixtures", { code: 900_001, gameweek: GAMEWEEK + 1, homeClubCode: 1, awayClubCode: 2, kickoff: nextKickoff }));

  expect((await homeAt(league, nextKickoff))!.recap).toBeNull();
  expect(await latestRecapOf(league)).toEqual(await recapOf(league));
  expect((await latestRecapOf(league))?.gameweek).toBe(GAMEWEEK);
});

test.each([
  ["a gameweek not yet played", GAMEWEEK + 1],
  ["a gameweek past the season's end", 99],
  ["gameweek 0", 0],
])("UI-061 (spec/12 League home: the weekly recap): %s in the address opens the latest written", async (_, asked) => {
  const { league } = await finalLeague();
  expect(await recapOf(league, asked)).toEqual(await latestRecapOf(league));
  expect((await recapOf(league, asked))?.gameweek).toBe(GAMEWEEK);
});

test("UI-061: a played gameweek before the latest, with no recap of its own, still has none to show", async () => {
  const { league } = await finalLeague();
  expect(await recapOf(league, GAMEWEEK - 1)).toBeNull();
});

test("before it is written there is none to show", async () => {
  const league = await scoresLeague();
  expect((await homeAt(league, AFTER))!.recap).toBeNull();
  expect(await recapOf(league)).toBeNull();
  expect(await latestRecapOf(league)).toBeNull();
});

test("a failed write is logged and tried again later, up to a day's worth of tries; none lands, so nobody is told", async () => {
  const errors = silenceConsoleError();
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  const claude = fakeClaude();
  claude.failing = true;
  await storeLeague(league);
  await elapse(league.t, 0);

  expect(errors).toHaveBeenCalledTimes(1);
  const [recap] = await league.t.run((ctx) => ctx.db.query("recaps").collect());
  expect(recap).toMatchObject({ state: "writing", failedTries: 1 });
  expect(await pendingJobs(league.t, internal.home.recaps.write)).toHaveLength(1);

  claude.failing = false;
  await elapse(league.t, CLAUDE_RETRY_MS);
  expect((await recapOf(league))?.text).toBe(fakeReport(claude.asked[1].messages[0].content));
});

test("past the most tries it stops trying", async () => {
  silenceConsoleError();
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  fakeClaude().failing = true;
  await storeLeague(league);
  await elapse(league.t, 0);
  for (let tries = 1; tries < CLAUDE_TRIES_MOST; tries++) await elapse(league.t, CLAUDE_RETRY_MS);

  const [recap] = await league.t.run((ctx) => ctx.db.query("recaps").collect());
  expect(recap.failedTries).toBe(CLAUDE_TRIES_MOST);
  expect(await pendingJobs(league.t, internal.home.recaps.write)).toEqual([]);
});

test("a writing job that dies part-way is tried again, and once written nobody is told twice", async () => {
  silenceConsoleError();
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  const claude = fakeClaude();
  vi.mocked(tryWriting).mockRejectedValueOnce(new Error("the job died"));
  await storeLeague(league);
  await elapse(league.t, 0);
  expect(await recapOf(league)).toBeNull();

  for (let tries = 0; tries < 2; tries++) await elapse(league.t, CLAUDE_RETRY_MS);
  expect(claude.asked).toHaveLength(1);
  expect(await recapOf(league)).not.toBeNull();
  expect(await recapLettersTo(league, ANN)).toHaveLength(1);
});

// spec/13, Deleting: for its 24 hours a league being deleted is frozen and hidden from its managers.
describe("in a league being deleted", () => {
  test("a gameweek now final is neither stored nor written up, and is once the deletion is undone", async () => {
    const league = await scoresLeague();
    await fullTimeRecords(league);
    const claude = fakeClaude();
    await deletes(league.t, COMMISSIONER, league.leagueId);
    await lockMatch(league);
    expect(await storeLeague(league)).toEqual([]);
    await elapse(league.t, 0);
    expect(claude.asked).toEqual([]);
    expect(await recapLettersTo(league, ANN)).toEqual([]);

    await undoes(league.t, COMMISSIONER, league.leagueId);
    for (const _step of ["stored", "written"]) await elapse(league.t, 0);
    expect(await recapOf(league)).not.toBeNull();
    expect(await recapLettersTo(league, ANN)).toHaveLength(1);
  });

  test("a recap already asked for waits, using up none of its tries, and is written once the deletion is undone", async () => {
    const league = await scoresLeague();
    await fullTimeRecords(league);
    await lockMatch(league);
    const claude = fakeClaude();
    await storeLeague(league);
    await deletes(league.t, COMMISSIONER, league.leagueId);
    // Longer than its tries last, short of the league being gone for good.
    for (let tries = 1; tries < CLAUDE_TRIES_MOST; tries++) await elapse(league.t, CLAUDE_RETRY_MS);
    expect(claude.asked).toEqual([]);
    expect((await league.t.run((ctx) => ctx.db.query("recaps").collect()))[0].failedTries).toBeUndefined();

    await undoes(league.t, COMMISSIONER, league.leagueId);
    await elapse(league.t, CLAUDE_RETRY_MS);
    expect(await recapOf(league)).not.toBeNull();
    expect(await recapLettersTo(league, ANN)).toHaveLength(1);
  });

  test("one Claude is writing as the league is deleted isn't told, and is written again once the deletion is undone", async () => {
    const { league } = await finalLeague();
    const [recap] = await league.t.run(async (ctx) => {
      const rows = await ctx.db.query("recaps").collect();
      for (const { _id } of rows) await ctx.db.patch("recaps", _id, { state: "writing", text: undefined, writtenAt: undefined });
      return rows;
    });
    const before = (await recapLettersTo(league, ANN)).length;
    await deletes(league.t, COMMISSIONER, league.leagueId);
    await league.t.mutation(internal.home.recaps.landed, { recapId: recap._id, text: "Written", teamPoints: [] });
    expect(await recapLettersTo(league, ANN)).toHaveLength(before);

    await undoes(league.t, COMMISSIONER, league.leagueId);
    await elapse(league.t, CLAUDE_RETRY_MS);
    expect(await recapLettersTo(league, ANN)).toHaveLength(before + 1);
  });
});

test("the top performers are the three starters who scored most for their team; the letdowns the three who scored least of the rest", () => {
  const man = (player: string, points: number) => ({ player, team: teamNumbered(1), points });
  const starters = [man("A", 2), man("B", 12), man("C", 9), man("D", -1), man("E", 9), man("F", 6), man("G", 1)];
  expect(performersOf(starters)).toEqual({
    topPerformers: [man("B", 12), man("C", 9), man("E", 9)],
    letdowns: [man("D", -1), man("G", 1), man("A", 2)],
  });
  // With fewer than six, no man is both.
  expect(performersOf(starters.slice(0, 4))).toEqual({ topPerformers: [man("B", 12), man("C", 9), man("A", 2)], letdowns: [man("D", -1)] });
});

test("the bench is added up in tenths: 4.2 and 0.1 left on it give a brief line ending bench 4.3", () => {
  // A bench man who came on counts for the team, so isn't left on the bench; one with no points yet adds none.
  const bench = [{ counts: false, points: 4.2 }, { counts: true, points: 6 }, { counts: false, points: 0.1 }, { counts: false, points: null }];
  expect(benchPointsOf(bench)).toBe(4.3);
  expect(benchPointsOf([{ counts: false, points: 0.1 }, { counts: false, points: 0.2 }])).toBe(0.3);
  const prompt = recapPrompt({ gameweek: GAMEWEEK, results: [], teams: [{ team: TEAM_1, points: 30, benchPoints: benchPointsOf(bench) }], topPerformers: [], letdowns: [] });
  expect(prompt.split("\n")).toContain(`${TEAM_1}: 30, bench 4.3`);
});
