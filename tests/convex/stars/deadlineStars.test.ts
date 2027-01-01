import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { keptAtDeadline, keptBench } from "../../../convex/stars/deadlineStars";
import { LEAGUE_JOB_FAILED } from "../../../convex/football/feed/feedSchedule";
import { UNSURE, type Stars } from "../../../convex/shared/starsShape";
import { playableRatings } from "../../../convex/stars/stars";
import { bestRoleIn } from "../../../convex/shared/bestRole";
import { everyRoleOf, roleIn } from "../../../convex/lineup/roles";
import { FIRST_SCORING } from "../../../convex/scoring/firstScoring";
import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import { pricedRole } from "../../support/convex/scoring.example";
import { holdSiteScoring } from "../../support/convex/siteScoring.harness";
import { lockedRecord, refreshEveryone, starsRows } from "../../support/convex/stars.harness";
import { insertLockedStatus } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, addManager, type TestConvex, ANN, BOB, freshLeague, teamName } from "../../support/convex/leagues.harness";
import { BENCH_POSITION, breakHistory, FOUR_FOUR_TWO, holdSquad, NEXT, passNextDeadline } from "../../support/convex/lineupSquad.harness";
import { ADMIN, type SentEmail } from "../../support/convex/signIn.harness";
import { elapse, pendingJobs, silenceConsoleError } from "../../support/convex/test.harness";

// Stars kept at the deadline (#11, deadlineStars.ts; spec/05 Auto-subs, Craig, 1 Nov 2026): each
// team's bench as it stood when the lineup locked, with the stars that pick an auto-sub's role.

const [FIRST_ON] = FOUR_FOUR_TWO.bench;
const RATED = { area: "midfield" as const, role: "attackingEight", stars: 4 as Stars };
const UNSURE_RATING = { area: "midfield" as const, role: "boxToBox", stars: UNSURE as Stars };

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
let sent: SentEmail[];
beforeEach(async () => {
  vi.useFakeTimers();
  ({ t, leagueId, teams: [annsTeam], sent } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await holdSquad(t, leagueId, annsTeam);
  await (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: { starters: [...FOUR_FOUR_TWO.starters], bench: [...FOUR_FOUR_TWO.bench] } });
  const ratings = [RATED, UNSURE_RATING].map((rating) => ({ ...rating, perMatch: 5 }));
  await t.run((ctx) => ctx.db.insert("playerRoleStars", { playerCode: FIRST_ON, matches: 3, ratings }));
});

/** What auto-subs read for gameweek NEXT: each team's bench players' kept stars. */
async function kept() {
  const teams = await t.run(async (ctx) => [...(await keptAtDeadline(ctx, leagueId, NEXT))].map(([teamId, { stars }]) => ({ teamId, bench: [...stars] })));
  return new Map(teams.map(({ teamId, bench }) => [teamId, new Map(bench)]));
}

/** Asks again for the stars kept missing, as a recording after the last one would. */
const keepMissingLater = () => t.mutation(internal.stars.deadlineStars.keepMissing, { recordedBefore: Date.now() + 1 });

test("the deadline's recording asks for the league's benches to be kept with their stars", async () => {
  await passNextDeadline(t);
  // Through the auto team's job, which asks for them once it has set the lineups (#2041).
  expect((await pendingJobs(t, internal.lineup.autoTeam.atDeadline)).map((job) => job.args[0])).toContainEqual({ leagueId, gameweek: NEXT });

  await t.mutation(internal.lineup.autoTeam.atDeadline, { leagueId, gameweek: NEXT });

  expect((await pendingJobs(t, internal.stars.deadlineStars.storeLeague)).map((job) => job.args[0])).toContainEqual({ leagueId, gameweek: NEXT });
});

test("a deadline just recorded is left to the auto team's job, never asked for beside it (#2041)", async () => {
  await passNextDeadline(t);
  await t.mutation(internal.stars.deadlineStars.keepMissing, { recordedBefore: Date.now() });

  expect(await askedForNext()).toBe(0);
});

