import { expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { PlayerMatchRecord } from "../../../convex/stats/matchRecords";
import { sumStats, type Stats } from "../../../convex/stats/statTotals";
import { HOUR_MS } from "../../../convex/shared/time";
import { HULL, HULL_EVERTON, mergedHullEverton } from "../../support/convex/matchStats.harness";
import { actingAs, addManagers, CAT, COMMISSIONER } from "../../support/convex/leagues.harness";
import { rulesRevision } from "../../support/convex/leagueRules.harness";
import {
  EVERTON_STARTERS,
  GAMEWEEK,
  holdHullAndEverton,
  LEAGUE_FULL_TIME_READ,
  LEAGUE_KICKOFF,
  HULL_AFTER_SUB,
  HULL_KEEPER,
  HULL_STARTERS,
  HULL_SCORER,
  scoresLeague,
  type ScoresLeague,
} from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, holdMovedIn, lockMatch, lockMovedIn, MOVED_IN, storeLeague } from "../../support/convex/gameweekScoresMatch.harness";
import { BELLOUMI } from "../../support/convex/teamPoints.harness";
// A gameweek stored final starts its recap (home/recaps.ts), which the tests running every job write.
import { fakeClaude } from "../../support/convex/scouts.harness";
import { everyJobRuns } from "../../support/convex/test.harness";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";

// The stat race's totals (#800, spec/19 The stat race): each team's season stats, counting only its
// starters and the bench players who came on, added in once a gameweek is final and moved when a
// gameweek reopens or is stored again. Replayed from the recorded Hull v Everton: Ann fields Hull
// with their unused substitute keeper in goal, so their keeper comes on for him, and Belloumi, who
// came on at 64 and scored, stays on Ann's bench, his starters all having played.

const RECORDS = mergedHullEverton();

/** The stats of these men's records added up, as the test works them out by hand. */
function statsOf(records: readonly PlayerMatchRecord[], codes: readonly number[]): Stats {
  const byCode = new Map(records.map((record) => [record.playerCode, record]));
  return sumStats(codes.map((code) => byCode.get(code)!.stats));
}
const codesOf = (starters: readonly { playerCode: number }[]) => starters.map((starter) => starter.playerCode);

const storeStats = ({ t, leagueId }: ScoresLeague) => t.mutation(internal.stats.teamSeasonStats.storeLeague, { leagueId });
const totalsOf = async ({ t }: ScoresLeague, teamId: Id<"teams">) =>
  (await t.run((ctx) => ctx.db.query("teamSeasonStats").collect())).find((row) => row.teamId === teamId)?.stats;
/** Hull's scorer's held record marked not arrived, by hand. */
const unsendScorer = ({ t }: ScoresLeague) =>
  t.run(async (ctx) => {
    const scorer = (await ctx.db.query("playerMatchStats").collect()).find((row) => row.playerCode === HULL_SCORER)!;
    await ctx.db.patch("playerMatchStats", scorer._id, { arrived: false });
  });
const shares = ({ t }: ScoresLeague) => t.run((ctx) => ctx.db.query("teamGameweekStats").collect());

test("once the gameweek is final, each team's totals are its counted players' stats added up, and a bench player who stayed on adds nothing", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);

  expect(await storeStats(league)).toEqual([GAMEWEEK]);
  const ann = await totalsOf(league, league.annsTeam);
  expect(ann).toEqual(statsOf(RECORDS, codesOf(HULL_AFTER_SUB)));
  expect(await totalsOf(league, league.bobsTeam)).toEqual(statsOf(RECORDS, codesOf(EVERTON_STARTERS)));
  // Belloumi's goal is Hull's second: the record has two, Ann's totals only Gelhardt's.
  expect(statsOf(RECORDS, [BELLOUMI]).goals_scored).toBe(1);
  expect(ann!.goals_scored).toBe(statsOf(RECORDS, [HULL_SCORER]).goals_scored);
  // The keeper who came on counts: his saves are in, which Hull's eleven as named would leave out.
  expect(ann).not.toEqual(statsOf(RECORDS, codesOf(HULL_STARTERS)));
  expect(statsOf(RECORDS, [HULL_KEEPER]).saves).toBeGreaterThan(0);
  expect(ann!.saves).toBe(statsOf(RECORDS, [HULL_KEEPER]).saves);
});

test("inside the corrections window nothing is added, and a correction made in it is what the totals hold once final", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  expect(await storeStats(league)).toEqual([]);
  expect(await shares(league)).toEqual([]);

  const corrected = RECORDS.map((record) => (record.playerCode === HULL_SCORER ? { ...record, stats: { ...record.stats, goals_scored: 0 } } : record));
  await fullTimeRecords(league, corrected);
  await lockMatch(league);
  await storeStats(league);

  expect(await totalsOf(league, league.annsTeam)).toEqual(statsOf(corrected, codesOf(HULL_AFTER_SUB)));
  expect((await totalsOf(league, league.annsTeam))!.goals_scored).toBeUndefined();
});

