import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DEFAULT_ROLES } from "../../../convex/lineup/roles";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { HOUR_MS } from "../../../convex/shared/time";
import { MATCH_RECORDS_MOST } from "../../../convex/stats/matchRecordReads";
import { REFRESH_COMMAND } from "../../../convex/stars/starsRefresh";
import { PLAYERS_PAGE } from "../../../convex/stats/matchRecords";
import { UNSURE } from "../../../convex/shared/starsShape";
import type { Position } from "../../../convex/positions/positionTables";
import { pricedRole } from "../../support/convex/scoring.example";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { everyJobRuns, freshConvex, pendingJobs, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";
import { asAdmin, startsWaitForApproval } from "../../support/convex/positionsSync.harness";
import { CENTRE_BACK, HOLDING, played, times } from "../../support/convex/positionStarts.harness";
import { ARSENAL, insertPlayers } from "../../support/convex/footballRows.harness";
import {
  BLANK,
  CAMEO,
  holdStarsPlayers,
  insertMatch,
  lockedRecord,
  MATCHES,
  NEWCOMER,
  refreshEveryone,
  SCORER,
  STEADY,
  STOPPER,
  starsOf,
  starsRows,
  UNUSED,
} from "../../support/convex/stars.harness";

// Stars kept up to date (#11, starsRefresh.ts): each player's points per match under each role
// stored, then everyone ranked, as matches lock and as the site's scoring changes.

type Admin = Awaited<ReturnType<typeof asAdmin>>;

beforeEach(() => vi.useFakeTimers());

const STRIKER_ROLES = [...DEFAULT_ROLES.ST.map((role) => `attack/${role.key}`), ...DEFAULT_ROLES.CAM.map((role) => `attackingMidfield/${role.key}`)];
/** His stars, the same for every striker's role while no role adjustment is in force. */
async function asOne(t: TestConvex, playerCode: number) {
  const stars = await starsOf(t, playerCode);
  const values = new Set(STRIKER_ROLES.map((key) => stars.get(key)));
  expect(values.size).toBe(1);
  return [...values][0];
}

async function rated(): Promise<TestConvex> {
  const t = freshConvex();
  await holdStarsPlayers(t);
  await refreshEveryone(t);
  return t;
}

test("every striker is ranked against the others on points per match: 10, 6, 2 and 1 make 5, 3.5, 2.5 and 1 stars", async () => {
  const t = await rated();
  // A pool of four: one above Steady is 25%, past 4's cut; two above Blank, 50%; three above Cameo.
  expect(await asOne(t, SCORER.code)).toBe(5);
  expect(await asOne(t, STEADY.code)).toBe(3.5);
  expect(await asOne(t, BLANK.code)).toBe(2.5);
  expect(await asOne(t, CAMEO.code)).toBe(1);
  expect((await starsRows(t)).get(SCORER.code)).toMatchObject({ matches: MATCHES.length });
});

test("two matches show “?”, and one who never came on holds no row", async () => {
  const t = await rated();
  expect(await asOne(t, NEWCOMER.code)).toBe(UNSURE);
  expect((await starsRows(t)).get(NEWCOMER.code)).toMatchObject({ matches: 2 });
  expect((await starsRows(t)).has(UNUSED.code)).toBe(false);
});

test("a centre-back is rated for every defence role, against the defence alone", async () => {
  const t = await rated();
  const stars = await starsOf(t, STOPPER.code);
  expect([...stars.keys()]).toEqual([...DEFAULT_ROLES.FB, ...DEFAULT_ROLES.CB].map((role) => `defence/${role.key}`));
  expect(new Set(stars.values())).toEqual(new Set([5]));
});

test("a match locking with no stars held yet refreshes every player", async () => {
  const t = freshConvex();
  await holdStarsPlayers(t);
  await t.mutation(internal.stars.starsRefresh.refreshMatch, { fixtureCode: MATCHES[0] });
  await everyJobRuns(t);
  expect(await asOne(t, SCORER.code)).toBe(5);
  expect(await asOne(t, CAMEO.code)).toBe(1);
});

test("a later lock works out its own players again and ranks everyone: Blank's five goals move Steady down", async () => {
  const t = await rated();
  const LATE = 504;
  await t.run(async (ctx) => {
    await insertMatch(ctx, LATE, MATCHES.length);
    await ctx.db.insert("playerMatchStats", lockedRecord(BLANK.code, LATE, { minutes: 90, goals_scored: 5 }));
  });

  await t.mutation(internal.stars.starsRefresh.refreshMatch, { fixtureCode: LATE });
  await everyJobRuns(t);

  // Blank: (2 + 2 + 2 + 22) / 4 = 7 a match, now above Steady's 6.
  expect((await starsRows(t)).get(BLANK.code)).toMatchObject({ matches: 4 });
  expect(await asOne(t, BLANK.code)).toBe(3.5);
  expect(await asOne(t, STEADY.code)).toBe(2.5);
});

test("a player who has left the Premier League, on no squad, drops out on the next refresh of everyone", async () => {
  const t = await rated();
  await t.run(async (ctx) => {
    const cameo = (await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", CAMEO.code)).unique())!;
    await ctx.db.patch("players", cameo._id, { droppedAt: Date.now() });
  });
  vi.advanceTimersByTime(HOUR_MS);

  await refreshEveryone(t);

  expect((await starsRows(t)).has(CAMEO.code)).toBe(false);
  // Of three, two above Blank is 67%, past 2's cut (65%): 1.5 stars.
  expect(await asOne(t, BLANK.code)).toBe(1.5);
});

test("matches are priced under today's scoring: a role's adjustment in force lifts his points per match under it", async () => {
  const t = await rated();
  const poacher = DEFAULT_ROLES.ST[0].key;
  const ratingOf = async (role: string) => (await starsRows(t)).get(SCORER.code)!.ratings.find((rating) => rating.role === role)!.perMatch;
  const before = await ratingOf(poacher);
  await t.run((ctx) =>
    holdSiteScoring(ctx, {
      scoring: { ...FIRST_SCORING, roles: [pricedRole(poacher, "goals_scored", 1)] },
      kind: "patch",
      season: 2026,
      number: 1,
      at: Date.now(),
    }),
  );

  await refreshEveryone(t);

  expect(await ratingOf(poacher)).toBe(before + 2);
  expect(await ratingOf(DEFAULT_ROLES.ST[1].key)).toBe(before);
});

test(`a refresh of everyone goes a page of ${PLAYERS_PAGE} players at a time`, async () => {
  const t = freshConvex();
  const many = Array.from({ length: PLAYERS_PAGE + 1 }, (_, index) => ({ code: 3000 + index, name: `P${index}`, fullName: `P${index}`, clubCode: ARSENAL.code, positions: ["ST" as const] }));
  await t.run((ctx) => insertPlayers(ctx, many));

  await t.mutation(internal.stars.starsRefresh.refreshAll, { cursor: null });

  expect(await pendingJobs(t, internal.stars.starsRefresh.refreshAll)).toHaveLength(1);
  expect(await pendingJobs(t, internal.stars.starsRefresh.rank)).toHaveLength(0);
  await everyJobRuns(t);
  expect(await pendingJobs(t)).toHaveLength(0);
});

test("a player who loses every position drops his row on the next refresh", async () => {
  const t = await rated();
  await t.run(async (ctx) => {
    const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", STEADY.code)).unique())!;
    await ctx.db.patch("playerPositions", row._id, { set: [] });
  });

  await refreshEveryone(t);

  expect((await starsRows(t)).has(STEADY.code)).toBe(false);
});

/** His positions as the admin's set, all he has. */
const setPositions = (t: TestConvex, code: number, set: Position[]) =>
  t.run(async (ctx) => {
    const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", code)).unique())!;
    await ctx.db.patch("playerPositions", row._id, { set });
  });

/** A good positions sync's run logged, and every job it starts run. */
async function positionsSynced(t: TestConvex) {
  await t.mutation(internal.football.feed.sportmonksPositionsSync.record, {
    competition: PREMIER_LEAGUE,
    trigger: "cron",
    ranAt: Date.now(),
    outcome: { ok: true, matchesRead: 0, matchesLeft: 0, startsAdded: 0, labelsReceived: 0, labelsChanged: 0, unknownFormations: [], unknownLabels: [] },
  });
  await everyJobRuns(t);
}

test("S05.67: a player placed only after his two matches locked shows “?” once the positions sync runs, never “—” (#2953)", async () => {
  const t = freshConvex();
  await holdStarsPlayers(t);
  await setPositions(t, NEWCOMER.code, []);
  await refreshEveryone(t);
  expect((await starsRows(t)).has(NEWCOMER.code)).toBe(false);

  await setPositions(t, NEWCOMER.code, ["ST"]);
  await positionsSynced(t);

  expect(await asOne(t, NEWCOMER.code)).toBe(UNSURE);
});

test("S05.67: a striker given centre-back after his matches locked is rated in defence too once the positions sync runs (#2953)", async () => {
  const t = await rated();
  await setPositions(t, STEADY.code, ["CB", "ST"]);

  await positionsSynced(t);

  const stars = await starsOf(t, STEADY.code);
  expect([...stars.keys()]).toEqual(expect.arrayContaining([...DEFAULT_ROLES.CB.map((role) => `defence/${role.key}`), ...STRIKER_ROLES]));
  expect([...stars.values()].every((each) => typeof each === "number")).toBe(true);
});

test("a match with records but no kickoff held is left out, said, and everyone else is still rated", async () => {
  const logged = silenceConsoleError();
  const t = freshConvex();
  await holdStarsPlayers(t);
  const UNDATED = 509;
  await t.run(async (ctx) => {
    await ctx.db.insert("fixtures", { code: UNDATED, gameweek: null, homeClubCode: ARSENAL.code, awayClubCode: ARSENAL.code, kickoff: null });
    await ctx.db.insert("playerMatchStats", lockedRecord(SCORER.code, UNDATED, { minutes: 90 }));
  });

  await refreshEveryone(t);

  expect((await starsRows(t)).get(SCORER.code)).toMatchObject({ matches: MATCHES.length });
  expect(await asOne(t, SCORER.code)).toBe(5);
  expect(await asOne(t, CAMEO.code)).toBe(1);
  expect(logged).toHaveBeenCalledWith(expect.stringContaining(`match ${UNDATED}`));
});

test("a player whose record can't be priced keeps the stars he had, said, and the rest are rated again", async () => {
  const logged = silenceConsoleError();
  const t = await rated();
  const before = (await starsRows(t)).get(STEADY.code);
  const LATE = 504;
  await t.run(async (ctx) => {
    await insertMatch(ctx, LATE, MATCHES.length);
    await ctx.db.insert("playerMatchStats", lockedRecord(STEADY.code, LATE, { minutes: 90, goals_scored: Number.POSITIVE_INFINITY }));
    await ctx.db.insert("playerMatchStats", lockedRecord(BLANK.code, LATE, { minutes: 90, goals_scored: 5 }));
  });

  await t.mutation(internal.stars.starsRefresh.refreshMatch, { fixtureCode: LATE });
  await everyJobRuns(t);

  expect((await starsRows(t)).get(STEADY.code)?.matches).toBe(before?.matches);
  expect((await starsRows(t)).get(BLANK.code)).toMatchObject({ matches: 4 });
  expect(logged).toHaveBeenCalledWith(expect.stringContaining(`Player ${STEADY.code}'s stars`));
});

test("a lock whose records can't be read is said, naming the repair, and leaves every row as it was", async () => {
  const logged = silenceConsoleError();
  const t = await rated();
  const before = await starsRows(t);
  const CROWDED = 504;
  await t.run(async (ctx) => {
    await insertMatch(ctx, CROWDED, MATCHES.length);
    for (let index = 0; index <= MATCH_RECORDS_MOST; index += 1) await ctx.db.insert("playerMatchStats", lockedRecord(9000 + index, CROWDED, { minutes: 90 }));
  });

  await expect(t.mutation(internal.stars.starsRefresh.refreshMatch, { fixtureCode: CROWDED })).resolves.toBeNull();

  expect(logged).toHaveBeenCalledWith(expect.stringContaining(`match ${CROWDED}'s players' stars weren't worked out again; run ${REFRESH_COMMAND}`));
  expect(await pendingJobs(t, internal.stars.starsRefresh.rank)).toHaveLength(0);
  expect(await starsRows(t)).toEqual(before);
});

test("a refresh of everyone stopped part-way loses no row", async () => {
  const t = freshConvex();
  const many = Array.from({ length: PLAYERS_PAGE + 1 }, (_, index) => ({ code: 3000 + index, name: `P${index}`, fullName: `P${index}`, clubCode: ARSENAL.code, positions: ["ST" as const] }));
  await holdStarsPlayers(t);
  await t.run((ctx) => insertPlayers(ctx, many));
  await refreshEveryone(t);
  const before = await starsRows(t);

  // One page, then the run stops: the next page and the ranking never come.
  await t.mutation(internal.stars.starsRefresh.refreshAll, { cursor: null });

  expect([...(await starsRows(t)).keys()].sort()).toEqual([...before.keys()].sort());
});

describe("S05.67 the admin changing positions has the stars follow at once, never the next morning's sync", () => {
  const DEFENCE_ROLES = [...DEFAULT_ROLES.FB, ...DEFAULT_ROLES.CB].map((role) => `defence/${role.key}`);
  const rolesOf = async (t: TestConvex, code: number) => [...(await starsOf(t, code)).keys()];

  test("a position he sets is rated, and one he removes no longer is", async () => {
    const t = await rated();
    const admin = await asAdmin(t);

    await admin.mutation(api.positions.playerPositions.setPosition, { code: STEADY.code, position: "CB" });
    await everyJobRuns(t);
    expect(await rolesOf(t, STEADY.code)).toEqual(expect.arrayContaining([...STRIKER_ROLES, ...DEFENCE_ROLES]));

    await admin.mutation(api.positions.playerPositions.removePosition, { code: STEADY.code, position: "CB" });
    await everyJobRuns(t);
    expect(await rolesOf(t, STEADY.code)).toEqual(STRIKER_ROLES);
  });

  /** Steady's starts give him CB, waiting for the admin. */
  const waitingAtCentreBack = (t: TestConvex) =>
    t.run(async (ctx) => {
      const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", STEADY.code)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { starts: played(...times(CENTRE_BACK, 5)) });
    });

  test.each([
    ["approving him", (admin: Admin) => admin.mutation(api.positions.playerPositions.approvePlayer, { code: STEADY.code })],
    ["approving his club", (admin: Admin) => admin.mutation(api.positions.playerPositions.approveClub, { clubCode: ARSENAL.code })],
    ["having starts count at once", (admin: Admin) => admin.mutation(api.positions.positionSettings.setApproveMode, { approveMode: "countAtOnce" })],
  ])("%s rates the position his starts give him", async (_, act) => {
    const t = await rated();
    await waitingAtCentreBack(t);

    await act(await asAdmin(t));
    await everyJobRuns(t);

    expect(await rolesOf(t, STEADY.code)).toEqual(expect.arrayContaining(DEFENCE_ROLES));
  });

  test("a shorter run elsewhere taking a position drops its roles", async () => {
    const t = await rated();
    await startsWaitForApproval(t);
    const admin = await asAdmin(t);
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("playerPositions").withIndex("by_code", (q) => q.eq("code", STEADY.code)).unique())!;
      await ctx.db.patch("playerPositions", row._id, { starts: played(...times(CENTRE_BACK, 5), ...times(HOLDING, 4)), approved: ["CB"] });
    });
    await refreshEveryone(t);
    expect(await rolesOf(t, STEADY.code)).toEqual(expect.arrayContaining(DEFENCE_ROLES));

    await admin.mutation(api.positions.positionSettings.setChangeThresholds, { flagAfter: 2, removeAfter: 4 });
    await everyJobRuns(t);

    expect(await rolesOf(t, STEADY.code)).toEqual(STRIKER_ROLES);
  });

  test("with no stars held yet it writes none, so the first lock still fills everyone's", async () => {
    const t = freshConvex();
    await holdStarsPlayers(t);
    await (await asAdmin(t)).mutation(api.positions.playerPositions.setPosition, { code: STEADY.code, position: "CB" });
    await everyJobRuns(t);

    await t.mutation(internal.stars.starsRefresh.refreshMatch, { fixtureCode: MATCHES[0] });
    await everyJobRuns(t);

    expect(await asOne(t, SCORER.code)).toBe(5);
    // Not in that match: only everyone's refresh gives him a row.
    expect((await starsRows(t)).has(NEWCOMER.code)).toBe(true);
  });
});