test("each bench player is kept with his rated roles; “?” and “—” pick nothing, so aren't kept", async () => {
  await passNextDeadline(t);
  await t.mutation(internal.stars.deadlineStars.storeLeague, { leagueId, gameweek: NEXT });

  const bench = (await kept()).get(annsTeam)!;
  expect([...bench.keys()]).toEqual(FOUR_FOUR_TWO.bench);
  expect(bench.get(FIRST_ON)).toEqual([RATED]);
});

test("each man the lineup names is kept with his club and positions at the deadline (#1540)", async () => {
  await passNextDeadline(t);
  await t.mutation(internal.stars.deadlineStars.storeLeague, { leagueId, gameweek: NEXT });

  const players = new Map(await t.run(async (ctx) => [...(await keptAtDeadline(ctx, leagueId, NEXT, annsTeam)).get(annsTeam)!.players]));
  expect([...players.keys()]).toEqual([...FOUR_FOUR_TWO.starters.map(({ playerCode }) => playerCode), ...FOUR_FOUR_TWO.bench]);
  const firstOn = await t.run(async (ctx) => (await ctx.db.query("players").collect()).find((each) => each.code === FIRST_ON) ?? null);
  expect(players.get(FIRST_ON)).toMatchObject({ clubCode: firstOn?.clubCode ?? null });
  expect(players.get(FIRST_ON)!.positions).not.toHaveLength(0);
});

test("kept once: stars changed after the deadline don't reach a second keeping", async () => {
  await passNextDeadline(t);
  await t.mutation(internal.stars.deadlineStars.storeLeague, { leagueId, gameweek: NEXT });
  await t.run(async (ctx) => {
    const row = (await ctx.db.query("playerRoleStars").withIndex("by_playerCode", (q) => q.eq("playerCode", FIRST_ON)).unique())!;
    await ctx.db.patch("playerRoleStars", row._id, { ratings: [{ ...RATED, stars: 1, perMatch: 1 }] });
  });

  await t.mutation(internal.stars.deadlineStars.storeLeague, { leagueId, gameweek: NEXT });

  expect((await kept()).get(annsTeam)!.get(FIRST_ON)).toEqual([RATED]);
});

test("a keeping that fails is logged, keeps none, and the next try keeps the bench", async () => {
  const consoleError = silenceConsoleError();
  await passNextDeadline(t);
  // A second stored row for one bench player: reading his stars throws, as any bad row would.
  const twin = await t.run((ctx) => ctx.db.insert("playerRoleStars", { playerCode: FIRST_ON, matches: 3, ratings: [] }));

  await t.mutation(internal.stars.deadlineStars.storeLeague, { leagueId, gameweek: NEXT });

  expect((await kept()).size).toBe(0);
  expect(consoleError).toHaveBeenCalledWith(expect.stringContaining(`stars at gameweek ${NEXT}'s deadline weren't kept`));

  await t.run((ctx) => ctx.db.delete("playerRoleStars", twin));
  await t.mutation(internal.stars.deadlineStars.storeLeague, { leagueId, gameweek: NEXT });

  expect((await kept()).get(annsTeam)!.get(FIRST_ON)).toEqual([RATED]);
});

/** Bob's team joins, and once the deadline passes its squad history is broken. */
async function bobsHistoryBroken() {
  silenceConsoleError();
  const bobsTeam = await addManager(t, leagueId, BOB);
  await passNextDeadline(t);
  return { bobsTeam, move: await breakHistory(t, leagueId, bobsTeam) };
}
/** Both ways the stars are kept: as they are, and worked out again. */
const KEEPINGS = {
  storeLeague: () => t.mutation(internal.stars.deadlineStars.storeLeague, { leagueId, gameweek: NEXT }),
  rebuildLeague: () => t.mutation(internal.stars.deadlineStars.rebuildLeague, { leagueId, gameweek: NEXT, cursor: null, priced: [] }),
};