test("storing again adds nothing twice", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeStats(league);
  const once = await totalsOf(league, league.annsTeam);

  expect(await storeStats(league)).toEqual([]);
  expect(await totalsOf(league, league.annsTeam)).toEqual(once);
});

test("the lock itself asks every league to store its teams' stats", async () => {
  const league = await scoresLeague();
  fakeClaude();
  await fullTimeRecords(league);
  await lockMatch(league);
  await everyJobRuns(league.t);

  expect(await totalsOf(league, league.annsTeam)).toEqual(statsOf(RECORDS, codesOf(HULL_AFTER_SUB)));
});

test("a match moved into a stored gameweek takes its share away until the gameweek is final again, then adds it back", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeStats(league);
  await holdMovedIn(league);

  expect(await storeStats(league)).toEqual([GAMEWEEK]);
  expect(await totalsOf(league, league.annsTeam)).toEqual({});
  expect(await shares(league)).toEqual([]);

  await lockMovedIn(league);
  expect(await storeStats(league)).toEqual([GAMEWEEK]);
  expect(await totalsOf(league, league.annsTeam)).toEqual(statsOf(RECORDS, codesOf(HULL_AFTER_SUB)));
  expect((await shares(league)).map((share) => share.fixtureCodes.toSorted())).toEqual([
    [HULL_EVERTON, MOVED_IN].toSorted(),
    [HULL_EVERTON, MOVED_IN].toSorted(),
  ]);
});

test("a share stored from other matches is stored again, the totals moved by the difference, not added twice", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeStats(league);
  await league.t.run(async (ctx) => {
    const anns = (await ctx.db.query("teamGameweekStats").collect()).find((row) => row.teamId === league.annsTeam)!;
    await ctx.db.patch("teamGameweekStats", anns._id, { fixtureCodes: [MOVED_IN] });
  });

  expect(await storeStats(league)).toEqual([GAMEWEEK]);
  expect(await totalsOf(league, league.annsTeam)).toEqual(statsOf(RECORDS, codesOf(HULL_AFTER_SUB)));
});

test("rebuild sets every total afresh from the gameweeks, whatever was held", async () => {
  const league = await scoresLeague();
  fakeClaude();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeStats(league);
  await league.t.run(async (ctx) => {
    const anns = (await ctx.db.query("teamSeasonStats").collect()).find((row) => row.teamId === league.annsTeam)!;
    await ctx.db.patch("teamSeasonStats", anns._id, { stats: { goals_scored: 99 } });
  });

  await league.t.mutation(internal.stats.teamSeasonStats.rebuild, { leagueId: league.leagueId });
  await everyJobRuns(league.t);
  expect(await totalsOf(league, league.annsTeam)).toEqual(statsOf(RECORDS, codesOf(HULL_AFTER_SUB)));
  expect(await totalsOf(league, league.bobsTeam)).toEqual(statsOf(RECORDS, codesOf(EVERTON_STARTERS)));
  expect(await shares(league)).toHaveLength(2);
});

test("a gameweek left provisional after the lock by a feed's gap stores nothing, and a share from other matches comes off meanwhile", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeStats(league);
  await league.t.run(async (ctx) => {
    const anns = (await ctx.db.query("teamGameweekStats").collect()).find((row) => row.teamId === league.annsTeam)!;
    await ctx.db.patch("teamGameweekStats", anns._id, { fixtureCodes: [MOVED_IN] });
  });
  await unsendScorer(league);

  expect(await storeStats(league)).toEqual([GAMEWEEK]);
  expect(await totalsOf(league, league.annsTeam)).toEqual({});
  expect((await shares(league)).map((share) => share.teamId)).toEqual([league.bobsTeam]);
});

test("a team added after a gameweek was stored has its own share worked out, the others' left as they were", async () => {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await lockMatch(league);
  await storeStats(league);
  const [catsTeam] = await addManagers(league.t, league.leagueId, [CAT]);

  expect(await storeStats(league)).toEqual([GAMEWEEK]);
  expect((await shares(league)).find((share) => share.teamId === catsTeam)?.stats).toEqual({});
  expect(await totalsOf(league, catsTeam)).toBeUndefined();
  expect(await totalsOf(league, league.annsTeam)).toEqual(statsOf(RECORDS, codesOf(HULL_AFTER_SUB)));
});

/** The match locked with Hull's scorer not whole (#805), made by hand: no match locks so. */
async function lockedWithScorerGap() {
  const league = await scoresLeague();
  await fullTimeRecords(league);
  await unsendScorer(league);
  await lockMatch(league);
  const states = await league.t.run(async (ctx) => (await ctx.db.query("matchStatsStatus").collect()).map((row) => row.state));
  expect(states).toEqual(["locked"]);
  return league;
}

