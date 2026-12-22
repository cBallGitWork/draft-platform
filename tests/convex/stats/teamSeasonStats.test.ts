import { expect, test } from "vitest";
import { internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { PlayerMatchRecord } from "../../../convex/stats/matchRecords";
import { sumStats, type Stats } from "../../../convex/stats/statTotals";
import { HULL_EVERTON, mergedHullEverton } from "../../support/convex/matchStats.harness";
import { addManagers, CAT } from "../../support/convex/leagues.harness";
import {
  EVERTON_STARTERS,
  GAMEWEEK,
  HULL_AFTER_SUB,
  HULL_KEEPER,
  HULL_STARTERS,
  HULL_SCORER,
  scoresLeague,
  type ScoresLeague,
} from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, holdMovedIn, liveRecords, lockMatch, lockMovedIn, MOVED_IN, storeLeague } from "../../support/convex/gameweekScoresMatch.harness";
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
/** A record the Premier League's feed has not sent yet: not whole (isWhole, matchRecords.ts). */
const PL_NOT_ARRIVED = { fpl: true, pl: false };

/** The stats of these men's records added up, as the test works them out by hand. */
function statsOf(records: readonly PlayerMatchRecord[], codes: readonly number[]): Stats {
  const byCode = new Map(records.map((record) => [record.playerCode, record]));
  return sumStats(codes.map((code) => byCode.get(code)!.stats));
}
const codesOf = (starters: readonly { playerCode: number }[]) => starters.map((starter) => starter.playerCode);

const storeStats = ({ t, leagueId }: ScoresLeague) => t.mutation(internal.stats.teamSeasonStats.storeLeague, { leagueId });
const totalsOf = async ({ t }: ScoresLeague, teamId: Id<"teams">) =>
  (await t.run((ctx) => ctx.db.query("teamSeasonStats").collect())).find((row) => row.teamId === teamId)?.stats;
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
    const scorer = (await ctx.db.query("playerMatchStats").collect()).find((row) => row.playerCode === HULL_SCORER)!;
    await ctx.db.patch("playerMatchStats", scorer._id, { arrived: PL_NOT_ARRIVED });
  });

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

/** The match locked with Hull's scorer not whole: a live tick sent him without the Premier League's
 *  half of his record, and the full-time read left him out (#805). */
async function lockedWithScorerGap() {
  const league = await scoresLeague();
  await liveRecords(league, RECORDS.map((record) => (record.playerCode === HULL_SCORER ? { ...record, arrived: PL_NOT_ARRIVED } : record)));
  await fullTimeRecords(league, RECORDS.filter((record) => record.playerCode !== HULL_SCORER));
  await lockMatch(league);
  const states = await league.t.run(async (ctx) => (await ctx.db.query("matchStatsStatus").collect()).map((row) => row.state));
  expect(states).toEqual(["locked"]);
  return league;
}

// Until a later read sends his whole record, as the next test has it.
test("a live tick's record the full-time read left out stays not whole after the lock, so neither the table nor the stat race stores the gameweek, even on a rebuild or a rescore", async () => {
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
  expect(scorer).toMatchObject({ state: "locked", arrived: { fpl: true, pl: true } });
  expect(await league.t.run((ctx) => ctx.db.query("lateStatCorrections").collect())).toEqual([]);
  expect(await totalsOf(league, league.annsTeam)).toEqual(statsOf(RECORDS, codesOf(HULL_AFTER_SUB)));
  const stored = await league.t.run((ctx) => ctx.db.query("finalScores").collect());
  expect(new Set(stored.map((row) => row.teamId))).toEqual(new Set([league.annsTeam, league.bobsTeam]));
});