test.each(["storeLeague", "rebuildLeague"] as const)("S15.15: %s keeps every team's bench but one whose squad history is broken, and the admin is emailed which", async (keeping) => {
  const { bobsTeam } = await bobsHistoryBroken();
  await KEEPINGS[keeping]();

  expect([...(await kept()).keys()]).toEqual([annsTeam]);
  await elapse(t, 0);
  const emails = sent.filter(({ to, subject }) => to === ADMIN && subject.includes(LEAGUE_JOB_FAILED.deadlineStars));
  expect(emails).toHaveLength(1);
  expect(emails[0].text).toContain(`Gameweek ${NEXT}, ${await teamName(t, bobsTeam)}: League event`);
});

test.each(["storeLeague", "rebuildLeague"] as const)("S20.26: %s keeps nothing for a gameweek whose deadline isn't recorded, as after a test reset opens it again", async (keeping) => {
  await KEEPINGS[keeping]();

  expect((await kept()).size).toBe(0);
});

test("S05.66: the one team whose bench wasn't kept is asked for again, and kept once its history is mended, the others' left as they were", async () => {
  const { bobsTeam, move } = await bobsHistoryBroken();
  await KEEPINGS.storeLeague();
  const annsRow = (await t.run((ctx) => ctx.db.query("deadlineStars").collect()))[0];
  const before = await askedForNext();
  await keepMissingLater();
  expect(await askedForNext()).toBe(before + 1);

  await t.run((ctx) => ctx.db.delete("leagueEvents", move));
  await KEEPINGS.storeLeague();

  const rows = await t.run((ctx) => ctx.db.query("deadlineStars").collect());
  expect(rows.map(({ teamId }) => teamId)).toEqual([annsTeam, bobsTeam]);
  expect(rows[0]).toEqual(annsRow);
});

test("a gameweek with nothing kept, one locked before this was built, holds no stars", async () => {
  expect((await kept()).size).toBe(0);
});

test("a keeping that never happened is asked for again by the next recording, for the latest begun gameweek", async () => {
  await passNextDeadline(t);
  await keepMissingLater();

  expect((await pendingJobs(t, internal.stars.deadlineStars.storeLeague)).map((job) => job.args[0])).toContainEqual({ leagueId, gameweek: NEXT });
  expect(await pendingJobs(t, internal.stars.deadlineStars.keepMissing)).not.toHaveLength(0);
});

/** How many keepings of gameweek NEXT are waiting. */
const askedForNext = async () => (await pendingJobs(t, internal.stars.deadlineStars.storeLeague)).filter((job) => job.args[0].gameweek === NEXT).length;

test("not asked for again once kept", async () => {
  await passNextDeadline(t);
  const before = await askedForNext();
  await t.run((ctx) => ctx.db.insert("deadlineStars", { leagueId, gameweek: NEXT, teamId: annsTeam, bench: [] }));

  await keepMissingLater();

  expect(await askedForNext()).toBe(before);
});

/** One of gameweek NEXT's matches locked now. */
const lockOneOfNext = () =>
  t.run(async (ctx) => {
    const [fixture] = await ctx.db.query("fixtures").withIndex("by_gameweek_and_droppedAt", (q) => q.eq("gameweek", NEXT)).collect();
    await insertLockedStatus(ctx, fixture.code, Date.now());
  });

test("not asked for again once one of the gameweek's matches has locked, after which stars may have moved", async () => {
  await passNextDeadline(t);
  const before = await askedForNext();
  await lockOneOfNext();

  await keepMissingLater();

  expect(await askedForNext()).toBe(before);
});

test("S05.66: with no stars kept and a match locked, the next recording asks for them worked out again from the deadline's stats", async () => {
  await passNextDeadline(t);
  await lockOneOfNext();

  await keepMissingLater();

  expect((await pendingJobs(t, internal.stars.deadlineStars.rebuildLeague)).map((job) => job.args[0])).toContainEqual({ leagueId, gameweek: NEXT, cursor: null, priced: [] });
});

/** A midfielder's ball-winning (tackles) and attacking (crosses) priced apart, so his stars for each
 *  turn on which he did more of. */