// Until a later read sends his whole record, as the next test has it.
test("with a record not whole after the lock, neither the table nor the stat race stores the gameweek, even on a rebuild or a rescore", async () => {
  const league = await lockedWithScorerGap();

  expect(await storeStats(league)).toEqual([]);
  expect(await storeLeague(league)).toEqual([]);
  await league.t.mutation(internal.stats.teamSeasonStats.rebuild, { leagueId: league.leagueId });
  expect(await league.t.mutation(internal.table.finalScores.rescore, { leagueId: league.leagueId, gameweek: GAMEWEEK })).toBe(false);
  await everyJobRuns(league.t);
  expect(await shares(league)).toEqual([]);
  expect(await totalsOf(league, league.annsTeam)).toBeUndefined();
  expect(await league.t.run((ctx) => ctx.db.query("finalScores").collect())).toEqual([]);
});

test("a read after the lock sending that record whole fills the gap: it is written, not taken as a late correction, and the table and the stat race both store the gameweek", async () => {
  const league = await lockedWithScorerGap();
  fakeClaude();

  const writes = await league.t.mutation(internal.stats.matchStats.upsertMatch, { fixtureCode: HULL_EVERTON, competition: PREMIER_LEAGUE, readAt: Date.now(), records: RECORDS });
  expect(writes).toMatchObject({ state: "locked", inserted: 0, changed: [HULL_SCORER], lateCorrections: 0 });
  await everyJobRuns(league.t);

  const scorer = await league.t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).find((row) => row.playerCode === HULL_SCORER)!);
  expect(scorer).toMatchObject({ state: "locked", arrived: true });
  expect(await league.t.run((ctx) => ctx.db.query("lateStatCorrections").collect())).toEqual([]);
  expect(await totalsOf(league, league.annsTeam)).toEqual(statsOf(RECORDS, codesOf(HULL_AFTER_SUB)));
  const stored = await league.t.run((ctx) => ctx.db.query("finalScores").collect());
  expect(new Set(stored.map((row) => row.teamId))).toEqual(new Set([league.annsTeam, league.bobsTeam]));
});

// An override after the gameweek is final, under best match (#4146; spec/03, Double gameweeks;
// spec/19, it counts only what counted): Hull play a second match that gameweek and Ann's scorer
// plays in it, quietly. His goal makes Hull v Everton his best match until the commissioner sets it
// below the other; the stat race then counts the other, as the table does, and his goal again once
// the override is removed.

const SECOND_MATCH = 990001;
const SECOND_OPPONENT = 3;
const QUIET: Stats = { minutes: 30 };

/** The scores league under best match, both of Hull's matches final and the stat race stored. */
async function bestMatchFinal(): Promise<ScoresLeague> {
  const league = await scoresLeague();
  await holdHullAndEverton(league);
  const rulesId = (await rulesRevision(league.t, league.leagueId))!;
  await league.t.run(async (ctx) => {
    const held = (await ctx.db.get("leagueRules", rulesId))!;
    await ctx.db.patch("leagueRules", rulesId, { rules: { ...held.rules!, doubleGameweek: "bestMatch" } });
    await ctx.db.insert("clubs", { code: SECOND_OPPONENT, name: "Arsenal", shortName: "ARS" });
    await ctx.db.insert("fixtures", { code: SECOND_MATCH, gameweek: GAMEWEEK, homeClubCode: HULL, awayClubCode: SECOND_OPPONENT, kickoff: LEAGUE_KICKOFF + HOUR_MS });
  });
  await fullTimeRecords(league);
  const hisFirst = RECORDS.find((record) => record.playerCode === HULL_SCORER)!;
  await league.t.mutation(internal.stats.matchStats.upsertMatch, {
    fixtureCode: SECOND_MATCH,
    competition: PREMIER_LEAGUE,
    readAt: LEAGUE_FULL_TIME_READ,
    records: [{ ...hisFirst, fixtureCode: SECOND_MATCH, stats: QUIET }],
  });
  await lockMatch(league);
  expect(await storeStats(league)).toEqual([GAMEWEEK]);
  return league;
}

test("S14.2 S14.5 best match: an override after the gameweek is final that swaps his best match swaps the stat race to the other, and removing it swaps back", async () => {
  const league = await bestMatchFinal();
  const withHisGoal = statsOf(RECORDS, codesOf(HULL_AFTER_SUB));
  const others = codesOf(HULL_AFTER_SUB).filter((code) => code !== HULL_SCORER);
  const withHisSecond = sumStats([statsOf(RECORDS, others), QUIET]);
  expect(await totalsOf(league, league.annsTeam)).toEqual(withHisGoal);

  const commissioner = await actingAs(league.t, COMMISSIONER);
  const match = { leagueId: league.leagueId, fixtureCode: HULL_EVERTON, playerCode: HULL_SCORER };
  await commissioner.mutation(api.table.pointsOverrides.override, { ...match, points: -3, reason: "The goal was his teammate's" });
  await storeStats(league);
  expect(await totalsOf(league, league.annsTeam)).toEqual(withHisSecond);

  await commissioner.mutation(api.table.pointsOverrides.removeOverride, match);
  await storeStats(league);
  expect(await totalsOf(league, league.annsTeam)).toEqual(withHisGoal);
});