const PRICED_APART = { ...FIRST_SCORING, roles: [pricedRole("ballWinner", "tackles", 1), pricedRole("attackingEight", "accurate_cross", 1)] };
const [, RIVAL] = FOUR_FOUR_TWO.bench;

/** Matches FIRST_ON and RIVAL, both on the bench in centre midfield, play from `kickoff`, an hour
 *  apart, each locked an hour after its kickoff: FIRST_ON's stats, then RIVAL's, in each. */
async function playMatches(firstCode: number, count: number, kickoff: number, firstOn: Record<string, number>, rival: Record<string, number>) {
  await t.run(async (ctx) => {
    for (let index = 0; index < count; index++) {
      const code = firstCode + index;
      const at = kickoff + index * HOUR_MS;
      await ctx.db.insert("fixtures", { code, gameweek: NEXT, homeClubCode: 1, awayClubCode: 2, kickoff: at });
      await insertLockedStatus(ctx, code, at + HOUR_MS);
      await ctx.db.insert("playerMatchStats", lockedRecord(FIRST_ON, code, firstOn));
      await ctx.db.insert("playerMatchStats", lockedRecord(RIVAL, code, rival));
    }
  });
}

/** FIRST_ON's stars, rated ones only, as `stars` gives them. */
const firstOnsRated = async () =>
  (await starsRows(t)).get(FIRST_ON)!.ratings.flatMap(({ area, role, stars }) => (typeof stars === "number" ? [{ area, role, stars }] : []));

test("S05.66: stars that failed to be kept are worked out again from the stats held at the deadline, never the stars since, so the sub gets the role they pick", async () => {
  await t.run((ctx) => holdSiteScoring(ctx, { scoring: PRICED_APART, kind: "patch" }));
  // Before the deadline he won the ball and his rival crossed: his best role is ball-winner.
  await playMatches(7001, 3, Date.now() - 7 * DAY_MS, { minutes: 30, tackles: 3 }, { minutes: 90, accurate_cross: 3 });
  await refreshEveryone(t);
  const atDeadline = await firstOnsRated();
  await passNextDeadline(t);
  // After it, matches locked since turn them round.
  await playMatches(7101, 10, Date.now() + HOUR_MS, { minutes: 90, accurate_cross: 3 }, { minutes: 30, tackles: 3 });
  await refreshEveryone(t);
  expect(await firstOnsRated()).not.toEqual(atDeadline);

  await t.mutation(internal.stars.deadlineStars.rebuildLeague, { leagueId, gameweek: NEXT, cursor: null, priced: [] });

  const rebuilt = (await kept()).get(annsTeam)!.get(FIRST_ON)!;
  expect(rebuilt).toEqual(playableRatings([BENCH_POSITION], atDeadline));
  const centre = { area: "midfield" as const, lane: "centre" as const };
  expect(roleIn(centre, undefined)).not.toBe("ballWinner");
  expect(bestRoleIn(centre, everyRoleOf(centre), rebuilt).key).toBe("ballWinner");
});

test("S05.66: a rebuild that finds the stars kept keeps no second copy", async () => {
  await passNextDeadline(t);
  await t.mutation(internal.stars.deadlineStars.storeLeague, { leagueId, gameweek: NEXT });

  await t.mutation(internal.stars.deadlineStars.rebuildLeague, { leagueId, gameweek: NEXT, cursor: null, priced: [] });

  expect(await t.run((ctx) => ctx.db.query("deadlineStars").collect())).toHaveLength(1);
});

// What a league plays (#1582): every league shows stars today, so this is reached only by forcing
// the answer.
test("a bench is kept with its rated stars, and with none where the league shows no stars", () => {
  const stars = new Map([[FIRST_ON, [RATED, UNSURE_RATING]]]);
  expect(keptBench([FIRST_ON], stars, { showsStars: true })).toEqual([{ playerCode: FIRST_ON, stars: [RATED] }]);
  expect(keptBench([FIRST_ON], new Map(), { showsStars: false })).toEqual([{ playerCode: FIRST_ON, stars: [] }]);
});
